import { describe, expect, it } from 'vitest'
import { calculate, resFactor, type CalcInput } from './calc'

const base: CalcInput = {
  scalingStatValue: 2000,
  talentPercent: 200,
  flatDmgInc: 0,
  dmgBonusPercent: 0,
  independentPercents: [],
  critRatePercent: 50,
  critDmgPercent: 100,
  charLevel: 90,
  enemyLevel: 90,
  enemyResPercent: 10,
  resShredPercent: 0,
  defShredPercent: 0,
  defIgnorePercent: 0,
  reactionMulti: 1,
}

describe('calculate', () => {
  it('separates flat, DMG Bonus and independent multiplier buckets', () => {
    const r = calculate({
      ...base,
      flatDmgInc: 150,
      dmgBonusPercent: 300,
      independentPercents: [150],
      enemyResPercent: 0,
    })
    // base = 2000*200% + 150 = 4150; factors 4 * 2.5 = 10; def 0.5
    expect(r.base).toBe(4150)
    expect(r.dmgBonusFactor).toBe(4)
    expect(r.independentFactor).toBe(2.5)
    expect(r.nonCrit).toBeCloseTo(4150 * 10 * 0.5)
  })

  it('crit and average use capped crit rate', () => {
    const r = calculate(base)
    expect(r.crit).toBeCloseTo(r.nonCrit * 2)
    expect(r.average).toBeCloseTo(r.nonCrit * 1.5)
  })

  it('res factor follows the piecewise rule', () => {
    expect(resFactor(10)).toBeCloseTo(0.9)
    expect(resFactor(-20)).toBeCloseTo(1.1)
    expect(resFactor(100)).toBeCloseTo(0.2)
  })
})
