import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { ICharacter } from '@genshin-optimizer/gi/good'
import type { ResonanceTicks } from './data/common/conds'
import { physicalResEntries, resonanceEntries } from './data/common/conds'
import { enemy, own, ownBuff, team } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { charData, pandoContextEntries, teamData, withMember } from './util'

const char = (key: CharacterKey): ICharacter => ({
  key,
  level: 1,
  talent: { auto: 1, skill: 1, burst: 1 },
  ascension: 0,
  constellation: 0,
})
const members = ['0', '1', '2', '3'] as const
/** Lv.1 A0 C0 party, no conditionals but the resonance ticks under test. */
function party(
  keys: CharacterKey[],
  ticks: Partial<ResonanceTicks> = {},
  activeMember = '0',
  physical: { superconduct?: boolean; oppInsidePole?: boolean } = {}
) {
  const srcs = members.slice(0, keys.length)
  const calc = genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...keys.flatMap((k, i) => withMember(srcs[i]!, ...charData(char(k)))),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({ memberKeys: srcs, activeMember }),
    ...resonanceEntries(ticks),
    ...physicalResEntries(physical),
  ])
  const mem = (i: number) => calc.withTag({ src: srcs[i] })
  return { calc, mem, val: (node: never, i = 0) => mem(i).compute(node).val }
}
const allOn: ResonanceTicks = {
  enemyFrozen: true,
  hasShield: true,
  geoResShred: true,
  nearbyDendro1: true,
  nearbyDendro2: true,
}

describe('elemental resonance (WR Resonance.tsx numbers)', () => {
  test('3-member parties get no resonance at all, ticks on', () => {
    const cases: CharacterKey[][] = [
      ['Amber', 'Xiangling', 'Lisa'],
      ['Barbara', 'Xingqiu', 'Lisa'],
      ['Kaeya', 'Chongyun', 'Lisa'],
      ['Noelle', 'Ningguang', 'Lisa'],
      ['Collei', 'Tighnari', 'Lisa'],
      ['Sucrose', 'Jean', 'Lisa'],
    ]
    for (const keys of cases) {
      const { calc, val } = party(keys, allOn)
      expect(calc.compute(team.common.count.pyro).val).toBeLessThanOrEqual(2)
      expect(val(own.premod.atk_ as never)).toBe(0)
      expect(val(own.premod.hp_ as never)).toBe(0)
      expect(val(own.final.critRate_ as never)).toBeCloseTo(0.05, 10)
      expect(val(own.premod.shield_ as never)).toBe(0)
      expect(val(own.premod.dmg_ as never)).toBe(0)
      expect(val(own.premod.eleMas as never)).toBe(0)
      expect(val(own.premod.staminaDec_ as never)).toBe(0)
      expect(val(own.premod.moveSPD_ as never)).toBe(0)
      expect(val(own.premod.cdRed_ as never)).toBe(0)
      expect(val(enemy.common.preRes.geo as never)).toBe(0)
    }
  })

  test('Fervent Flames / Soothing Water: +25% whole party', () => {
    const pyro = party(['Amber', 'Xiangling', 'Lisa', 'Barbara'])
    expect(pyro.val(own.premod.atk_ as never)).toBeCloseTo(0.25, 10)
    expect(pyro.val(own.premod.atk_ as never, 2)).toBeCloseTo(0.25, 10)
    const hydro = party(['Barbara', 'Xingqiu', 'Lisa', 'Amber'])
    expect(hydro.val(own.premod.hp_ as never)).toBeCloseTo(0.25, 10)
    expect(hydro.val(own.premod.hp_ as never, 3)).toBeCloseTo(0.25, 10)
  })

  test('Shattering Ice: +15% CRIT Rate (final) only with enemyFrozen', () => {
    const keys: CharacterKey[] = ['Kaeya', 'Chongyun', 'Lisa', 'Amber']
    expect(party(keys).val(own.final.critRate_ as never)).toBeCloseTo(0.05, 10)
    const on = party(keys, { enemyFrozen: true })
    expect(on.val(own.final.critRate_ as never)).toBeCloseTo(0.2, 10)
    expect(on.val(own.final.critRate_ as never, 2)).toBeCloseTo(0.2, 10)
    // WR teamBuff.total (on-hit): premod is untouched
    expect(on.val(own.premod.critRate_ as never)).toBeCloseTo(0.05, 10)
  })

  test('Enduring Rock: shield +15%, DMG +15% on-field only, Geo RES -20% separate tick', () => {
    const keys: CharacterKey[] = ['Noelle', 'Ningguang', 'Lisa', 'Amber']
    const off = party(keys)
    expect(off.val(own.premod.shield_ as never)).toBeCloseTo(0.15, 10)
    expect(off.val(own.premod.dmg_ as never)).toBe(0)
    expect(off.val(enemy.common.preRes.geo as never)).toBe(0)

    const shield = party(keys, { hasShield: true })
    expect(shield.val(own.premod.dmg_ as never)).toBeCloseTo(0.15, 10)
    expect(shield.val(own.premod.dmg_ as never, 1)).toBe(0) // off-field
    expect(shield.val(enemy.common.preRes.geo as never)).toBe(0)

    // On-field scope follows the active member, not slot 0
    const swapped = party(keys, { hasShield: true }, '1')
    expect(swapped.val(own.premod.dmg_ as never)).toBe(0)
    expect(swapped.val(own.premod.dmg_ as never, 1)).toBeCloseTo(0.15, 10)

    const shred = party(keys, { geoResShred: true })
    expect(shred.val(enemy.common.preRes.geo as never)).toBeCloseTo(-0.2, 10)
    expect(shred.val(enemy.common.preRes.pyro as never)).toBe(0)
    expect(shred.val(own.premod.dmg_ as never)).toBe(0)

    const both = party(keys, { hasShield: true, geoResShred: true })
    expect(both.val(own.premod.dmg_ as never)).toBeCloseTo(0.15, 10)
    expect(both.val(enemy.common.preRes.geo as never)).toBeCloseTo(-0.2, 10)
  })

  test('Sprawling Greenery: 50 / 80 / 70 / 100 EM', () => {
    const keys: CharacterKey[] = ['Collei', 'Tighnari', 'Lisa', 'Amber']
    expect(party(keys).val(own.premod.eleMas as never)).toBe(50)
    expect(
      party(keys, { nearbyDendro1: true }).val(own.premod.eleMas as never)
    ).toBe(80)
    expect(
      party(keys, { nearbyDendro2: true }).val(own.premod.eleMas as never)
    ).toBe(70)
    const both = party(keys, { nearbyDendro1: true, nearbyDendro2: true })
    expect(both.val(own.premod.eleMas as never)).toBe(100)
    expect(both.val(own.premod.eleMas as never, 2)).toBe(100)
  })

  test('Impetuous Winds: stamina -15%, move +10%, CD -5%', () => {
    const p = party(['Sucrose', 'Jean', 'Lisa', 'Amber'])
    expect(p.val(own.premod.staminaDec_ as never)).toBeCloseTo(-0.15, 10)
    expect(p.val(own.premod.moveSPD_ as never)).toBeCloseTo(0.1, 10)
    expect(p.val(own.premod.cdRed_ as never)).toBeCloseTo(-0.05, 10)
    expect(p.val(own.premod.cdRed_ as never, 3)).toBeCloseTo(-0.05, 10)
  })

  test('4 members but only 1 of the element: nothing', () => {
    const p = party(['Amber', 'Lisa', 'Barbara', 'Kaeya'], allOn)
    expect(p.val(own.premod.atk_ as never)).toBe(0)
    expect(p.val(own.final.critRate_ as never)).toBeCloseTo(0.05, 10)
    expect(p.val(own.premod.eleMas as never)).toBe(0)
  })

  test('superconduct/oppInsidePole: -40% Physical RES once, OR, no party-size gate', () => {
    const four: CharacterKey[] = ['Kaeya', 'Lisa', 'Amber', 'Barbara']
    const res = (keys: CharacterKey[], physical = {}) =>
      party(keys, {}, '0', physical).val(enemy.common.preRes.physical as never)
    expect(res(four)).toBe(0)
    expect(res(four, { superconduct: true })).toBeCloseTo(-0.4, 10)
    expect(res(four, { oppInsidePole: true })).toBeCloseTo(-0.4, 10)
    expect(res(four, { superconduct: true, oppInsidePole: true })).toBeCloseTo(
      -0.4,
      10
    )
    expect(res(['Kaeya'], { superconduct: true })).toBeCloseTo(-0.4, 10)
    expect(res(['Lisa'], { oppInsidePole: true })).toBeCloseTo(-0.4, 10)
    expect(
      res(['Amber', 'Barbara', 'Sucrose', 'Noelle'], {
        superconduct: true,
        oppInsidePole: true,
      })
    ).toBe(0)
  })
})
