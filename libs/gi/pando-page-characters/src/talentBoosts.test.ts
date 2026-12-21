import { allCharacterKeys } from '@genshin-optimizer/gi/consts'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'
import type { TalentKey } from './talentBoosts'
import { constellationTalentBoosts, displayedTalent } from './talentBoosts'

const charDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../formula/src/data/char'
)
const shown = (
  key: Parameters<typeof displayedTalent>[0],
  c: number,
  talent = { auto: 9, skill: 10, burst: 8 }
) =>
  Object.fromEntries(
    (['auto', 'skill', 'burst'] as const).map((k) => [
      k,
      displayedTalent(key, c, k, talent[k]).total,
    ])
  )

describe('C3/C5 talent boosts (M3.5b)', () => {
  it('table matches the Pando formula source for every character', () => {
    // Source of truth: ownBuff.char.<talent>.add(cmpGE(constellation,
    // 3|5, 3)) in libs/gi/formula. Any drift, new character or changed
    // boost shape fails here instead of showing a wrong card number.
    for (const key of allCharacterKeys) {
      const src = readFileSync(join(charDir, `${key}.ts`), 'utf8')
      const found = [
        ...src.matchAll(
          /ownBuff\.char\.(auto|skill|burst)\.add\(cmpGE\(constellation, ([35]), 3\)\)/g
        ),
      ]
      if (key === 'Aloy') {
        expect(found, key).toEqual([]) // no constellations at all
        expect(constellationTalentBoosts[key]).toBeUndefined()
        continue
      }
      expect(found.length, key).toBe(2)
      const byC = Object.fromEntries(
        found.map((m) => [m[2], m[1] as TalentKey])
      )
      expect(constellationTalentBoosts[key], key).toEqual([byC[3], byC[5]])
      expect(byC[3], key).not.toBe(byC[5])
    }
    expect(Object.keys(constellationTalentBoosts).length).toBe(
      allCharacterKeys.length - 1
    )
  })

  it('C0/C2 base, C3 +3 on the right talent, C5/C6 +3 on both', () => {
    // HuTao: C3 skill (E), C5 burst (Q)
    expect(shown('HuTao', 0)).toEqual({ auto: 9, skill: 10, burst: 8 })
    expect(shown('HuTao', 2)).toEqual({ auto: 9, skill: 10, burst: 8 })
    expect(shown('HuTao', 3)).toEqual({ auto: 9, skill: 13, burst: 8 })
    expect(shown('HuTao', 4)).toEqual({ auto: 9, skill: 13, burst: 8 })
    expect(shown('HuTao', 5)).toEqual({ auto: 9, skill: 13, burst: 11 })
    expect(shown('HuTao', 6)).toEqual({ auto: 9, skill: 13, burst: 11 })
    // Base level is preserved for the editor, with the source C
    expect(displayedTalent('HuTao', 6, 'skill', 10)).toEqual({
      base: 10,
      boost: 3,
      total: 13,
      from: 3,
    })
    expect(displayedTalent('HuTao', 6, 'burst', 8).from).toBe(5)
    expect(displayedTalent('HuTao', 6, 'auto', 9).boost).toBe(0)
  })

  it('exceptions: reversed E/Q, Normal Attack boosts, Travelers, Aloy', () => {
    expect(shown('Amber', 3)).toEqual({ auto: 9, skill: 10, burst: 11 })
    expect(shown('Amber', 5)).toEqual({ auto: 9, skill: 13, burst: 11 })
    // C3 Normal Attack (A), skill never boosted
    expect(shown('Arlecchino', 6)).toEqual({
      auto: 12,
      skill: 10,
      burst: 11,
    })
    // C5 Normal Attack
    expect(shown('Varesa', 3)).toEqual({ auto: 9, skill: 10, burst: 11 })
    expect(shown('Varesa', 6)).toEqual({ auto: 12, skill: 10, burst: 11 })
    expect(shown('Mitya', 6)).toEqual({ auto: 12, skill: 13, burst: 8 })
    // Traveler elements differ from each other
    expect(constellationTalentBoosts.TravelerAnemo).toEqual(['burst', 'skill'])
    expect(constellationTalentBoosts.TravelerPyro).toEqual(['skill', 'burst'])
    expect(shown('Aloy', 6)).toEqual({ auto: 9, skill: 10, burst: 8 })
  })

  it('Vesna/Vodyanitsa C3 Skill, C5 Burst (M3.7d fixup, were swapped)', () => {
    for (const key of ['Vesna', 'Vodyanitsa'] as const) {
      expect(constellationTalentBoosts[key]).toEqual(['skill', 'burst'])
      expect(shown(key, 2)).toEqual({ auto: 9, skill: 10, burst: 8 })
      expect(shown(key, 3)).toEqual({ auto: 9, skill: 13, burst: 8 })
      expect(shown(key, 4)).toEqual({ auto: 9, skill: 13, burst: 8 })
      expect(shown(key, 5)).toEqual({ auto: 9, skill: 13, burst: 11 })
      expect(shown(key, 6)).toEqual({ auto: 9, skill: 13, burst: 11 })
      expect(displayedTalent(key, 6, 'skill', 10).from).toBe(3)
      expect(displayedTalent(key, 6, 'burst', 8).from).toBe(5)
    }
  })

  it('beta 7.3.50 Pingmo/Qingping follow their Pando formula', () => {
    for (const key of ['Pingmo', 'Qingping'] as const) {
      expect(constellationTalentBoosts[key]).toEqual(['skill', 'burst'])
      expect(shown(key, 2)).toEqual({ auto: 9, skill: 10, burst: 8 })
      expect(shown(key, 3)).toEqual({ auto: 9, skill: 13, burst: 8 })
      expect(shown(key, 6)).toEqual({ auto: 9, skill: 13, burst: 11 })
    }
  })
})
