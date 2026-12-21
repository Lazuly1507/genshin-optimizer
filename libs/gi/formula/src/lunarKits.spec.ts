import type { CharacterKey, WeaponKey } from '@genshin-optimizer/gi/consts'
import {
  conditionalEntries,
  enemy,
  enemyDebuff,
  own,
  ownBuff,
  percent,
} from './data/util'
import { formulaCatalog } from './formulaCatalog'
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
 * M3.7b — the eight Lunar kits on the M3.7a pipeline, real kits and real
 * numbers. Expected hits are assembled here from WR `lunarDmgNode`
 * (`libs/gi/wr/src/reaction/special.ts`, checked 2026-12-21), not copied
 * from `formula.special`:
 *
 *   (MV x stat x reactionMultiplier
 *      x (1 + 6EM/(EM+2000) + <variant>_dmg_) x (1 + <variant>_baseDmg_)
 *    + <variant>_dmgInc + <variant>_directDmgInc)
 *   x CRIT x (1 + <variant>_specialDmg_) x transDef x <resist>_resMulti
 *
 * The one recorded difference is `transDef`: WR's
 * `frac(99999999, (5xlevel+500) x (1-defRed) x (1-defIgn))` is ~0.99999,
 * Pando ignores DEF exactly (KNOWN-DIVERGENCES.md), so it is omitted
 * below and DEF-independence is asserted directly instead.
 *
 * Finals and bucket totals are read from the graph (their kit arithmetic
 * is pinned by the parity finals); what is pinned here is that each
 * writer landed in its own bucket, each bucket sits in its WR position
 * exactly once, listing-local flats do not leak, and the indirect
 * Lunar-Bloom / Lunar-Crystallize listings stay 0. The two listing-local
 * writers that are currently dead because `reactionOnly` / the standard
 * trans CRIT read erase `name` (Zibai C1 stride `lunarcrystallize_dmg_`,
 * Linnea C2 crush `critDMG_`) are deliberately NOT asserted either way:
 * the blocker and the two-line shared patch are recorded in
 * KNOWN-DIVERGENCES.md, and pinning the bug here would make the fix look
 * like a regression.
 */
const weapon: Partial<Record<CharacterKey, WeaponKey>> = {
  Flins: 'FavoniusLance',
  Ineffa: 'FavoniusLance',
  Illuga: 'FavoniusLance',
  Lauma: 'FavoniusCodex',
  Nefer: 'FavoniusCodex',
  Columbina: 'FavoniusCodex',
  Zibai: 'FavoniusSword',
  Linnea: 'FavoniusWarbow',
}
type Member = {
  key: CharacterKey
  c?: number
  conds?: Record<string, number>
}
type Opts = {
  crit?: 'crit' | 'nonCrit' | 'avg'
  res?: number
  enemyLvl?: number
  defRed?: number
  active?: string
}
function build(members: Member[], opts: Opts = {}) {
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
          constellation: m.c ?? 6,
        }),
        ...weaponData({
          key: weapon[m.key]!,
          level: 90,
          ascension: 6,
          refinement: 1,
          location: m.key,
          lock: false,
        }),
        ...artifactsData([])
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
      activeMember: (opts.active ?? '0') as never,
    }),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(opts.enemyLvl ?? 90),
    enemyDebuff.common.preRes.add(opts.res ?? 0.1),
    ...(opts.defRed
      ? [enemyDebuff.common.defRed_.add(percent(opts.defRed))]
      : []),
    ownBuff.common.critMode.add(opts.crit ?? 'nonCrit'),
  ])
}
type Calc = ReturnType<typeof build>
const at = (calc: Calc, src = '0') => calc.withTag({ src })
function listing(calc: Calc, name: string) {
  const read = calc
    .listFormulas(own.listing.formulas)
    .find((x) => (x.tag as { name?: string }).name === name)
  if (!read) throw new Error(`no listing ${name}`)
  return read
}
const hit = (calc: Calc, name: string) =>
  calc.compute(listing(calc, name)).val as number
function indirect(calc: Calc, trans: string) {
  const read = calc.listFormulas(own.listing.formulas).find((x) => {
    const t = x.tag as Record<string, string>
    return t['q'] === 'transCrit' && t['trans'] === trans
  })
  if (!read) throw new Error(`no indirect ${trans}`)
  return calc.compute(read).val as number
}
const curve6 = (em: number) => 1 + (6 * em) / (em + 2000)

/** WR assembly from graph reads, in the listing's own name context. */
function wrHit(
  calc: Calc,
  name: string,
  trans: string,
  ele: string,
  directMulti: number
) {
  const c = calc.withTag({ trans, ele, name })
  const g = (node: never) => c.compute(node).val as number
  const base = calc.withTag({ name }).compute(own.formula.base).val as number
  return {
    base,
    transMulti: g(own.reaction.transMulti as never),
    baseDmg_: g(own.trans.baseDmg_ as never),
    specialDmg_: g(own.trans.specialDmg_ as never),
    dmgInc: g(own.trans.dmgInc as never),
    directDmgInc: g(own.trans.directDmgInc as never),
    value:
      (base *
        directMulti *
        g(own.reaction.transMulti as never) *
        (1 + g(own.trans.baseDmg_ as never)) +
        g(own.trans.dmgInc as never) +
        g(own.trans.directDmgInc as never)) *
      (1 + g(own.trans.specialDmg_ as never)) *
      g(enemy.common.postRes as never),
  }
}

describe('M3.7b Lunar kits (real kits, WR assembly)', () => {
  test('Lunar-Charged: Flins + Ineffa, every bucket once, CRIT/RES, no DEF', () => {
    const team: Member[] = [
      { key: 'Flins' },
      { key: 'Ineffa', conds: { c1AfterShield: 1 } },
    ]
    const calc = at(build(team))
    const w = wrHit(calc, 'burst_middleLunarDmg', 'lunarcharged', 'electro', 3)
    const em = calc.compute(own.final.eleMas).val as number
    // Flins A1 + Ineffa C1 are real Reaction Bonus, additive with the
    // 6EM curve; A0 x2 in baseDmg_, Flins C6 own+team in specialDmg_.
    expect(w.transMulti).toBeGreaterThan(curve6(em) + 0.3)
    expect(w.baseDmg_).toBeGreaterThan(0.1)
    expect(w.specialDmg_).toBeCloseTo(0.45, 6)
    expect(hit(calc, 'burst_middleLunarDmg')).toBeCloseTo(w.value, 4)
    // Ineffa's own direct hits migrated too.
    const ineffa = at(build(team), '1')
    expect((listing(ineffa, 'a1').tag as Record<string, string>)['q']).toBe(
      'special'
    )
    expect(hit(ineffa, 'a1')).toBeCloseTo(
      wrHit(ineffa, 'a1', 'lunarcharged', 'electro', 3).value,
      4
    )
    // Standard CRIT: crit = nonCrit x (1 + final CRIT DMG).
    const cd = calc.compute(own.final.critDMG_).val as number
    expect(
      hit(at(build(team, { crit: 'crit' })), 'burst_middleLunarDmg')
    ).toBeCloseTo(w.value * (1 + cd), 3)
    // DEF ignored exactly (WR transDef ~0.99999 is the recorded gap):
    // enemy level and DEF shred move nothing. RES does.
    expect(
      hit(
        at(build(team, { enemyLvl: 100, defRed: 0.6 })),
        'burst_middleLunarDmg'
      )
    ).toBeCloseTo(w.value, 4)
    expect(
      hit(at(build(team, { res: 0 })), 'burst_middleLunarDmg')
    ).toBeCloseTo(w.value / 0.9, 3)
  })

  test('Lunar-Bloom: Lauma Pale Hymn flat reaches Nefer, indirect stays 0', () => {
    const team: Member[] = [
      { key: 'Lauma', conds: { burstPaleHymn: 1, skillVerdantDew: 3 } },
      { key: 'Nefer' },
    ]
    const lauma = at(build(team))
    const w = wrHit(lauma, 'skill_hold2Dmg', 'lunarbloom', 'dendro', 1)
    const em = lauma.compute(own.final.eleMas).val as number
    expect(w.transMulti).toBeGreaterThan(curve6(em) + 0.2) // C2 Gleam dmg_
    expect(w.baseDmg_).toBeGreaterThan(0)
    expect(w.specialDmg_).toBeCloseTo(0.25, 6) // C6 teamBuff, herself too
    expect(w.dmgInc).toBeGreaterThan(0)
    expect(hit(lauma, 'skill_hold2Dmg')).toBeCloseTo(w.value, 3)
    // The team flat and C6 special reach a teammate's direct hit; Nefer
    // adds her own C6 Gleam special on top (0.25 + 0.15).
    const nefer = at(build(team, { active: '1' }), '1')
    const n = wrHit(nefer, 'skill_shade1Dmg', 'lunarbloom', 'dendro', 1)
    expect(n.dmgInc).toBeCloseTo(w.dmgInc, 6)
    expect(n.specialDmg_).toBeCloseTo(0.4, 6)
    expect(hit(nefer, 'skill_shade1Dmg')).toBeCloseTo(n.value, 3)
    expect(indirect(lauma, 'lunarbloom')).toBe(0)
  })

  test('Nefer skill_nefer2Dmg: dmg below C6, special at C6, one listing', () => {
    for (const [c, q] of [
      [5, 'dmg'],
      [6, 'special'],
    ] as const) {
      const calc = at(build([{ key: 'Nefer', c }]))
      const rows = calc
        .listFormulas(own.listing.formulas)
        .filter((x) => (x.tag as { name?: string }).name === 'skill_nefer2Dmg')
      expect(rows).toHaveLength(1)
      expect((rows[0]!.tag as Record<string, string>)['q']).toBe(q)
      expect(calc.compute(rows[0]!).val as number).toBeGreaterThan(0)
    }
    // Catalog carries both dims so the target selector can pick either.
    expect(Object.keys(formulaCatalog.Nefer!.skill_nefer2Dmg!.dims)).toEqual([
      'dmg',
      'special',
    ])
    const c6 = at(build([{ key: 'Nefer', c: 6 }]))
    expect(hit(c6, 'skill_nefer2Dmg')).toBeCloseTo(
      wrHit(c6, 'skill_nefer2Dmg', 'lunarbloom', 'dendro', 1).value,
      4
    )
  })

  test('Lunar-Crystallize: Zibai + Illuga direct flat, stride flat only stride2', () => {
    const team = (moonfall: boolean): Member[] => [
      {
        key: 'Zibai',
        conds: {
          ...(moonfall ? { a1Moonfall: 1 } : {}),
          c2ShiftMode: 1,
          c6Point: 10,
        },
      },
      { key: 'Illuga', conds: { burstSong: 1 } },
    ]
    const calc = at(build(team(true)))
    const w = wrHit(calc, 'skill_stride2Dmg', 'lunarcrystallize', 'geo', 1.6)
    expect(w.transMulti).toBeCloseTo(1.3, 6) // EM 0 + C2 Shift dmg_
    expect(w.baseDmg_).toBeGreaterThan(0)
    expect(w.specialDmg_).toBeGreaterThan(0) // C6 points
    expect(w.dmgInc).toBeGreaterThan(0) // A1+C2 Moonfall, listing-local
    expect(w.directDmgInc).toBeGreaterThan(0) // Illuga song, direct only
    expect(hit(calc, 'skill_stride2Dmg')).toBeCloseTo(w.value, 3)
    // Sibling Lunar hit: Illuga direct flat yes, stride flat no.
    const burst = wrHit(calc, 'burst_skill2Dmg', 'lunarcrystallize', 'geo', 1.6)
    expect(burst.dmgInc).toBe(0)
    expect(burst.directDmgInc).toBeCloseTo(w.directDmgInc, 6)
    expect(hit(calc, 'burst_skill2Dmg')).toBeCloseTo(burst.value, 3)
    // Ordinary stride1 never sees the Moonfall flat; stride2 does.
    const off = at(build(team(false)))
    expect(hit(off, 'skill_stride1Dmg')).toBeCloseTo(
      hit(calc, 'skill_stride1Dmg'),
      6
    )
    expect(hit(calc, 'skill_stride2Dmg')).toBeGreaterThan(
      hit(off, 'skill_stride2Dmg')
    )
    // James's lock: indirect Lunar-Crystallize is 0 even with both flats on.
    expect(indirect(calc, 'lunarcrystallize')).toBe(0)
  })

  test('Linnea: C1 team flat reaches Zibai, crush nets lumi once', () => {
    const team: Member[] = [
      {
        key: 'Linnea',
        conds: { c1TeamStacks: 1, c1LumiStacks: 10, a1Lumi: 1 },
      },
      { key: 'Zibai' },
    ]
    const calc = at(build(team))
    const hammer = wrHit(
      calc,
      'skill_hammerDmg',
      'lunarcrystallize',
      'geo',
      1.6
    )
    expect(hammer.dmgInc).toBeGreaterThan(0)
    expect(hammer.specialDmg_).toBeCloseTo(0.25, 6) // C6 teamBuff
    expect(hit(calc, 'skill_hammerDmg')).toBeCloseTo(hammer.value, 3)
    const crush = wrHit(calc, 'skill_crushDmg', 'lunarcrystallize', 'geo', 1.6)
    // Crush flat is the lumi amount exactly once (team + (lumi - team)),
    // not team + lumi.
    expect(crush.dmgInc).not.toBeCloseTo(hammer.dmgInc, 3)
    expect(hit(calc, 'skill_crushDmg')).toBeCloseTo(crush.value, 3)
    const zibai = at(build(team, { active: '1' }), '1')
    expect(
      wrHit(zibai, 'burst_skill2Dmg', 'lunarcrystallize', 'geo', 1.6).dmgInc
    ).toBeCloseTo(hammer.dmgInc, 6)
    expect(indirect(calc, 'lunarcrystallize')).toBe(0)
  })

  test('Columbina: domain dmg_ / A0 base / C1-6 special, C4 flat listing-local', () => {
    const mk = (c4: boolean) =>
      build([
        {
          key: 'Columbina',
          conds: { burstDomain: 1, ...(c4 ? { c4Buff: 1 } : {}) },
        },
        { key: 'Flins' },
      ])
    const calc = at(mk(true))
    const off = at(mk(false))
    const w = wrHit(calc, 'skill_lunarchargedDmg', 'lunarcharged', 'electro', 3)
    expect(w.transMulti).toBeGreaterThan(1.2) // domain Reaction Bonus, EM 0
    expect(w.baseDmg_).toBeGreaterThan(0)
    expect(w.specialDmg_).toBeGreaterThan(0.2) // hers 0.2 + Flins C6 team
    expect(w.dmgInc).toBeGreaterThan(0) // C4, this listing only
    expect(hit(calc, 'skill_lunarchargedDmg')).toBeCloseTo(w.value, 3)
    // C4 does not leak: dew hit, indirect Lunar-Charged and the plain
    // (unnamed) bucket are unchanged.
    expect(hit(calc, 'charged_dewDmg')).toBeCloseTo(
      hit(off, 'charged_dewDmg'),
      6
    )
    // Flins' indirect Lunar-Charged (Columbina is Hydro, she lists none)
    // and his direct hit are untouched by her listing-local C4.
    expect(indirect(at(mk(true), '1'), 'lunarcharged')).toBeCloseTo(
      indirect(at(mk(false), '1'), 'lunarcharged'),
      6
    )
    expect(hit(at(mk(true), '1'), 'burst_middleLunarDmg')).toBeCloseTo(
      hit(at(mk(false), '1'), 'burst_middleLunarDmg'),
      6
    )
    expect(
      calc
        .withTag({ trans: 'lunarcharged', ele: 'electro' })
        .compute(own.trans.dmgInc).val
    ).toBe(0)
    expect(hit(calc, 'skill_lunarchargedDmg')).toBeGreaterThan(
      hit(off, 'skill_lunarchargedDmg')
    )
  })
})
