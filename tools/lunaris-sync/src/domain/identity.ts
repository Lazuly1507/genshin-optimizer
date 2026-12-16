declare const brandSymbol: unique symbol

export type Brand<T extends string, Name extends string> = T & {
  readonly [brandSymbol]: Name
}

export type EntityId = Brand<string, 'EntityId'>
export type AbilityId = Brand<string, 'AbilityId'>
export type HitId = Brand<string, 'HitId'>
export type TriggerId = Brand<string, 'TriggerId'>
export type StateId = Brand<string, 'StateId'>
export type EffectId = Brand<string, 'EffectId'>
export type FormulaId = Brand<string, 'FormulaId'>

function normalizeSegment(segment: string): string {
  const trimmed = segment.trim()
  if (!trimmed) {
    throw new Error('Domain ID segment must not be empty')
  }
  return trimmed
}

export function entityId(
  kind: 'character' | 'weapon' | 'artifact',
  key: string
): EntityId {
  return `${kind}:${normalizeSegment(key)}` as EntityId
}

export function abilityId(scope: string, key: string): AbilityId {
  return `${normalizeSegment(scope)}:ability:${normalizeSegment(key)}` as AbilityId
}

export function hitId(scope: string, key: string): HitId {
  return `${normalizeSegment(scope)}:hit:${normalizeSegment(key)}` as HitId
}

export function triggerId(scope: string, key: string): TriggerId {
  return `${normalizeSegment(scope)}:trigger:${normalizeSegment(key)}` as TriggerId
}

export function stateId(scope: string, key: string): StateId {
  return `${normalizeSegment(scope)}:state:${normalizeSegment(key)}` as StateId
}

export function effectId(scope: string, key: string): EffectId {
  return `${normalizeSegment(scope)}:effect:${normalizeSegment(key)}` as EffectId
}

export function formulaId(scope: string, key: string): FormulaId {
  return `${normalizeSegment(scope)}:formula:${normalizeSegment(key)}` as FormulaId
}
