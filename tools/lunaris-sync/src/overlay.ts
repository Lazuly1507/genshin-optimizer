import type { EffectDefinition, StateDefinition } from './domain/kit'
import type { FieldDiff, GameEntity, OverlayResult } from './types'

function diffEntity(before: GameEntity, after: GameEntity): FieldDiff[] {
  const diffs: FieldDiff[] = []
  const fields: (keyof GameEntity)[] = ['name', 'nameZh', 'baseStats', 'coefficients']
  for (const field of fields) {
    if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
      diffs.push({ field, before: before[field], after: after[field] })
    }
  }
  return diffs
}

/**
 * Apply the beta overlay to official data.
 *
 * - `unreleased: false` returns the official entities untouched (same
 *   references), so toggling Unreleased off restores official numbers
 *   exactly.
 * - New beta entities are appended with status `beta`.
 * - Existing entities present in the beta set are patched and relabelled
 *   `beta-modified` only when something actually changed; unchanged
 *   entities keep their official entry.
 * - Unknown/conflicting coefficients never block the overlay, but every
 *   one produces a warning for the sync report.
 */
export function applyOverlay(
  official: GameEntity[],
  beta: GameEntity[],
  opts: { unreleased: boolean }
): OverlayResult {
  if (!opts.unreleased) {
    return { entities: official, added: [], modified: [], warnings: [] }
  }

  const warnings: string[] = []
  const byId = new Map(official.map((e) => [`${e.kind}:${e.id}`, e]))
  const added: GameEntity[] = []
  const modified: OverlayResult['modified'] = []
  const patched = new Map<string, GameEntity>()

  for (const b of beta) {
    for (const c of b.coefficients) {
      if (c.type === 'unknown') {
        warnings.push(
          `${b.kind} ${b.id} (${b.name}): unclassified coefficient` +
            (c.matchedTemplate?.includes('!=')
              ? `, ZH/EN conflict [${c.matchedTemplate}]`
              : '') +
            ` — "${c.textZh ?? c.textEn ?? ''}"`
        )
      }
    }

    const key = `${b.kind}:${b.id}`
    const existing = byId.get(key)
    if (!existing) {
      const entity = { ...b, status: 'beta' as const }
      added.push(entity)
      patched.set(key, entity)
      continue
    }
    const candidate = { ...existing, ...b, status: existing.status }
    const diffs = diffEntity(existing, candidate)
    if (diffs.length === 0) continue
    const entity = { ...candidate, status: 'beta-modified' as const }
    modified.push({ entity, diffs })
    patched.set(key, entity)
  }

  const entities = official.map((e) => patched.get(`${e.kind}:${e.id}`) ?? e)
  entities.push(...added)
  return { entities, added, modified, warnings }
}

/** Schema validation for one synced entity. Returns error strings. */
export function validateEntity(e: Partial<GameEntity>): string[] {
  const errors: string[] = []
  if (typeof e.id !== 'number' || !Number.isInteger(e.id) || e.id <= 0)
    errors.push(`invalid id: ${String(e.id)}`)
  if (!e.kind || !['character', 'weapon', 'artifact'].includes(e.kind))
    errors.push(`entity ${e.id}: invalid kind ${String(e.kind)}`)
  if (!e.name) errors.push(`entity ${e.id}: missing name`)
  if (!Array.isArray(e.coefficients))
    errors.push(`entity ${e.id}: coefficients must be an array`)
  else
    for (const c of e.coefficients) {
      if (typeof c.value !== 'number' || Number.isNaN(c.value))
        errors.push(`entity ${e.id}: coefficient with non-numeric value`)
      if (!c.textZh && !c.textEn)
        errors.push(
          `entity ${e.id}: coefficient (${c.type}) has no ZH/EN source text to audit`
        )
    }
  if (e.baseStats)
    for (const [k, v] of Object.entries(e.baseStats))
      if (typeof v !== 'number' || Number.isNaN(v) || v < 0)
        errors.push(`entity ${e.id}: baseStat ${k} is not a valid number`)
  return errors
}

export interface NumericParityResult {
  readonly passed: boolean
  readonly sourceNumbers: readonly number[]
  readonly extractedNumbers: readonly number[]
  readonly missingNumbers: readonly number[]
  readonly auditedEffects: readonly EffectDefinition[]
  readonly warnings: readonly string[]
}

/**
 * Extracts numeric tokens (integers, decimals, percentages) from ZH/EN skill text,
 * excluding hit-sequence labels such as `1-Hit`, `2-Hit`, `1段`, `第2段`, `一段`.
 */
export function extractNumericTokens(text: string): number[] {
  const cleaned = text
    .replace(/\b\d+-Hit\b/gi, ' ')
    .replace(/(?:第)?\d+段/g, ' ')
  const matches = cleaned.match(/\d[\d,]*(?:\.\d+)?%?/g) ?? []
  const out: number[] = []
  for (const raw of matches) {
    const normalized = raw.replace(/,/g, '').replace(/%$/, '')
    const num = Number(normalized)
    if (Number.isFinite(num)) {
      out.push(num)
    }
  }
  return out
}

function collectExtractedNumbers(
  effects: readonly EffectDefinition[],
  states: readonly StateDefinition[] = []
): number[] {
  const out: number[] = []
  const pushIfFinite = (n: number | null | undefined) => {
    if (n !== null && n !== undefined && Number.isFinite(n)) out.push(n)
  }

  for (const ef of effects) {
    pushIfFinite(ef.value)
    pushIfFinite(ef.enhancement?.value)
    pushIfFinite(ef.copyRatio)
    pushIfFinite(ef.casterFaction?.bonusPercent)
    for (const value of ef.refinementValues ?? []) pushIfFinite(value)
    for (const value of ef.refinementCapValues ?? ef.refinementCaps ?? []) pushIfFinite(value)
    for (const value of ef.stackValues ?? []) pushIfFinite(value)
    pushIfFinite(ef.step)
    pushIfFinite(ef.threshold)
    pushIfFinite(ef.cap)
    pushIfFinite(ef.statCap)
    if (ef.modeCondition) {
      for (const value of extractNumericTokens(ef.modeCondition.options.join(' '))) {
        pushIfFinite(value)
      }
    }
    if (ef.dynamicCap) {
      pushIfFinite(ef.dynamicCap.multiplier)
      pushIfFinite(ef.dynamicCap.multiplier * 100)
    }
    pushIfFinite(ef.durationSec)
    pushIfFinite(ef.icdSec)
    pushIfFinite(ef.triggerQuota)
    if (ef.partyTagCondition) {
      pushIfFinite(ef.partyTagCondition.minCount)
      pushIfFinite(ef.partyTagCondition.maxCount)
    }
  }
  for (const st of states) {
    pushIfFinite(st.maxStacks)
    pushIfFinite(st.durationSec)
    pushIfFinite(st.icdSec)
    pushIfFinite(st.triggerQuota)
  }
  return out
}

/**
 * Compares numeric tokens in original ZH/EN descriptions against extracted
 * EffectDefinition/StateDefinition parameters. Marks missing numbers as
 * `NEEDS_REVIEW` and emits report warnings.
 */
export function validateNumericParity(
  label: string,
  descriptions: { readonly zh?: string; readonly en?: string },
  effects: readonly EffectDefinition[],
  states: readonly StateDefinition[] = []
): NumericParityResult {
  const sourceNumbers = [
    ...(descriptions.zh ? extractNumericTokens(descriptions.zh) : []),
    ...(descriptions.en ? extractNumericTokens(descriptions.en) : []),
  ]
  const extractedNumbers = collectExtractedNumbers(effects, states)
  const missingNumbers: number[] = []

  for (const srcNum of sourceNumbers) {
    const matched = extractedNumbers.some(
      (ext) => Math.abs(ext - srcNum) <= 1e-6
    )
    if (!matched && !missingNumbers.some((m) => Math.abs(m - srcNum) <= 1e-6)) {
      missingNumbers.push(srcNum)
    }
  }

  if (missingNumbers.length === 0) {
    return {
      passed: true,
      sourceNumbers,
      extractedNumbers,
      missingNumbers: [],
      auditedEffects: effects,
      warnings: [],
    }
  }

  const reason = `Numeric parity mismatch in ${label}: missing [${missingNumbers.join(', ')}]`
  const auditedEffects: EffectDefinition[] = effects.map((ef) => ({
    ...ef,
    audit: {
      ambiguityFlag: 'NEEDS_REVIEW',
      reason,
    },
  }))

  return {
    passed: false,
    sourceNumbers,
    extractedNumbers,
    missingNumbers,
    auditedEffects,
    warnings: [reason],
  }
}
