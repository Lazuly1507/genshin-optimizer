import {
  genshinCalculatorWithEntries,
  own,
  ownBuff,
  pandoContextEntries,
  teamData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { describe, expect, test } from 'vitest'
import { StatFilterTagToTag } from './index'

// Group A stat filters read own.final.* (final = premod for % stats);
// dmg_ ele/move tags gather untagged + matching writers only.
describe('stat filter group A reads', () => {
  const calc = genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
    ...withMember(
      '0',
      ownBuff.premod.heal_.add(0.2),
      ownBuff.premod.shield_.add(0.15),
      ownBuff.premod.atkSPD_.add(0.1),
      ownBuff.premod.dmg_.add(0.05),
      ownBuff.premod.dmg_.geo.add(0.1),
      ownBuff.premod.dmg_.burst.add(0.2),
      ownBuff.premod.dmg_.pyro.add(0.3),
      ownBuff.premod.dmg_.skill.add(0.4)
    ),
  ]).withTag({ src: '0' })

  const read = (tag: Parameters<typeof StatFilterTagToTag>[0]) => {
    const t = StatFilterTagToTag(tag)
    return calc.compute(
      own[t.qt as 'final'][t.q as 'heal_'].withTag({
        ...(t.ele ? { ele: t.ele } : {}),
        ...(t.move ? { move: t.move } : {}),
      })
    ).val
  }

  test('heal_/shield_/atkSPD_ final reads', () => {
    expect(read({ q: 'heal_', qt: 'final' })).toBeCloseTo(0.2)
    expect(read({ q: 'shield_', qt: 'premod' })).toBeCloseTo(0.15)
    expect(read({ q: 'atkSPD_', qt: 'premod' })).toBeCloseTo(0.1)
  })

  test('dmg_ ele, move, and ele x move gather matching writers', () => {
    // untagged 0.05 + geo 0.10
    expect(read({ q: 'dmg_', qt: 'final', ele: 'geo' })).toBeCloseTo(0.15)
    // untagged 0.05 + burst 0.20
    expect(read({ q: 'dmg_', qt: 'final', move: 'burst' })).toBeCloseTo(0.25)
    // untagged + geo + burst (pyro/skill excluded)
    expect(
      read({ q: 'dmg_', qt: 'final', ele: 'geo', move: 'burst' })
    ).toBeCloseTo(0.35)
  })
})
