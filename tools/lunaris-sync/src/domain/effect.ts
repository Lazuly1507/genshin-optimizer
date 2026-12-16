import type { SourceEvidence } from './evidence'
import type { Formula, FormulaTraceNode } from './formula'
import type { EffectId, StateId } from './identity'

export type EffectPhase = 'base-mod' | 'conversion' | 'final'

export interface RecipientMember {
  readonly id: string
  readonly element: string
  readonly baseStats: Readonly<Record<string, number>>
  readonly flags?: Readonly<Record<string, boolean>>
}

export interface EffectSnapshot {
  readonly stats: Readonly<Record<string, number>>
  readonly flags: Readonly<Record<string, boolean>>
  readonly stacks: number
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
  readonly recipientFilter?: RecipientFilter
  readonly evidence: readonly SourceEvidence[]
}

/** Polymorphic effect base class evaluated against a stat snapshot and recipient. */
export abstract class Effect {
  readonly id: EffectId
  readonly stateId: StateId
  readonly phase: EffectPhase
  readonly recipientFilter?: RecipientFilter
  readonly evidence: readonly SourceEvidence[]

  constructor(config: BaseEffectConfig) {
    this.id = config.id
    this.stateId = config.stateId
    this.phase = config.phase ?? 'base-mod'
    this.recipientFilter = config.recipientFilter
    this.evidence = config.evidence
  }

  protected isEligible(recipient: RecipientMember): boolean {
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
    if (!this.isEligible(recipient)) {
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
    const delta = (this.value ?? 0) * Math.max(1, snapshot.stacks)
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
    if (!this.isEligible(recipient)) {
      return this.skipped()
    }
    const delta = this.valuePerStack * Math.max(1, snapshot.stacks)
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
    if (!this.isEligible(recipient)) {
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
    if (!this.isEligible(recipient)) {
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

  apply(_snapshot: EffectSnapshot, recipient: RecipientMember): EffectResult {
    if (!this.isEligible(recipient)) {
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
