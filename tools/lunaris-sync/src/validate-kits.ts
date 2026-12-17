import { readdir, readFile, stat } from 'node:fs/promises'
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
  'self-or-active',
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
  readonly betaAssumptionCount: number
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

  if (
    data.subFaction !== undefined &&
    !['yang', 'yin', 'both'].includes(data.subFaction)
  ) {
    errors.push(`Invalid subFaction "${String(data.subFaction)}"`)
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
    if (ef.skipFormula !== undefined && typeof ef.skipFormula !== 'boolean') {
      errors.push(`${prefix}: skipFormula must be a boolean`)
    }
    if (ef.audit?.betaAssumption !== undefined && typeof ef.audit.betaAssumption !== 'boolean') {
      errors.push(`${prefix}: audit.betaAssumption must be a boolean`)
    }
    if (ef.refinementValues && ef.refinementValues.length !== 5) {
      errors.push(`${prefix}: refinementValues must contain exactly 5 entries (R1-R5)`)
    }
    if (ef.refinementCaps && ef.refinementCaps.length !== 5) {
      errors.push(`${prefix}: refinementCaps must contain exactly 5 entries (R1-R5)`)
    }
    if (ef.refinementCapValues && ef.refinementCapValues.length !== 5) {
      errors.push(`${prefix}: refinementCapValues must contain exactly 5 entries (R1-R5)`)
    }
    const refinementArrays: readonly (readonly [string, readonly number[] | undefined])[] = [
      ['refinementValues', ef.refinementValues],
      ['refinementCapValues', ef.refinementCapValues],
      ['refinementCaps', ef.refinementCaps],
    ]
    for (const [field, values] of refinementArrays) {
      if (values && values.some((value: number) => !Number.isFinite(value))) {
        errors.push(`${prefix}: ${field} must contain only finite numbers`)
      }
    }
    if (ef.damageHit && (!ef.damageHit.formulaName || !ef.damageHit.element || !ef.damageHit.move)) {
      errors.push(`${prefix}: damageHit requires formulaName, element, and move`)
    }
    if (ef.damageHit?.talentScaling && ef.damageHit.talentScaling.length !== 15) {
      errors.push(`${prefix}: damageHit.talentScaling must contain 15 levels`)
    }
    if (ef.damageHit?.talentScaling?.some((value: number) => !Number.isFinite(value))) {
      errors.push(`${prefix}: damageHit.talentScaling must contain only finite numbers`)
    }
    if (ef.addOnce !== undefined && (typeof ef.addOnce !== 'string' || !ef.addOnce.trim())) {
      errors.push(`${prefix}: addOnce must be a non-empty string`)
    }
    if (ef.copyRatio !== undefined && (!Number.isFinite(ef.copyRatio) || ef.copyRatio < 0)) {
      errors.push(`${prefix}: copyRatio must be a finite non-negative percentage`)
    }
    if (ef.minimumConstellation !== undefined && (ef.minimumConstellation < 0 || ef.minimumConstellation > 6)) {
      errors.push(`${prefix}: minimumConstellation must be between 0 and 6`)
    }
    if (ef.casterFaction && !ef.casterFaction.faction.trim()) {
      errors.push(`${prefix}: casterFaction.faction must be non-empty`)
    }
    if (ef.casterFaction?.bonusPercent !== undefined && !Number.isFinite(ef.casterFaction.bonusPercent)) {
      errors.push(`${prefix}: casterFaction.bonusPercent must be finite`)
    }
    if (ef.targetFilter?.moves?.some((move: string) => typeof move !== 'string')) {
      errors.push(`${prefix}: targetFilter.moves must contain strings`)
    }
  }

  const effectIds = new Set(data.effects.map((ef) => ef.id))
  for (const ef of data.effects) {
    if (ef.targetEffectId && !effectIds.has(ef.targetEffectId)) {
      errors.push(`effects (${ef.id}): targetEffectId ${ef.targetEffectId} does not exist`)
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
    if (!ef.skipFormula && ef.kind === 'dmg-bonus' && CROSS_CHECK_CONFLICT_TYPES.has(cls.type)) {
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

  const betaAssumptionCount = finalEffects.filter(
    (ef) => ef.audit?.ambiguityFlag === 'NEEDS_REVIEW' && ef.audit.betaAssumption
  ).length
  const needsReviewCount = finalEffects.filter(
    (ef) =>
      ef.audit?.ambiguityFlag === 'NEEDS_REVIEW' &&
      !ef.audit.betaAssumption && !ef.skipFormula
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
    betaAssumptionCount,
    passed,
  }
}

export async function collectParsedKitFiles(
  targets: readonly string[]
): Promise<string[]> {
  const files = new Set<string>()
  const visit = async (target: string): Promise<void> => {
    const info = await stat(target)
    if (info.isFile()) {
      if (target.toLowerCase().endsWith('.json')) files.add(resolve(target))
      return
    }
    if (!info.isDirectory()) return
    const entries = (await readdir(target, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
    for (const entry of entries) {
      const child = join(target, entry.name)
      if (entry.isDirectory()) await visit(child)
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
        files.add(resolve(child))
      }
    }
  }
  for (const target of targets) await visit(resolve(target))
  return [...files].sort()
}

export async function validateParsedKits(
  targets: readonly string[]
): Promise<KitValidationReport[]> {
  const entries = await collectParsedKitFiles(targets)
  const reports: KitValidationReport[] = []
  for (const file of entries) {
    const raw = await readFile(file, 'utf8')
    const data = JSON.parse(raw) as ParsedKitFile
    const pathParts = file.split(/[\\/]/)
    reports.push(validateParsedKitData(pathParts[pathParts.length - 1] ?? file, data))
  }
  return reports
}

export async function validateParsedKitsDir(dir: string): Promise<KitValidationReport[]> {
  return validateParsedKits([dir])
}

export async function runCli(targetArgs: readonly string[] = process.argv.slice(2)): Promise<void> {
  const defaultDir = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'data',
    'parsed-kits'
  )
  const targets = targetArgs.length ? targetArgs : [defaultDir]
  const reports = await validateParsedKits(targets)
  let failed = 0
  for (const r of reports) {
    const status = r.passed ? 'PASS' : 'FAIL'
    console.log(
      `[${status}] ${r.file} (${r.characterKey}) — schemaErrors=${r.schemaErrors.length} missingNumbers=${r.parityMissingNumbers.length} crossCheckWarnings=${r.crossCheckWarnings.length} needsReview=${r.needsReviewCount} betaAssumptions=${r.betaAssumptionCount}`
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
  await runCli()
}
