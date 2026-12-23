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
  | 'lunar-reaction'
  | 'none'

export type HitRole =
  | 'normal'
  | 'charged'
  | 'plunge'
  | 'skill'
  | 'burst'
  | 'reaction'
  | 'utility'

export type MoveTag =
  | 'normal'
  | 'charged'
  | 'plunging'
  | 'plunging_impact'
  | 'skill'
  | 'burst'
  | (string & {})

export type StackPolicy = 'replace' | 'refresh' | 'stack-independent' | 'cap'

export type FieldPresence = 'ON_FIELD' | 'OFF_FIELD' | 'ANY'
export type SnapshotMode = 'SNAPSHOT' | 'DYNAMIC'
export type AmbiguityFlag = 'NONE' | 'NEEDS_REVIEW'
export type SubFaction = 'yang' | 'yin' | 'both'

export interface EffectAudit {
  readonly ambiguityFlag: AmbiguityFlag
  readonly reason: string | null
  /** A single explicitly accepted beta assumption; still emitted as a compiler TODO. */
  readonly betaAssumption?: boolean
}

export interface SourceQuote {
  readonly en: string
  readonly zh: string
}

export interface PartyTagCondition {
  readonly tag: string
  readonly mode: 'THRESHOLD' | 'PER_MEMBER'
  readonly minCount: number
  readonly maxCount: number | null
}

export type ReactionTag =
  | 'overloaded'
  | 'shattered'
  | 'electrocharged'
  | 'lunarcharged'
  | 'superconduct'
  | 'swirl'
  | 'burning'
  | 'bloom'
  | 'burgeon'
  | 'hyperbloom'
  | 'lunarbloom'
  | 'lunarcrystallize'
  | 'stellarconduct'
  | 'stellarswirl'

export interface TargetFilter {
  readonly elements?: readonly string[]
  readonly excludeElements?: readonly string[]
  readonly factions?: readonly string[]
  readonly moves?: readonly MoveTag[]
  readonly reactions?: readonly ReactionTag[]
}

export interface CasterFactionCondition {
  readonly faction: string
  /** Multiplicative uplift to the effect when the wearer matches the faction. */
  readonly bonusPercent?: number
}

export interface DamageHitSpec {
  readonly formulaName: string
  readonly element: string
  readonly move: string
  readonly talent?: 'auto' | 'skill' | 'burst'
  /** Lv.1–15 multiplier table for a hit that references another talent. */
  readonly talentScaling?: readonly number[]
  readonly multiplierPercent?: number
}

export interface ModeCondition {
  readonly group: string
  readonly value: string
  readonly options: readonly string[]
}

/**
 * An enhanced total that REPLACES the effect's `value` (never adds to
 * it) while every gate holds — e.g. Shenhe's A4 15% becoming 60% under
 * C2 + Accord, one node, never 15% + 60% = 75%. `stateIds` name states
 * that must be on for the enhanced value only; they are not the
 * state's `effectIds` (those gate the whole effect, base included).
 */
export interface EffectEnhancement {
  readonly value: number
  readonly minimumConstellation?: number
  readonly stateIds?: readonly string[]
}

export interface DynamicCapSpec {
  readonly stat: StatSource
  readonly multiplier: number
}

export type StatSource =
  | 'base-atk'
  | 'total-atk'
  | 'base-hp'
  | 'hp'
  | 'base-def'
  | 'def'
  | (string & {})

export type EffectKind =
  | 'stat-modifier'
  | 'dmg-bonus'
  | 'flat-dmg'
  | 'independent-multi'
  | 'reaction-bonus'
  | 'post-dmg-record'
  | 'infusion'
  | 'crit'
  | 'res-shred'
  | 'def-shred'
  | 'def-ignore'
  | 'healing'
  | 'utility'

export type RecipientScope =
  | 'self'
  | 'party'
  | 'other-allies'
  | 'party-filtered'
  | 'active'
  | 'self-or-active'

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
  readonly partyTagCondition?: PartyTagCondition
  readonly evidence: readonly SourceEvidence[]
}

export interface StateDefinition {
  readonly id: StateId
  readonly localeNames: Readonly<Record<string, string>>
  readonly durationSec?: number
  readonly icdSec?: number
  readonly triggerQuota?: number | null
  readonly quotaPerAlly?: boolean
  readonly snapshotMode?: SnapshotMode
  readonly stackPolicy: StackPolicy
  readonly maxStacks: number
  readonly effectIds: readonly EffectId[]
  readonly evidence: readonly SourceEvidence[]
}

export interface PostDmgMeta {
  readonly canCrit: boolean
  readonly inheritsDmgBonus: boolean
}

export interface EffectDefinition {
  readonly id: EffectId
  readonly kind: EffectKind
  /** Keep utility/state-only mechanics in the parsed kit without emitting formula math. */
  readonly skipFormula?: boolean
  readonly targetStat?: StatSource
  readonly statSource?: StatSource
  readonly casterOnField?: FieldPresence
  readonly targetOnField?: FieldPresence
  readonly recipient: RecipientScope
  readonly targetFilter?: TargetFilter
  readonly partyTagCondition?: PartyTagCondition
  /** Faction of the equipped character itself, distinct from a party count. */
  readonly casterFaction?: CasterFactionCondition
  readonly modeCondition?: ModeCondition
  readonly value?: number
  /** R1–R5 values, indexed from the equipped weapon's native refinement. */
  readonly refinementValues?: readonly number[]
  readonly refinementCapValues?: readonly number[]
  readonly refinementCaps?: readonly number[]
  /** Per-stack percentage values selected from the linked numeric state. */
  readonly stackValues?: readonly number[]
  /** Percent of the source buff copied to other recipients. */
  readonly copyRatio?: number
  /** Enhanced total replacing `value` under its gates; plain values only. */
  readonly enhancement?: EffectEnhancement
  readonly addOnce?: string
  /** Gate a character effect at the minimum constellation. */
  readonly minimumConstellation?: number
  /** Highest constellation where this effect remains active, inclusive. */
  readonly maximumConstellation?: number
  /** Emit a distinct damage formula instead of changing a shared damage bucket. */
  readonly damageHit?: DamageHitSpec
  /** Apply an independent multiplier to a separate damageHit effect. */
  readonly targetEffectId?: EffectId
  /** Apply an independent multiplier to multiple target effects. */
  readonly targetEffectIds?: readonly EffectId[]
  /** Whether an infusion cannot be overridden by other infusions. */
  readonly unoverridable?: boolean
  /** Talent source for non-damageHit talentScaling (auto | skill | burst). */
  readonly talent?: 'auto' | 'skill' | 'burst'
  /** Lv.1–15 multiplier table for non-damageHit scaling effects (e.g. flat-dmg). */
  readonly talentScaling?: readonly number[]
  /** Write to a non-stat Pando common flag node (currently 'radianceSc'). */
  readonly commonFlag?: 'radianceSc'
  /** Optional input stat cap applied before multiplying (e.g. min(ATK, 2500)). */
  readonly statCap?: number
  /** Unit of cap / refinementCaps ('percent' default preserves existing % caps; 'flat' keeps raw value). */
  readonly capUnit?: 'percent' | 'flat'
  readonly step?: number
  readonly threshold?: number
  readonly cap?: number
  readonly dynamicCap?: DynamicCapSpec | null
  readonly durationSec?: number
  readonly icdSec?: number
  readonly triggerQuota?: number | null
  readonly postDmgMeta?: PostDmgMeta | null
  readonly sourceQuote: SourceQuote
  readonly audit: EffectAudit
  readonly evidence: readonly SourceEvidence[]
}

export interface CharacterKitInput {
  readonly id: EntityId
  readonly version: string
  readonly localeNames: Readonly<Record<string, string>>
  readonly baseStats: Readonly<Record<string, number>>
  readonly subFaction?: SubFaction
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
  readonly subFaction?: SubFaction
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
    this.subFaction = input.subFaction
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
