import type { SourceEvidence } from './evidence'
import type { Formula, FormulaTraceNode } from './formula'
import type { EffectId, StateId } from './identity'
import type {
  FieldPresence,
  PartyTagCondition,
  TargetFilter,
} from './kit'

export type EffectPhase = 'base-mod' | 'conversion' | 'final'

export interface RecipientMember {
  readonly id: string
  readonly element: string
  readonly onField?: boolean
  readonly factions?: readonly string[]
  readonly baseStats: Readonly<Record<string, number>>
  readonly flags?: Readonly<Record<string, boolean>>
}

export interface EffectSnapshot {
  readonly stats: Readonly<Record<string, number>>
  readonly flags: Readonly<Record<string, boolean>>
  readonly stacks: number
  readonly casterOnField?: boolean
  readonly partyTagCounts?: Readonly<Record<string, number>>
}

export interface EffectResult {
  readonly effectId: EffectId
  readonly stateId: StateId
  readonly applied: boolean
  readonly statDeltas?: Readonly<Record<string, number>>
  readonly flatDamage?: number
  readonly independentMultiplierPercent?: number
  readonly resistanceShred?: { readonly element: string; readonly percent: number }
  readonly formulaTrace?: FormulaTraceNode
  readonly evidence: readonly SourceEvidence[]
}

export type RecipientFilter = (member: RecipientMember) => boolean

export interface BaseEffectConfig {
  readonly id: EffectId
  readonly stateId: StateId
  readonly phase?: EffectPhase
  readonly casterOnField?: FieldPresence
  readonly targetOnField?: FieldPresence
  readonly targetFilter?: TargetFilter
  readonly partyTagCondition?: PartyTagCondition
  readonly recipientFilter?: RecipientFilter
  readonly evidence: readonly SourceEvidence[]
}

function matchesPresence(
  required: FieldPresence,
  actualOnField: boolean | undefined
): boolean {
  if (required === 'ANY' || actualOnField === undefined) return true
  return required === 'ON_FIELD' ? actualOnField : !actualOnField
}

function matchesTargetFilter(
  filter: TargetFilter | undefined,
  member: RecipientMember
): boolean {
  if (!filter) return true
  if (
    filter.elements &&
    filter.elements.length > 0 &&
    !filter.elements.includes(member.element)
  ) {
    return false
  }
  if (filter.factions && filter.factions.length > 0) {
    const memberFactions = member.factions ?? []
    if (!filter.factions.some((f) => memberFactions.includes(f))) {
      return false
    }
  }
  return true
}

/** Polymorphic effect base class evaluated against a stat snapshot and recipient. */
export abstract class Effect {
  readonly id: EffectId
  readonly stateId: StateId
  readonly phase: EffectPhase
  readonly casterOnField: FieldPresence
  readonly targetOnField: FieldPresence
  readonly targetFilter?: TargetFilter
  readonly partyTagCondition?: PartyTagCondition
  readonly recipientFilter?: RecipientFilter
  readonly evidence: readonly SourceEvidence[]

  constructor(config: BaseEffectConfig) {
    this.id = config.id
    this.stateId = config.stateId
    this.phase = config.phase ?? 'base-mod'
    this.casterOnField = config.casterOnField ?? 'ANY'
    this.targetOnField = config.targetOnField ?? 'ANY'
    this.targetFilter = config.targetFilter
    this.partyTagCondition = config.partyTagCondition
    this.recipientFilter = config.recipientFilter
    this.evidence = config.evidence
  }

  protected partyTagMultiplier(snapshot: EffectSnapshot): number {
    if (!this.partyTagCondition) return 1
    const count = snapshot.partyTagCounts?.[this.partyTagCondition.tag] ?? 0
    if (count < this.partyTagCondition.minCount) return 0
    if (this.partyTagCondition.mode === 'THRESHOLD') return 1
    const capped =
      this.partyTagCondition.maxCount !== null
        ? Math.min(count, this.partyTagCondition.maxCount)
        : count
    return capped
  }

  protected isEligible(
    recipient: RecipientMember,
    snapshot?: EffectSnapshot
  ): boolean {
    if (!matchesPresence(this.targetOnField, recipient.onField)) {
      return false
    }
    if (!matchesTargetFilter(this.targetFilter, recipient)) {
      return false
    }
    if (snapshot) {
      if (!matchesPresence(this.casterOnField, snapshot.casterOnField)) {
        return false
      }
      if (this.partyTagMultiplier(snapshot) === 0) {
        return false
      }
    }
    return this.recipientFilter ? this.recipientFilter(recipient) : true
  }

  protected skipped(): EffectResult {
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: false,
      evidence: this.evidence,
    }
  }

  abstract apply(
    snapshot: EffectSnapshot,
    recipient: RecipientMember
  ): EffectResult
}

export interface StatModifierConfig extends BaseEffectConfig {
  readonly stat: string
  readonly value?: number
  readonly formula?: Formula
}

export class StatModifier extends Effect {
  readonly stat: string
  readonly value?: number
  readonly formula?: Formula

  constructor(config: StatModifierConfig) {
    super(config)
    this.stat = config.stat
    this.value = config.value
    this.formula = config.formula
  }

  apply(snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient, snapshot)) {
      return this.skipped()
    }
    if (this.formula) {
      const evaluated = this.formula.evaluate({
        stats: snapshot.stats,
        flags: snapshot.flags,
      })
      return {
        effectId: this.id,
        stateId: this.stateId,
        applied: true,
        statDeltas: { [this.stat]: evaluated.value },
        formulaTrace: evaluated.trace,
        evidence: this.evidence,
      }
    }
    const delta =
      (this.value ?? 0) *
      Math.max(1, snapshot.stacks) *
      this.partyTagMultiplier(snapshot)
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: true,
      statDeltas: { [this.stat]: delta },
      evidence: this.evidence,
    }
  }
}

export interface DamageBonusConfig extends BaseEffectConfig {
  readonly stat: string
  readonly valuePerStack: number
}

export class DamageBonus extends Effect {
  readonly stat: string
  readonly valuePerStack: number

  constructor(config: DamageBonusConfig) {
    super(config)
    this.stat = config.stat
    this.valuePerStack = config.valuePerStack
  }

  apply(snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient, snapshot)) {
      return this.skipped()
    }
    const delta =
      this.valuePerStack *
      Math.max(1, snapshot.stacks) *
      this.partyTagMultiplier(snapshot)
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: true,
      statDeltas: { [this.stat]: delta },
      evidence: this.evidence,
    }
  }
}

export interface FlatDamageConfig extends BaseEffectConfig {
  readonly value: number
}

export class FlatDamage extends Effect {
  readonly value: number

  constructor(config: FlatDamageConfig) {
    super({ ...config, phase: config.phase ?? 'final' })
    this.value = config.value
  }

  apply(snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient, snapshot)) {
      return this.skipped()
    }
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: true,
      flatDamage: this.value * Math.max(1, snapshot.stacks),
      evidence: this.evidence,
    }
  }
}

export interface IndependentMultiplierConfig extends BaseEffectConfig {
  readonly percent: number
}

export class IndependentMultiplier extends Effect {
  readonly percent: number

  constructor(config: IndependentMultiplierConfig) {
    super({ ...config, phase: config.phase ?? 'final' })
    this.percent = config.percent
  }

  apply(snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient, snapshot)) {
      return this.skipped()
    }
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: true,
      independentMultiplierPercent: this.percent,
      evidence: this.evidence,
    }
  }
}

export interface ResistanceShredConfig extends BaseEffectConfig {
  readonly element: string
  readonly percent: number
}

export class ResistanceShred extends Effect {
  readonly element: string
  readonly percent: number

  constructor(config: ResistanceShredConfig) {
    super({ ...config, phase: config.phase ?? 'final' })
    this.element = config.element
    this.percent = config.percent
  }

  apply(snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient, snapshot)) {
      return this.skipped()
    }
    return {
      effectId: this.id,
      stateId: this.stateId,
      applied: true,
      resistanceShred: { element: this.element, percent: this.percent },
      evidence: this.evidence,
    }
  }
}
