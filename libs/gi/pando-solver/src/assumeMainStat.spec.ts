import { describe, expect, it } from 'vitest'
import { assumedMainStatVal } from './index'

// Assume Main Stat Level projection: never lowers, caps by rarity,
// substats untouched (candidate builder only swaps the main value).
const art = (over: Record<string, unknown>) =>
  ({
    mainStatKey: 'atk_',
    mainStatVal: 10,
    rarity: 5,
    level: 0,
    ...over,
  }) as Parameters<typeof assumedMainStatVal>[0]

describe('assumedMainStatVal', () => {
  it('assume 0 or equal level returns cached value exactly', () => {
    expect(assumedMainStatVal(art({}), 0)).toBe(10)
    expect(assumedMainStatVal(art({ level: 20, mainStatVal: 46.6 }), 20)).toBe(46.6)
  })
  it('never lowers a +20 piece at assume 16', () => {
    expect(assumedMainStatVal(art({ level: 20, mainStatVal: 46.6 }), 16)).toBe(46.6)
  })
  it('caps by rarity: 4*=16, 3*=12, 2*=4, 1*=4', () => {
    const at = (rarity: number) =>
      assumedMainStatVal(art({ rarity, level: 0 }), 20)
    expect(at(4)).toBe(assumedMainStatVal(art({ rarity: 4, level: 0 }), 16))
    expect(at(3)).toBe(assumedMainStatVal(art({ rarity: 3, level: 0 }), 12))
    expect(at(2)).toBe(assumedMainStatVal(art({ rarity: 2, level: 0 }), 4))
    expect(at(1)).toBe(assumedMainStatVal(art({ rarity: 1, level: 0 }), 4))
    expect(at(5)).toBeGreaterThan(at(4))
  })
  it('level above max or unknown rarity keeps cached, no crash', () => {
    expect(assumedMainStatVal(art({ rarity: 4, level: 20, mainStatVal: 99 }), 20)).toBe(99)
    expect(
      assumedMainStatVal(art({ rarity: 9, mainStatVal: 7 }), 20)
    ).toBe(7)
  })
  it('projects flower hp / plume atk flat and goblet percent', () => {
    expect(
      assumedMainStatVal(art({ mainStatKey: 'hp', mainStatVal: 717 }), 20)
    ).toBe(4780)
    expect(
      assumedMainStatVal(art({ mainStatKey: 'atk', mainStatVal: 47 }), 20)
    ).toBe(311)
    expect(assumedMainStatVal(art({ mainStatVal: 7 }), 20)).toBeCloseTo(46.6, 0)
  })
})
