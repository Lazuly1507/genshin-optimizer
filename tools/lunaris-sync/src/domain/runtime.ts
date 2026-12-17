import type {
  Effect,
  EffectPhase,
  EffectResult,
  RecipientMember,
} from './effect'
import type { Formula, FormulaTraceNode } from './formula'
import type { StateId } from './identity'
import type { StateDefinition, TriggerDefinition } from './kit'
import { RuntimeState } from './state'

export interface BattleEvent {
  readonly type: string
  readonly timestampSec?: number
  readonly actorId?: string
  readonly sourceAbilityId?: string
}

export interface BattleContextConfig {
  readonly members: readonly RecipientMember[]
  readonly states: readonly StateDefinition[]
  readonly effects: readonly Effect[]
  readonly triggers?: readonly TriggerDefinition[]
}

export interface ResolvedMemberStats {
  readonly memberId: string
  readonly stats: Record<string, number>
  readonly flatDamage: number
  readonly independentMultipliers: number[]
  readonly resistanceShreds: Record<string, number>
  readonly activeStates: readonly { readonly id: StateId; readonly stacks: number }[]
  readonly effectResults: readonly EffectResult[]
}

export interface EvaluationTrace {
  readonly memberId: string
  readonly timestampSec: number
  readonly resolved: ResolvedMemberStats
  readonly formulaTrace: FormulaTraceNode
  readonly value: number
}

const PHASE_ORDER: readonly EffectPhase[] = ['base-mod', 'conversion', 'final']

/** Deterministic simulation runtime owning mutable state, event dispatch, and traces. */
export class BattleContext {
  private readonly members = new Map<string, RecipientMember>()
  private readonly states = new Map<StateId, RuntimeState>()
  private readonly effects: readonly Effect[]
  private readonly triggers: readonly TriggerDefinition[]
  nowSec = 0

  constructor(config: BattleContextConfig) {
    for (const member of config.members) {
      this.members.set(member.id, member)
    }
    for (const stateDef of config.states) {
      this.states.set(stateDef.id, new RuntimeState(stateDef))
    }
    this.effects = config.effects
    this.triggers = config.triggers ?? []
  }

  getState(id: StateId): RuntimeState {
    const state = this.states.get(id)
    if (!state) {
      throw new Error(`Unknown state ID: ${id}`)
    }
    return state
  }

  setToggle(id: StateId, active: boolean, sourceKey = 'ui-toggle'): void {
    const state = this.getState(id)
    if (active) {
      state.activate(this.nowSec, sourceKey, 1)
    } else {
      state.deactivate(sourceKey === 'ui-toggle' ? undefined : sourceKey)
    }
  }

  dispatch(event: BattleEvent): void {
    if (event.timestampSec !== undefined && event.timestampSec >= this.nowSec) {
      this.nowSec = event.timestampSec
      this.expireStates()
    }

    for (const trigger of this.triggers) {
      if (trigger.event !== event.type) continue
      if (
        trigger.sourceAbilityId &&
        event.sourceAbilityId &&
        trigger.sourceAbilityId !== event.sourceAbilityId
      ) {
        continue
      }
      const state = this.getState(trigger.activatesStateId)
      state.activate(this.nowSec, trigger.id, 1)
    }
  }

  advanceTime(deltaSec: number): void {
    if (deltaSec < 0) {
      throw new Error('advanceTime deltaSec must be non-negative')
    }
    this.nowSec += deltaSec
    this.expireStates()
  }

  reset(): void {
    this.nowSec = 0
    for (const state of this.states.values()) {
      state.reset()
    }
  }

  resolveStats(memberId: string): ResolvedMemberStats {
    const member = this.members.get(memberId)
    if (!member) {
      throw new Error(`Unknown member ID: ${memberId}`)
    }

    const stats: Record<string, number> = { ...member.baseStats }
    const flags: Record<string, boolean> = { ...(member.flags ?? {}) }
    const activeStates: { id: StateId; stacks: number }[] = []
    const effectResults: EffectResult[] = []
    let flatDamage = 0
    const independentMultipliers: number[] = []
    const resistanceShreds: Record<string, number> = {}

    for (const state of this.states.values()) {
      if (state.active) {
        activeStates.push({ id: state.id, stacks: state.stacks })
      }
    }

    for (const phase of PHASE_ORDER) {
      if (phase === 'conversion') {
        this.applyPercentageStatScaling(stats)
      }
      const partyTagCounts = this.computePartyTagCounts()
      for (const effect of this.effects) {
        if (effect.phase !== phase) continue
        const state = this.states.get(effect.stateId)
        if (!state || !state.active) continue

        const res = effect.apply(
          { stats, flags, stacks: state.stacks, partyTagCounts },
          member
        )
        effectResults.push(res)
        if (!res.applied) continue

        if (res.statDeltas) {
          for (const [k, delta] of Object.entries(res.statDeltas)) {
            stats[k] = (stats[k] ?? 0) + delta
          }
        }
        if (res.flatDamage !== undefined) {
          flatDamage += res.flatDamage
        }
        if (res.independentMultiplierPercent !== undefined) {
          independentMultipliers.push(res.independentMultiplierPercent)
        }
        if (res.resistanceShred) {
          const { element, percent } = res.resistanceShred
          resistanceShreds[element] = (resistanceShreds[element] ?? 0) + percent
        }
      }
    }

    return {
      memberId,
      stats,
      flatDamage,
      independentMultipliers,
      resistanceShreds,
      activeStates,
      effectResults,
    }
  }

  evaluateFormula(memberId: string, formula: Formula): EvaluationTrace {
    const resolved = this.resolveStats(memberId)
    const member = this.members.get(memberId)!
    const evalResult = formula.evaluate({
      stats: resolved.stats,
      flags: member.flags ?? {},
    })
    return {
      memberId,
      timestampSec: this.nowSec,
      resolved,
      formulaTrace: evalResult.trace,
      value: evalResult.value,
    }
  }

  private expireStates(): void {
    for (const state of this.states.values()) {
      state.tick(this.nowSec)
    }
  }

  private computePartyTagCounts(): Record<string, number> {
    const counts: Record<string, number> = {}
    for (const member of this.members.values()) {
      for (const faction of member.factions ?? []) {
        counts[faction] = (counts[faction] ?? 0) + 1
      }
    }
    return counts
  }

  private applyPercentageStatScaling(stats: Record<string, number>): void {
    const pairs: readonly [string, string, string][] = [
      ['baseHp', 'hpPct', 'hp'],
      ['baseAtk', 'atkPct', 'atk'],
      ['baseDef', 'defPct', 'def'],
    ]
    for (const [baseKey, pctKey, totalKey] of pairs) {
      if (stats[baseKey] !== undefined && stats[pctKey] !== undefined) {
        stats[totalKey] = stats[baseKey] * (1 + stats[pctKey] / 100)
      }
    }
  }
}
