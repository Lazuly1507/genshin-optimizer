import { DamageBonus, StatModifier } from '../effect'
import { BattleContext } from '../runtime'
import { citlaliKit } from './citlali'
import {
  EMPYREAN_4PC_HYDRO_EFFECT,
  EMPYREAN_4PC_PYRO_EFFECT,
  EMPYREAN_4PC_STATE,
  empyreanSojournSet,
} from './empyrean-sojourn'
import {
  HUTAO_ENLIGHTENED_CRIT_EFFECT,
  HUTAO_ENLIGHTENED_CRIT_STATE,
  huTaoKit,
} from './hu-tao'
import { pingmoKit } from './pingmo'
import { yelanKit } from './yelan'

export { EMPYREAN_4PC_STATE }
export const HUTAO_SHARED_CRIT_STATE = HUTAO_ENLIGHTENED_CRIT_STATE

export interface SampleTeamOptions {
  readonly hutaoCritRate?: number
  readonly yelanCritRate?: number
}

/**
 * Constructs the 4-member vertical-slice BattleContext:
 * HuTao (Pyro), Yelan (Hydro), Pingmo (Hydro + Empyrean 4pc), Citlali (Cryo negative control).
 */
export function createSampleBattleContext(
  options: SampleTeamOptions = {}
): BattleContext {
  const sharedCritEffect = new StatModifier({
    id: HUTAO_ENLIGHTENED_CRIT_EFFECT,
    stateId: HUTAO_ENLIGHTENED_CRIT_STATE,
    stat: 'critRate',
    value: 12,
    evidence: huTaoKit.effects[0].evidence,
  })

  const empyreanPyro = new DamageBonus({
    id: EMPYREAN_4PC_PYRO_EFFECT,
    stateId: EMPYREAN_4PC_STATE,
    stat: 'pyroDmgBonus',
    valuePerStack: 30,
    recipientFilter: (member) => member.element === 'pyro',
    evidence: empyreanSojournSet.effects[0].evidence,
  })

  const empyreanHydro = new DamageBonus({
    id: EMPYREAN_4PC_HYDRO_EFFECT,
    stateId: EMPYREAN_4PC_STATE,
    stat: 'hydroDmgBonus',
    valuePerStack: 30,
    recipientFilter: (member) => member.element === 'hydro',
    evidence: empyreanSojournSet.effects[1].evidence,
  })

  return new BattleContext({
    members: [
      {
        id: 'HuTao',
        element: 'pyro',
        baseStats: {
          ...huTaoKit.baseStats,
          critRate: options.hutaoCritRate ?? huTaoKit.baseStats.critRate,
        },
      },
      {
        id: 'Yelan',
        element: 'hydro',
        baseStats: {
          ...yelanKit.baseStats,
          critRate: options.yelanCritRate ?? yelanKit.baseStats.critRate,
        },
      },
      {
        id: 'Pingmo',
        element: 'hydro',
        baseStats: { ...pingmoKit.baseStats },
      },
      {
        id: 'Citlali',
        element: 'cryo',
        baseStats: { ...citlaliKit.baseStats },
      },
    ],
    states: [
      ...huTaoKit.states,
      ...yelanKit.states,
      ...pingmoKit.states,
      ...empyreanSojournSet.states,
    ],
    effects: [sharedCritEffect, empyreanPyro, empyreanHydro],
    triggers: [...huTaoKit.triggers, ...empyreanSojournSet.triggers],
  })
}
