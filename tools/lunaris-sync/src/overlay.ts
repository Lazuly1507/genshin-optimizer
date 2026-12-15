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
            (c.matchedTemplate.includes('!=')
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
