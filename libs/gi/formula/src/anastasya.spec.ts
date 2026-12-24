import type { CharacterKey, WeaponKey } from '@genshin-optimizer/gi/consts'
import { conditionalEntries, enemyDebuff, own, ownBuff } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import {
  artifactsData,
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

/**
 * Anastasya (10000149) production kit, hand-written from the raw Lunaris
 * EN/CHS payload. Pins: default Blessing of Love when unset, P1/C1/C4
 * Accolades (+ manual one-share conditional), C2 Love reaction CRIT DMG
 * isolation, C2 Honor 130% exactly once (Doom 1-Hit included), Elevation
 * in `trans.specialDmg_` (C2/C6 Love party-wide, C6 Honor self), Q Love
 * Reaction Bonus isolation, and the P3 base DMG cap at 2000 ATK.
 * P2 is deliberately unwired (KNOWN-DIVERGENCES.md).
 */
const weapon: Partial<Record<CharacterKey, WeaponKey>> = {
  Anastasya: 'FavoniusWarbow',
  Odette: 'FavoniusSword',
  Nahida: 'FavoniusCodex',
}
type Member = {
  key: CharacterKey
  c?: number
  conds?: Record<string, number>
  atk?: number
}
function build(members: Member[], crit: 'crit' | 'nonCrit' = 'nonCrit') {
  const keys = members.map((_, i) => String(i))
  return genshinCalculatorWithEntries([
    ...teamData(keys as never),
    ...members.flatMap((m, i) =>
      withMember(
        String(i) as never,
        ...charData({
          key: m.key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: m.c ?? 0,
        }),
        ...weaponData({
          key: weapon[m.key]!,
          level: 90,
          ascension: 6,
          refinement: 1,
          location: m.key,
          lock: false,
        }),
        ...artifactsData([]),
        ...(m.atk ? [ownBuff.premod.atk.add(m.atk)] : [])
      )
    ),
    ...members.flatMap((m, i) =>
      Object.entries(m.conds ?? {}).map(([name, value]) =>
        conditionalEntries(
          m.key as never,
          String(i) as never,
          null
        )(name, value)
      )
    ),
    ...pandoContextEntries({
      memberKeys: keys as never,
      activeMember: '0' as never,
    }),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add(crit),
  ])
}
type Calc = ReturnType<typeof build>
const at = (calc: Calc, src = '0') => calc.withTag({ src })
function listingNames(calc: Calc) {
  return calc
    .listFormulas(own.listing.formulas)
    .map((x) => (x.tag as { name?: string }).name)
}
function hit(calc: Calc, name: string) {
  const read = calc
    .listFormulas(own.listing.formulas)
    .find((x) => (x.tag as { name?: string }).name === name)
  if (!read) throw new Error(`no listing ${name}`)
  return calc.compute(read).val as number
}
const read = (calc: Calc, node: never) => calc.compute(node).val as number
const transRead = (calc: Calc, trans: string, name = 'x') =>
  calc.withTag({ trans, ele: 'cryo', name })

describe('Anastasya (10000149)', () => {
  test('unset Blessing is Love: bow/Crown/Q-Love listed, Honor and SS hidden', () => {
    const calc = at(build([{ key: 'Anastasya' }]))
    const names = listingNames(calc)
    for (const n of [
      'normal_0',
      'charged_aimedCharged',
      'skill',
      'skill_crownDmg',
      'skill_crownStellarconductDmg',
      'burst',
      'burst_triumphStellarconductDmg',
    ])
      expect(names).toContain(n)
    for (const n of [
      'skill_holdDmg',
      'skill_spearNormal_0',
      'skill_crownStellarswirlDmg',
      'burst_evernightStellarconductDmg',
      'burst_doom1CryoDmg',
    ])
      expect(names).not.toContain(n)
    // Radiance flag is explicit-sc only (Starsealed Edict), unset = 0.
    expect(read(calc, own.common.radianceSc as never)).toBe(0)
    const sc = at(
      build([{ key: 'Anastasya', conds: { a0StellarRadiance: 1 } }])
    )
    expect(read(sc, own.common.radianceSc as never)).toBe(1)
    const ss = at(
      build([{ key: 'Anastasya', conds: { a0StellarRadiance: 2 } }])
    )
    expect(listingNames(ss)).toContain('skill_crownStellarswirlDmg')
    expect(listingNames(ss)).not.toContain('skill_crownStellarconductDmg')
  })

  test('conds off: no Accolades/C2/Q buff on teammates; P3 passive only', () => {
    const calc = build([
      { key: 'Anastasya', c: 6 },
      { key: 'Odette' },
      { key: 'Nahida' },
    ])
    const odette = at(calc, '1')
    const nahida = at(calc, '2')
    const solo = at(build([{ key: 'Odette' }]))
    expect(read(odette, own.final.critDMG_ as never)).toBeCloseTo(
      read(solo, own.final.critDMG_ as never),
      9
    )
    expect(read(nahida, own.final.eleMas as never)).toBeCloseTo(115.2, 9) // Nahida ascension EM only
    const ana = at(calc)
    const atk = read(ana, own.final.atk as never)
    // Odette's own Stellar Jubilee stacks with Anastasya's P3.
    const odetteAtk = read(odette, own.final.atk as never)
    const expected =
      Math.min(0.007 * (atk / 100), 0.14) +
      Math.min(0.007 * (odetteAtk / 100), 0.14)
    expect(
      read(transRead(odette, 'stellarconduct'), own.trans.baseDmg_ as never)
    ).toBeCloseTo(expected, 9)
    expect(
      read(transRead(odette, 'stellarswirl'), own.trans.baseDmg_ as never)
    ).toBeCloseTo(expected, 9)
  })

  test('P3 base DMG: continuous 0.7%/100 ATK, cap 14% at 2000 ATK', () => {
    for (const [extra, cap] of [
      [0, false],
      [5000, true],
    ] as const) {
      const calc = at(build([{ key: 'Anastasya', atk: extra }]))
      const atk = read(calc, own.final.atk as never)
      const baseDmg_ = read(
        transRead(calc, 'stellarconduct'),
        own.trans.baseDmg_ as never
      )
      expect(baseDmg_).toBeCloseTo(Math.min(0.00007 * atk, 0.14), 9)
      if (cap) expect(baseDmg_).toBeCloseTo(0.14, 9)
    }
  })

  test('Accolades C1/C4 split by element; share conditional adds one more', () => {
    const team = (c: number, conds: Record<string, number>): Member[] => [
      { key: 'Anastasya', c, conds },
      { key: 'Odette' },
      { key: 'Nahida' },
    ]
    const c1 = build(team(1, { afterSkill: 1 }))
    // Self is Cryo: CRIT DMG +12%, ATK +15% (premod atk_ read via final).
    expect(read(at(c1), own.premod.critDMG_ as never)).toBeCloseTo(
      read(
        at(build([{ key: 'Anastasya', c: 1 }])),
        own.premod.critDMG_ as never
      ) + 0.12,
      9
    )
    expect(read(at(c1, '2'), own.final.eleMas as never)).toBeCloseTo(
      115.2 + 60,
      9
    )
    const c4 = build(team(4, { afterSkill: 1 }))
    expect(read(at(c4, '2'), own.final.eleMas as never)).toBeCloseTo(
      115.2 + 78,
      9
    )
    const c4Share = build(team(4, { afterSkill: 1, accoladesShare: 1 }))
    expect(read(at(c4Share, '2'), own.final.eleMas as never)).toBeCloseTo(
      115.2 + 156,
      9
    )
    // Cryo teammate ATK: compare final ATK with/without the tick.
    const off = build(team(4, {}))
    const atkRatio =
      read(at(c4, '1'), own.final.atk as never) /
      read(at(off, '1'), own.final.atk as never)
    expect(atkRatio).toBeGreaterThan(1.15)
    // Non-Cryo teammate gets no ATK half.
    expect(read(at(c4, '2'), own.final.atk as never)).toBeCloseTo(
      read(at(off, '2'), own.final.atk as never),
      9
    )
  })

  test('C2 Love reaction CRIT DMG +50% stays in the trans bucket', () => {
    const conds = { afterSkill: 1 }
    const c1 = at(build([{ key: 'Anastasya', c: 1, conds }]))
    const c2 = at(build([{ key: 'Anastasya', c: 2, conds }]))
    const critIn = (calc: Calc) =>
      read(
        transRead(calc, 'stellarconduct', 'skill_crownStellarconductDmg'),
        own.final.critDMG_ as never
      )
    expect(critIn(c2) - critIn(c1)).toBeCloseTo(0.5, 9)
    // Ordinary CRIT DMG and the ordinary Crown hit do not move.
    expect(read(c2, own.final.critDMG_ as never)).toBeCloseTo(
      read(c1, own.final.critDMG_ as never),
      9
    )
    const c1Crit = at(build([{ key: 'Anastasya', c: 1, conds }], 'crit'))
    const c2Crit = at(build([{ key: 'Anastasya', c: 2, conds }], 'crit'))
    expect(hit(c2Crit, 'skill_crownDmg')).toBeCloseTo(
      hit(c1Crit, 'skill_crownDmg'),
      6
    )
    expect(hit(c2Crit, 'skill_crownStellarconductDmg')).toBeGreaterThan(
      hit(c1Crit, 'skill_crownStellarconductDmg')
    )
  })

  test('Q Love Reaction Bonus +30% (Lv.10) stays in dmg_.stellarconduct', () => {
    const off = at(build([{ key: 'Anastasya' }]))
    const on = at(build([{ key: 'Anastasya', conds: { toTheNewWorld: 1 } }]))
    const bonus = (calc: Calc) =>
      read(
        transRead(calc, 'stellarconduct', 'skill_crownStellarconductDmg'),
        own.final.dmg_ as never
      )
    expect(bonus(on) - bonus(off)).toBeCloseTo(0.3, 9)
    expect(read(on, own.final.dmg_ as never)).toBeCloseTo(
      read(off, own.final.dmg_ as never),
      9
    )
    expect(hit(on, 'skill_crownDmg')).toBeCloseTo(hit(off, 'skill_crownDmg'), 6)
    expect(hit(on, 'skill_crownStellarconductDmg')).toBeGreaterThan(
      hit(off, 'skill_crownStellarconductDmg')
    )
  })

  test('C2 Honor 130% exactly once on spear NA, Evernight and Doom 1-Hit', () => {
    const conds = { blessing: 2, afterSkill: 1 }
    const c1 = at(build([{ key: 'Anastasya', c: 1, conds }]))
    const c2 = at(build([{ key: 'Anastasya', c: 2, conds }]))
    for (const n of [
      'skill_spearNormal_0',
      'skill_spearStellarconduct_0',
      'burst_evernightStellarconductDmg',
      'burst_doom1CryoDmg',
      'burst_doom1StellarconductDmg',
      'burst_doom3StellarconductDmg',
    ]) {
      // C2 also adds Elevation +5% to Stellar hits; divide it back out.
      const elevation = n.includes('Stellarconduct') ? 1.05 : 1
      expect(hit(c2, n) / hit(c1, n)).toBeCloseTo(1.3 * elevation, 9)
    }
    // Bow listings are gone in Honor; spear sequence is Cryo.
    expect(listingNames(c2)).not.toContain('normal_0')
    expect(listingNames(c2)).toContain('skill_spearNormal_4')
  })

  test('Elevation: C2 +5% party, C6 Love +10% party, C6 Honor +20% self', () => {
    const special = (calc: Calc) =>
      read(transRead(calc, 'stellarconduct'), own.trans.specialDmg_ as never)
    const love = build([
      { key: 'Anastasya', c: 6, conds: { afterSkill: 1 } },
      { key: 'Odette' },
    ])
    expect(special(at(love))).toBeCloseTo(0.15, 9)
    expect(special(at(love, '1'))).toBeCloseTo(0.15, 9)
    const honor = build([
      { key: 'Anastasya', c: 6, conds: { blessing: 2, afterSkill: 1 } },
      { key: 'Odette' },
    ])
    expect(special(at(honor))).toBeCloseTo(0.25, 9)
    expect(special(at(honor, '1'))).toBeCloseTo(0.05, 9)
    const off = build([{ key: 'Anastasya', c: 6 }])
    expect(special(at(off))).toBeCloseTo(0, 9)
  })

  test('C6 procs: Triumph x2 (Love), Doom stage 3 x2.5 (Honor)', () => {
    const love = at(build([{ key: 'Anastasya', c: 6 }]))
    expect(
      hit(love, 'c6_triumphStellarconductDmg') /
        hit(love, 'burst_triumphStellarconductDmg')
    ).toBeCloseTo(2, 9)
    const honor = at(
      build([{ key: 'Anastasya', c: 6, conds: { blessing: 2 } }])
    )
    expect(
      hit(honor, 'c6_doom3StellarconductDmg') /
        hit(honor, 'burst_doom3StellarconductDmg')
    ).toBeCloseTo(2.5, 9)
  })
})
