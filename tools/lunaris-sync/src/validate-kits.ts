import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { classifyDescription } from './classify'
import type { ParsedKitFile } from './domain/ingest'
import type {
  EffectDefinition,
  EffectKind,
  FieldPresence,
  RecipientScope,
  SnapshotMode,
  StackPolicy,
  StateDefinition,
} from './domain/kit'
import { validateNumericParity } from './overlay'

const VALID_EFFECT_KINDS = new Set<EffectKind>([
  'stat-modifier',
  'dmg-bonus',
  'flat-dmg',
  'independent-multi',
  'post-dmg-record',
  'infusion',
  'crit',
  'res-shred',
  'def-shred',
  'def-ignore',
  'healing',
  'utility',
])

const VALID_RECIPIENT_SCOPES = new Set<RecipientScope>([
  'self',
  'party',
  'other-allies',
  'party-filtered',
  'active',
])

const VALID_FIELD_PRESENCES = new Set<FieldPresence>([
  'ON_FIELD',
  'OFF_FIELD',
  'ANY',
])

const VALID_SNAPSHOT_MODES = new Set<SnapshotMode>(['SNAPSHOT', 'DYNAMIC'])
const VALID_STACK_POLICIES = new Set<StackPolicy>([
  'replace',
  'refresh',
  'stack-independent',
  'cap',
])

const CROSS_CHECK_CONFLICT_TYPES = new Set([
  'def-ignore',
  'def-shred',
  'reaction-bonus',
])

export interface KitValidationReport {
  readonly file: string
  readonly characterKey: string
  readonly schemaErrors: readonly string[]
  readonly parityMissingNumbers: readonly number[]
  readonly crossCheckWarnings: readonly string[]
  readonly needsReviewCount: number
  readonly passed: boolean
}

function validateSchema(data: ParsedKitFile): string[] {
  const errors: string[] = []
  if (!data || typeof data !== 'object') {
    return ['Root JSON must be an object']
  }
  if (!data.characterKey || typeof data.characterKey !== 'string') {
    errors.push('Missing or invalid characterKey')
  }
  if (!Array.isArray(data.effects)) {
    errors.push('effects must be an array')
    return errors
  }

  for (const [idx, ef] of data.effects.entries()) {
    const prefix = `effects[${idx}] (${ef?.id ?? 'unknown'})`
    if (!ef.id || typeof ef.id !== 'string') errors.push(`${prefix}: missing id`)
    if (!VALID_EFFECT_KINDS.has(ef.kind)) {
      errors.push(`${prefix}: invalid kind "${String(ef.kind)}"`)
    }
    if (!VALID_RECIPIENT_SCOPES.has(ef.recipient)) {
      errors.push(`${prefix}: invalid recipient "${String(ef.recipient)}"`)
    }
    if (ef.casterOnField && !VALID_FIELD_PRESENCES.has(ef.casterOnField)) {
      errors.push(
        `${prefix}: invalid casterOnField "${String(ef.casterOnField)}"`
      )
    }
    if (ef.targetOnField && !VALID_FIELD_PRESENCES.has(ef.targetOnField)) {
      errors.push(
        `${prefix}: invalid targetOnField "${String(ef.targetOnField)}"`
      )
    }
    if (
      ef.partyTagCondition &&
      !['THRESHOLD', 'PER_MEMBER'].includes(ef.partyTagCondition.mode)
    ) {
      errors.push(
        `${prefix}: invalid partyTagCondition.mode "${String(ef.partyTagCondition.mode)}"`
      )
    }
    if (
      !ef.sourceQuote ||
      typeof ef.sourceQuote.en !== 'string' ||
      typeof ef.sourceQuote.zh !== 'string'
    ) {
      errors.push(`${prefix}: sourceQuote must have { en, zh } strings`)
    }
    if (
      !ef.audit ||
      !['NONE', 'NEEDS_REVIEW'].includes(ef.audit.ambiguityFlag)
    ) {
      errors.push(`${prefix}: invalid audit.ambiguityFlag`)
    }
    if (!Array.isArray(ef.evidence)) {
      errors.push(`${prefix}: evidence must be an array`)
    }
  }

  if (data.states) {
    if (!Array.isArray(data.states)) {
      errors.push('states must be an array')
    } else {
      for (const [idx, st] of data.states.entries()) {
        const prefix = `states[${idx}] (${st?.id ?? 'unknown'})`
        if (!st.id || typeof st.id !== 'string') {
          errors.push(`${prefix}: missing id`)
        }
        if (st.snapshotMode && !VALID_SNAPSHOT_MODES.has(st.snapshotMode)) {
          errors.push(
            `${prefix}: invalid snapshotMode "${String(st.snapshotMode)}"`
          )
        }
        if (!VALID_STACK_POLICIES.has(st.stackPolicy)) {
          errors.push(
            `${prefix}: invalid stackPolicy "${String(st.stackPolicy)}"`
          )
        }
      }
    }
  }

  return errors
}

/** Runs all 3 offline validation gates on one parsed kit payload. */
export function validateParsedKitData(
  file: string,
  data: ParsedKitFile
): KitValidationReport {
  const schemaErrors = validateSchema(data)
  const effects: EffectDefinition[] = Array.isArray(data.effects)
    ? data.effects
    : []
  const states: StateDefinition[] = Array.isArray(data.states) ? data.states : []

  // Gate 2: Numeric Parity Check
  const parity = validateNumericParity(
    data.characterKey ?? file,
    data.sourceDescriptions ?? {},
    effects,
    states
  )

  // Gate 3: Regex Cross-Check with classify.ts
  const crossCheckWarnings: string[] = []
  const finalEffects = parity.auditedEffects.map((ef) => {
    const cls = classifyDescription(ef.sourceQuote?.zh, ef.sourceQuote?.en)
    if (ef.kind === 'dmg-bonus' && CROSS_CHECK_CONFLICT_TYPES.has(cls.type)) {
      const reason = `Regex cross-check conflict in ${ef.id}: parsed as 'dmg-bonus' but classify.ts detected '${cls.type}' (${cls.matchedTemplate})`
      crossCheckWarnings.push(reason)
      return {
        ...ef,
        audit: {
          ambiguityFlag: 'NEEDS_REVIEW' as const,
          reason,
        },
      }
    }
    return ef
  })

  const needsReviewCount = finalEffects.filter(
    (ef) => ef.audit?.ambiguityFlag === 'NEEDS_REVIEW'
  ).length

  const passed =
    schemaErrors.length === 0 &&
    parity.passed &&
    crossCheckWarnings.length === 0 &&
    needsReviewCount === 0

  return {
    file,
    characterKey: data.characterKey ?? file,
    schemaErrors,
    parityMissingNumbers: parity.missingNumbers,
    crossCheckWarnings,
    needsReviewCount,
    passed,
  }
}

export async function validateParsedKitsDir(
  dir: string
): Promise<KitValidationReport[]> {
  const entries = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort()
  const reports: KitValidationReport[] = []
  for (const file of entries) {
    const raw = await readFile(join(dir, file), 'utf8')
    const data = JSON.parse(raw) as ParsedKitFile
    reports.push(validateParsedKitData(file, data))
  }
  return reports
}

export async function runCli(targetArg?: string): Promise<void> {
  const defaultDir = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'data',
    'parsed-kits'
  )
  const targetDir = targetArg ? resolve(targetArg) : defaultDir
  const reports = await validateParsedKitsDir(targetDir)
  let failed = 0
  for (const r of reports) {
    const status = r.passed ? 'PASS' : 'FAIL'
    console.log(
      `[${status}] ${r.file} (${r.characterKey}) — schemaErrors=${r.schemaErrors.length} missingNumbers=${r.parityMissingNumbers.length} crossCheckWarnings=${r.crossCheckWarnings.length} needsReview=${r.needsReviewCount}`
    )
    for (const err of r.schemaErrors) console.error(`  SCHEMA ERROR: ${err}`)
    if (r.parityMissingNumbers.length > 0) {
      console.error(
        `  PARITY MISSING: [${r.parityMissingNumbers.join(', ')}]`
      )
    }
    for (const warn of r.crossCheckWarnings) console.warn(`  WARN: ${warn}`)
    if (!r.passed) failed++
  }
  console.log(
    `Validated ${reports.length} parsed kit(s): ${reports.length - failed} passed, ${failed} failed.`
  )
  if (failed > 0) process.exitCode = 1
}

const isCli =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))

if (isCli) {
  await runCli(process.argv[2])
}
