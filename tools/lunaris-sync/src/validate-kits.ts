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
    if (ef.stackValues && ef.stackValues.some((value: number) => !Number.isFinite(value))) {
      errors.push(`${prefix}: stackValues must contain only finite numbers`)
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
    if (ef.enhancement !== undefined) {
      const enh = ef.enhancement
      if (!Number.isFinite(enh.value))
        errors.push(`${prefix}: enhancement.value must be a finite number`)
      if (
        enh.minimumConstellation !== undefined &&
        (enh.minimumConstellation < 0 || enh.minimumConstellation > 6)
      )
        errors.push(
          `${prefix}: enhancement.minimumConstellation must be between 0 and 6`
        )
      const stateIds = new Set((data.states ?? []).map((st) => st.id))
      for (const stateId of enh.stateIds ?? []) {
        if (!stateIds.has(stateId as never))
          errors.push(`${prefix}: enhancement state ${stateId} does not exist`)
      }
      // Plain values only: a scaled/capped/copied base would make the
      // enhanced total's meaning ambiguous (it replaces, never adds).
      if (
        ef.statSource ||
        ef.stackValues ||
        ef.talentScaling ||
        ef.refinementValues ||
        ef.damageHit ||
        ef.targetEffectId ||
        ef.targetEffectIds?.length ||
        ef.copyRatio !== undefined ||
        ef.cap !== undefined ||
        ef.dynamicCap
      )
        errors.push(
          `${prefix}: enhancement requires a plain value (no statSource/stackValues/talentScaling/refinementValues/damageHit/targetEffect/copyRatio/cap)`
        )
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
    if (ef.maximumConstellation !== undefined && (ef.maximumConstellation < 0 || ef.maximumConstellation > 6)) {
      errors.push(`${prefix}: maximumConstellation must be between 0 and 6`)
    }
    if (
      ef.minimumConstellation !== undefined &&
      ef.maximumConstellation !== undefined &&
      ef.minimumConstellation > ef.maximumConstellation
    ) {
      errors.push(`${prefix}: minimumConstellation cannot exceed maximumConstellation`)
    }
    if (ef.casterFaction && !ef.casterFaction.faction.trim()) {
      errors.push(`${prefix}: casterFaction.faction must be non-empty`)
    }
    if (ef.casterFaction?.bonusPercent !== undefined && !Number.isFinite(ef.casterFaction.bonusPercent)) {
      errors.push(`${prefix}: casterFaction.bonusPercent must be finite`)
    }
    if (ef.targetFilter?.elements?.some((ele: string) => typeof ele !== 'string')) {
      errors.push(`${prefix}: targetFilter.elements must contain strings`)
    }
    if (
      ef.targetFilter?.excludeElements?.some((ele: string) => typeof ele !== 'string')
    ) {
      errors.push(`${prefix}: targetFilter.excludeElements must contain strings`)
    }
    if (ef.targetFilter?.moves?.some((move: string) => typeof move !== 'string')) {
      errors.push(`${prefix}: targetFilter.moves must contain strings`)
    }
    if (ef.targetFilter?.reactions !== undefined) {
      if (!Array.isArray(ef.targetFilter.reactions)) {
        errors.push(`${prefix}: targetFilter.reactions must be an array`)
      } else if (
        ef.targetFilter.reactions.some(
          (rxn: unknown) => !isValidReactionTag(rxn)
        )
      ) {
        errors.push(
          `${prefix}: targetFilter.reactions contains invalid reaction tag`
        )
      }
    }
    if (ef.commonFlag !== undefined) {
      if (ef.commonFlag !== 'radianceSc') {
        errors.push(`${prefix}: unsupported commonFlag "${String(ef.commonFlag)}"`)
      } else if (ef.recipient !== 'self') {
        errors.push(`${prefix}: commonFlag "radianceSc" requires recipient "self"`)
      }
    }
    if (ef.unoverridable !== undefined && typeof ef.unoverridable !== 'boolean') {
      errors.push(`${prefix}: unoverridable must be a boolean`)
    }
    if (ef.talent !== undefined && !['auto', 'skill', 'burst'].includes(ef.talent)) {
      errors.push(`${prefix}: invalid talent "${String(ef.talent)}"`)
    }
    if (ef.talentScaling !== undefined) {
      if (!Array.isArray(ef.talentScaling) || ef.talentScaling.length !== 15) {
        errors.push(`${prefix}: talentScaling must contain 15 levels`)
      } else if (ef.talentScaling.some((value: number) => !Number.isFinite(value))) {
        errors.push(`${prefix}: talentScaling must contain only finite numbers`)
      }
    }
    if (ef.statCap !== undefined && (!Number.isFinite(ef.statCap) || ef.statCap < 0)) {
      errors.push(`${prefix}: statCap must be a finite non-negative number`)
    }
    if (ef.capUnit !== undefined && !['percent', 'flat'].includes(ef.capUnit)) {
      errors.push(`${prefix}: capUnit must be 'percent' or 'flat'`)
    }
    if (ef.targetEffectIds !== undefined) {
      if (
        !Array.isArray(ef.targetEffectIds) ||
        ef.targetEffectIds.some((id: string) => typeof id !== 'string' || !id.trim())
      ) {
        errors.push(`${prefix}: targetEffectIds must be an array of non-empty strings`)
      }
    }
  }

  const effectIds = new Set(data.effects.map((ef) => ef.id))
  const targetGraph = new Map<string, string[]>()
  for (const ef of data.effects) {
    if (ef.stackValues) {
      const stackStates = (data.states ?? []).filter(
        (state) => state.maxStacks > 1 && state.effectIds.includes(ef.id)
      )
      if (stackStates.length !== 1 || ef.stackValues.length !== stackStates[0].maxStacks) {
        errors.push(`effects (${ef.id}): stackValues must match exactly one linked multi-stack state`)
      }
    }
    const targetIds = [
      ...(ef.targetEffectId ? [ef.targetEffectId] : []),
      ...(ef.targetEffectIds ?? []),
    ]
    targetGraph.set(ef.id, targetIds)
    for (const targetId of targetIds) {
      if (targetId === ef.id) {
        errors.push(`effects (${ef.id}): targetEffectId(s) cannot reference itself`)
      } else if (!effectIds.has(targetId)) {
        errors.push(`effects (${ef.id}): targetEffectId ${targetId} does not exist`)
      }
    }
  }

  // Detect cycles in targetEffectId / targetEffectIds references
  const visitState = new Map<string, 'visiting' | 'done'>()
  const hasCycle = (nodeId: string): boolean => {
    const st = visitState.get(nodeId)
    if (st === 'visiting') return true
    if (st === 'done') return false
    visitState.set(nodeId, 'visiting')
    for (const nextId of targetGraph.get(nodeId) ?? []) {
      if (effectIds.has(nextId) && hasCycle(nextId)) return true
    }
    visitState.set(nodeId, 'done')
    return false
  }
  for (const ef of data.effects) {
    if (visitState.get(ef.id) !== 'done' && hasCycle(ef.id)) {
      errors.push(`effects (${ef.id}): cyclic targetEffectId(s) reference detected`)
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

function isValidReactionTag(tag: unknown): boolean {
  return (
    typeof tag === 'string' &&
    [
      'overloaded',
      'shattered',
      'electrocharged',
      'lunarcharged',
      'superconduct',
      'swirl',
      'burning',
      'bloom',
      'burgeon',
      'hyperbloom',
      'lunarbloom',
      'lunarcrystallize',
      'stellarconduct',
      'stellarswirl',
    ].includes(tag)
  )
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
    const allowReactionDmgBonus =
      ef.kind === 'dmg-bonus' &&
      Boolean(ef.targetFilter?.reactions?.length) &&
      cls.type === 'reaction-bonus'
    if (
      !ef.skipFormula &&
      !allowReactionDmgBonus &&
      ef.kind === 'dmg-bonus' &&
      CROSS_CHECK_CONFLICT_TYPES.has(cls.type)
    ) {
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
