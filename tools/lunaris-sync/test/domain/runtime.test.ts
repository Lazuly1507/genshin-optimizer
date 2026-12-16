import { describe, expect, it } from 'vitest'
import { createSourceEvidence } from '../../src/domain/evidence'
import {
  Cap,
  Constant,
  Multiply,
  ReadStat,
  ScaleFromStat,
} from '../../src/domain/formula'
import { effectId, stateId, triggerId } from '../../src/domain/identity'
import {
  DamageBonus,
  FlatDamage,
  IndependentMultiplier,
  ResistanceShred,
  StatModifier,
} from '../../src/domain/effect'
import { BattleContext } from '../../src/domain/runtime'

const ev = createSourceEvidence({
  sourceEntity: 'test',
  version: '7.3.50',
  locale: 'en',
  path: 'test.path',
  rawText: 'test',
  extractionMethod: 'manual-fixture',
  classification: 'verified-mechanic',
  confidence: 'high',
  reviewStatus: 'approved',
})

describe('Task 3: Trigger, runtime state, and polymorphic effects', () => {
  it('supports toggle on/off/reset, expiration, and restores exact baseline', () => {
    const buffState = stateId('Test', 'crit_buff')
    const critEffect = new StatModifier({
      id: effectId('Test', 'crit_12'),
      stateId: buffState,
      stat: 'critRate',
      value: 12,
      evidence: [ev],
    })

    const ctx = new BattleContext({
      members: [
        {
          id: 'HuTao',
          element: 'pyro',
          baseStats: { hp: 15552, atk: 700, baseAtk: 700, critRate: 50 },
        },
      ],
      states: [
        {
          id: buffState,
          localeNames: { en: 'Crit Buff' },
          durationSec: 8,
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [critEffect.id],
          evidence: [ev],
        },
      ],
      effects: [critEffect],
    })

    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(50)

    ctx.setToggle(buffState, true)
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(62)

    ctx.advanceTime(7.9)
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(62)

    ctx.advanceTime(0.2)
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(50)

    ctx.setToggle(buffState, true)
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(62)
    ctx.reset()
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(50)
  })

  it('enforces stack cap/refresh, ICD, and non-stacking duplicate activators', () => {
    const sharedCritState = stateId('HuTao', 'enlightened_crit')
    const stackState = stateId('Yelan', 'ramping_dmg')

    const critEffect = new StatModifier({
      id: effectId('HuTao', 'enlightened_12'),
      stateId: sharedCritState,
      stat: 'critRate',
      value: 12,
      evidence: [ev],
    })

    const rampingEffect = new DamageBonus({
      id: effectId('Yelan', 'a4_bonus'),
      stateId: stackState,
      stat: 'dmgBonus',
      valuePerStack: 3.5,
      evidence: [ev],
    })

    const ctx = new BattleContext({
      members: [
        {
          id: 'Yelan',
          element: 'hydro',
          baseStats: { hp: 30000, atk: 500, baseAtk: 500, critRate: 60, dmgBonus: 46.6 },
        },
      ],
      states: [
        {
          id: sharedCritState,
          localeNames: { en: 'Enlightened' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [critEffect.id],
          evidence: [ev],
        },
        {
          id: stackState,
          localeNames: { en: 'A4 Ramp' },
          durationSec: 15,
          icdSec: 1,
          stackPolicy: 'cap',
          maxStacks: 3,
          effectIds: [rampingEffect.id],
          evidence: [ev],
        },
      ],
      effects: [critEffect, rampingEffect],
      triggers: [
        {
          id: triggerId('Yelan', 'a4_tick'),
          event: 'second_elapsed',
          activatesStateId: stackState,
          evidence: [ev],
        },
      ],
    })

    // Two distinct activators for the same non-stacking state must not double +12
    ctx.setToggle(sharedCritState, true, 'paramita')
    ctx.setToggle(sharedCritState, true, 'flutter_by')
    expect(ctx.resolveStats('Yelan').stats.critRate).toBe(72)

    // Turning off only one activator keeps state active; turning off both restores baseline
    ctx.setToggle(sharedCritState, false, 'paramita')
    expect(ctx.resolveStats('Yelan').stats.critRate).toBe(72)
    ctx.setToggle(sharedCritState, false, 'flutter_by')
    expect(ctx.resolveStats('Yelan').stats.critRate).toBe(60)

    // ICD (1s) blocks rapid triggers at t=0 and t=0.5, allows t=1.0, t=2.0, caps at 3 stacks
    ctx.dispatch({ type: 'second_elapsed', timestampSec: 0 })
    ctx.dispatch({ type: 'second_elapsed', timestampSec: 0.5 })
    expect(ctx.getState(stackState).stacks).toBe(1)

    ctx.dispatch({ type: 'second_elapsed', timestampSec: 1.0 })
    ctx.dispatch({ type: 'second_elapsed', timestampSec: 2.0 })
    ctx.dispatch({ type: 'second_elapsed', timestampSec: 3.0 })
    expect(ctx.getState(stackState).stacks).toBe(3)
    expect(ctx.resolveStats('Yelan').stats.dmgBonus).toBeCloseTo(46.6 + 10.5, 6)
  })

  it('resolves dependent stat conversions in order and enforces recipient filters', () => {
    const paramitaState = stateId('HuTao', 'paramita')
    const empyreanState = stateId('Empyrean', '4pc')

    const hpPctBuff = new StatModifier({
      id: effectId('Hydro', 'resonance_hp'),
      stateId: paramitaState,
      stat: 'hpPct',
      value: 25,
      phase: 'base-mod',
      recipientFilter: (m) => m.id === 'HuTao',
      evidence: [ev],
    })

    const hpToAtk = new StatModifier({
      id: effectId('HuTao', 'hp_to_atk'),
      stateId: paramitaState,
      stat: 'atk',
      phase: 'conversion',
      formula: new Cap(
        'hutao_atk_cap',
        new ScaleFromStat('hp_scale', 'hp', 6.26, 'percent'),
        {
          max: new Multiply('cap_400', [
            new ReadStat('base_atk', 'baseAtk', 'flat'),
            new Constant('four', 4, 'scalar'),
          ]),
        }
      ),
      recipientFilter: (m) => m.id === 'HuTao',
      evidence: [ev],
    })

    const partyFilterBonus = new DamageBonus({
      id: effectId('Empyrean', 'dmg_30'),
      stateId: empyreanState,
      stat: 'dmgBonus',
      valuePerStack: 30,
      recipientFilter: (m) => m.element === 'pyro' || m.element === 'hydro',
      evidence: [ev],
    })

    const flat = new FlatDamage({
      id: effectId('Test', 'flat_200'),
      stateId: empyreanState,
      value: 200,
      evidence: [ev],
    })
    const indep = new IndependentMultiplier({
      id: effectId('Test', 'indep_50'),
      stateId: empyreanState,
      percent: 50,
      evidence: [ev],
    })
    const shred = new ResistanceShred({
      id: effectId('Test', 'res_shred_20'),
      stateId: empyreanState,
      element: 'pyro',
      percent: 20,
      evidence: [ev],
    })

    const ctx = new BattleContext({
      members: [
        {
          id: 'HuTao',
          element: 'pyro',
          baseStats: { baseHp: 15552, hp: 15552, baseAtk: 700, atk: 700, dmgBonus: 0 },
        },
        {
          id: 'Citlali',
          element: 'cryo',
          baseStats: { baseHp: 12000, hp: 12000, baseAtk: 600, atk: 600, dmgBonus: 0 },
        },
      ],
      states: [
        {
          id: paramitaState,
          localeNames: { en: 'Paramita' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [hpPctBuff.id, hpToAtk.id],
          evidence: [ev],
        },
        {
          id: empyreanState,
          localeNames: { en: 'Empyrean 4pc' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [partyFilterBonus.id, flat.id, indep.id, shred.id],
          evidence: [ev],
        },
      ],
      effects: [hpPctBuff, hpToAtk, partyFilterBonus, flat, indep, shred],
    })

    ctx.setToggle(paramitaState, true)
    ctx.setToggle(empyreanState, true)

    const hutaoResolved = ctx.resolveStats('HuTao')
    // 15552 * 1.25 = 19440 HP -> 19440 * 6.26% = 1216.944 (< 2800 cap) -> 700 + 1216.944 = 1916.944
    expect(hutaoResolved.stats.hp).toBeCloseTo(19440, 6)
    expect(hutaoResolved.stats.atk).toBeCloseTo(1916.944, 3)
    expect(hutaoResolved.stats.dmgBonus).toBe(30)
    expect(hutaoResolved.flatDamage).toBe(200)
    expect(hutaoResolved.independentMultipliers).toEqual([50])
    expect(hutaoResolved.resistanceShreds.pyro).toBe(20)

    // Citlali (Cryo) must NOT receive Empyrean 30% DMG Bonus or Hu Tao's Paramita ATK
    const citlaliResolved = ctx.resolveStats('Citlali')
    expect(citlaliResolved.stats.dmgBonus).toBe(0)
    expect(citlaliResolved.stats.atk).toBe(600)
  })
})
