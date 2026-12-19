import { describe, expect, it } from 'vitest'
import { getWeaponMainSubStats } from './weaponMainSubStats'

describe('getWeaponMainSubStats (gi/stats, no WR sheets)', () => {
  it('Staff of Homa Lv.90 asc6: 608.07 ATK, 66.2% CRIT DMG', () => {
    const [main, sub] = getWeaponMainSubStats({
      key: 'StaffOfHoma',
      level: 90,
      ascension: 6,
    })
    expect(main!.path).toBe('atk')
    expect(main!.value).toBeCloseTo(608.07, 2)
    expect(sub!.path).toBe('critDMG_')
    expect(sub!.value).toBeCloseTo(0.662, 3)
  })
  it('weapon without sub stat has only the main stat', () => {
    const stats = getWeaponMainSubStats({
      key: 'DullBlade',
      level: 1,
      ascension: 0,
    })
    expect(stats).toHaveLength(1)
    expect(stats[0]!.path).toBe('atk')
  })
  it('beta polearms resolve from stats', () => {
    for (const key of ['BetaPoleCarpio', 'BetaPoleJiegui'] as const) {
      const stats = getWeaponMainSubStats({ key, level: 90, ascension: 6 })
      expect(stats[0]!.path).toBe('atk')
      expect(stats[0]!.value).toBeGreaterThan(0)
    }
  })
})
