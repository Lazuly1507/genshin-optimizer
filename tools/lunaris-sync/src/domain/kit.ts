import type { SourceEvidence } from './evidence'
import type {
  AbilityId,
  EffectId,
  EntityId,
  FormulaId,
  HitId,
  StateId,
  TriggerId,
} from './identity'

export type AbilityKind =
  | 'normal'
  | 'skill'
  | 'burst'
  | 'passive'
  | 'constellation'

export type DamageType =
  | 'physical'
  | 'pyro'
  | 'hydro'
  | 'cryo'
  | 'electro'
  | 'anemo'
  | 'geo'
  | 'dendro'
  | 'none'

export type HitRole =
  | 'normal'
  | 'charged'
  | 'plunge'
  | 'skill'
  | 'burst'
  | 'reaction'
  | 'utility'

export type StackPolicy = 'replace' | 'refresh' | 'stack-independent' | 'cap'

export type EffectKind =
  | 'stat-modifier'
  | 'dmg-bonus'
  | 'flat-dmg'
  | 'independent-multi'
  | 'infusion'
  | 'crit'
  | 'res-shred'
  | 'def-shred'
  | 'healing'
  | 'utility'

export type RecipientScope = 'self' | 'party' | 'party-filtered' | 'active'

export interface HitDefinition {
  readonly id: HitId | string
  readonly damageType: DamageType
  readonly hitRole: HitRole
  readonly talentRef: string
  readonly formulaId: FormulaId
  readonly evidence: readonly SourceEvidence[]
}

export interface Ability {
  readonly id: AbilityId
  readonly kind: AbilityKind
  readonly talentLevel: number
  readonly localeNames: Readonly<Record<string, string>>
  readonly hits: readonly HitDefinition[]
  readonly evidence: readonly SourceEvidence[]
}

export interface TriggerDefinition {
  readonly id: TriggerId
  readonly event: string
  readonly sourceAbilityId?: AbilityId
  readonly activatesStateId: StateId
  readonly evidence: readonly SourceEvidence[]
}

export interface StateDefinition {
  readonly id: StateId
  readonly localeNames: Readonly<Record<string, string>>
  readonly durationSec?: number
  readonly icdSec?: number
  readonly stackPolicy: StackPolicy
  readonly maxStacks: number
  readonly effectIds: readonly EffectId[]
  readonly evidence: readonly SourceEvidence[]
}

export interface EffectDefinition {
  readonly id: EffectId
  readonly kind: EffectKind
  readonly targetStat?: string
  readonly recipient: RecipientScope
  readonly evidence: readonly SourceEvidence[]
}

export interface CharacterKitInput {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly baseStats: Readonly<Record<string, number>>
  readonly abilities: readonly Ability[]
  readonly triggers?: readonly TriggerDefinition[]
  readonly states?: readonly StateDefinition[]
  readonly effects?: readonly EffectDefinition[]
  readonly knownFormulaIds?: readonly FormulaId[]
}

export interface ArtifactSetInput {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly triggers?: readonly TriggerDefinition[]
  readonly states?: readonly StateDefinition[]
  readonly effects?: readonly EffectDefinition[]
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) {
    return value
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key])
  }
  return Object.freeze(value)
}

/** Immutable aggregate root representing a character's versioned kit. */
export class CharacterKit {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly baseStats: Readonly<Record<string, number>>
  readonly abilities: readonly Ability[]
  readonly triggers: readonly TriggerDefinition[]
  readonly states: readonly StateDefinition[]
  readonly effects: readonly EffectDefinition[]
  readonly knownFormulaIds: readonly FormulaId[]

  constructor(input: CharacterKitInput) {
    this.id = input.id
    this.version = input.version
    this.localeNames = input.localeNames
    this.baseStats = input.baseStats
    this.abilities = input.abilities
    this.triggers = input.triggers ?? []
    this.states = input.states ?? []
    this.effects = input.effects ?? []
    this.knownFormulaIds = input.knownFormulaIds ?? []
    deepFreeze(this)
  }
}

/** Immutable aggregate for artifact set mechanics sharing state/effect/trigger primitives. */
export class ArtifactSetDefinition {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly triggers: readonly TriggerDefinition[]
  readonly states: readonly StateDefinition[]
  readonly effects: readonly EffectDefinition[]

  constructor(input: ArtifactSetInput) {
    this.id = input.id
    this.version = input.version
    this.localeNames = input.localeNames
    this.triggers = input.triggers ?? []
    this.states = input.states ?? []
    this.effects = input.effects ?? []
    deepFreeze(this)
  }
}

export interface ValidationIssue {
  readonly code:
    | 'duplicate-id'
    | 'missing-formula-ref'
    | 'missing-effect-ref'
    | 'missing-state-ref'
    | 'missing-ability-ref'
    | 'missing-evidence'
  readonly targetId: string
  readonly message: string
}

function checkUniqueIds(
  ids: readonly string[],
  label: string,
  issues: ValidationIssue[]
): Set<string> {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) {
      issues.push({
        code: 'duplicate-id',
        targetId: id,
        message: `Duplicate ${label} ID: ${id}`,
      })
    }
    seen.add(id)
  }
  return seen
}

/** Validates internal ID uniqueness, cross-references, and evidence presence. */
export function validateKitComposition(
  unit: CharacterKit | ArtifactSetDefinition
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const stateIds = checkUniqueIds(
    unit.states.map((s) => s.id),
    'state',
    issues
  )
  const effectIds = checkUniqueIds(
    unit.effects.map((e) => e.id),
    'effect',
    issues
  )
  checkUniqueIds(
    unit.triggers.map((t) => t.id),
    'trigger',
    issues
  )

  const abilityIds =
    unit instanceof CharacterKit
      ? checkUniqueIds(
          unit.abilities.map((a) => a.id),
          'ability',
          issues
        )
      : new Set<string>()

  if (unit instanceof CharacterKit) {
    const formulaIds = new Set<string>(unit.knownFormulaIds)
    const hitIds: string[] = []
    for (const ability of unit.abilities) {
      if (ability.evidence.length === 0) {
        issues.push({
          code: 'missing-evidence',
          targetId: ability.id,
          message: `Ability ${ability.id} has no source evidence`,
        })
      }
      for (const hit of ability.hits) {
        hitIds.push(hit.id)
        if (hit.evidence.length === 0) {
          issues.push({
            code: 'missing-evidence',
            targetId: hit.id,
            message: `Hit ${hit.id} has no source evidence`,
          })
        }
        if (!formulaIds.has(hit.formulaId)) {
          issues.push({
            code: 'missing-formula-ref',
            targetId: hit.formulaId,
            message: `Hit ${hit.id} references unknown formula ${hit.formulaId}`,
          })
        }
      }
    }
    checkUniqueIds(hitIds, 'hit', issues)
  }

  for (const trigger of unit.triggers) {
    if (trigger.evidence.length === 0) {
      issues.push({
        code: 'missing-evidence',
        targetId: trigger.id,
        message: `Trigger ${trigger.id} has no source evidence`,
      })
    }
    if (!stateIds.has(trigger.activatesStateId)) {
      issues.push({
        code: 'missing-state-ref',
        targetId: trigger.activatesStateId,
        message: `Trigger ${trigger.id} references unknown state ${trigger.activatesStateId}`,
      })
    }
    if (
      trigger.sourceAbilityId &&
      unit instanceof CharacterKit &&
      !abilityIds.has(trigger.sourceAbilityId)
    ) {
      issues.push({
        code: 'missing-ability-ref',
        targetId: trigger.sourceAbilityId,
        message: `Trigger ${trigger.id} references unknown ability ${trigger.sourceAbilityId}`,
      })
    }
  }

  for (const state of unit.states) {
    if (state.evidence.length === 0) {
      issues.push({
        code: 'missing-evidence',
        targetId: state.id,
        message: `State ${state.id} has no source evidence`,
      })
    }
    for (const efId of state.effectIds) {
      if (!effectIds.has(efId)) {
        issues.push({
          code: 'missing-effect-ref',
          targetId: efId,
          message: `State ${state.id} references unknown effect ${efId}`,
        })
      }
    }
  }

  for (const effect of unit.effects) {
    if (effect.evidence.length === 0) {
      issues.push({
        code: 'missing-evidence',
        targetId: effect.id,
        message: `Effect ${effect.id} has no source evidence`,
      })
    }
  }

  return issues
}
