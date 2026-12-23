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
 * Lunar-Bloom / Lunar-Crystallize listings stay 0. M3.7c then kept `name`
 * in `reactionOnly` and the standard trans CRIT read, so the two
 * listing-local overlays that were dead through M3.7b (Zibai C1 stride
 * `lunarcrystallize_dmg_`, Linnea C2 crush `critDMG_`) are asserted in
 * their own block below, with the sibling / indirect listings pinned
 * unchanged and a classic `reactionOnly` hit pinned absolute.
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
  Gorou: 'FavoniusWarbow',
}
type Member = {
  key: CharacterKey
  c?: number
  conds?: Record<string, number>
  arts?: Parameters<typeof artifactsData>[0]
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
        ...artifactsData(m.arts ?? [])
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

  test('Linnea C1 flats read total DEF; A4 eleMas stays premod DEF', () => {
    // WR sheets Linnea: C1 team/lumi flats are `total.def`, A4 eleMas is
    // `premod.def`. At C1 the coefficients are constellation1[3]=0.75
    // (team) and constellation1[5]=1.5/stack (lumi); A4 is 5% premod.
    const linnea = (extra: Partial<Member> = {}): Member => ({
      key: 'Linnea',
      c: 1,
      conds: { c1TeamStacks: 1, c1LumiStacks: 2 },
      ...extra,
    })
    const scenarios: [string, Member[]][] = [
      ['solo', [linnea()]],
      [
        'Gorou flat DEF + DEF% team buffs',
        [
          linnea(),
          { key: 'Gorou', conds: { inField: 1, afterBurst: 1 } },
        ],
      ],
      [
        'artifact DEF% + flat DEF',
        [
          linnea({
            arts: [
              {
                set: 'HuskOfOpulentDreams',
                stats: [
                  { key: 'def_', value: 0.583 },
                  { key: 'def', value: 19 },
                ],
              },
            ],
          }),
        ],
      ],
      [
        'Husk 2pc DEF%',
        [
          linnea({
            arts: [
              { set: 'HuskOfOpulentDreams', stats: [] },
              { set: 'HuskOfOpulentDreams', stats: [] },
            ],
          }),
        ],
      ],
    ]
    let baseDef = 0
    for (const [label, team] of scenarios) {
      const calc = at(build(team))
      const finalDef = calc.compute(own.final.def).val as number
      const aggDef = calc.compute(own.premod.def.sheet('agg')).val as number
      if (!baseDef) baseDef = finalDef
      else expect(finalDef, label).toBeGreaterThan(baseDef)
      expect(
        hit(calc, 'c1TeamStacks_lunarcrystallize_dmgInc'),
        label
      ).toBeCloseTo(0.75 * finalDef, 6)
      expect(
        hit(calc, 'c1LumiStacks_lunarcrystallize_dmgInc'),
        label
      ).toBeCloseTo(2 * 1.5 * finalDef, 6)
      // Hammer reads the team flat through trans.dmgInc exactly once.
      expect(
        wrHit(calc, 'skill_hammerDmg', 'lunarcrystallize', 'geo', 1.6)
          .dmgInc,
        label
      ).toBeCloseTo(0.75 * finalDef, 6)
      // A4 did not move to total DEF with C1.
      expect(hit(calc, 'a4_eleMas'), label).toBeCloseTo(0.05 * aggDef, 6)
    }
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

describe('M3.7c listing-local overlays (`name` kept in reaction reads)', () => {
  test('Zibai C1: +220% Reaction Bonus inside the 6EM curve, stride2 only', () => {
    const team = (c1: boolean): Member[] => [
      {
        key: 'Zibai',
        conds: {
          a1Moonfall: 1,
          c2ShiftMode: 1,
          c6Point: 10,
          ...(c1 ? { c1FirstStride: 1 } : {}),
        },
      },
      { key: 'Illuga', conds: { burstSong: 1 } },
    ]
    const on = at(build(team(true)))
    const off = at(build(team(false)))
    expect(on.compute(own.final.eleMas).val).toBe(0)
    const w = wrHit(on, 'skill_stride2Dmg', 'lunarcrystallize', 'geo', 1.6)
    // WR strideAddl `lunarcrystallize_dmg_` 2.2 (constellation1[0]) is a
    // real Reaction Bonus: additive with the curve and the C2 Shift 0.3,
    // 1 + 0.3 + 2.2 = 3.5 at EM 0 — not a flat, not DMG Bonus, not an
    // independent multiplier over the flats.
    expect(w.transMulti).toBeCloseTo(3.5, 9)
    expect(
      wrHit(off, 'skill_stride2Dmg', 'lunarcrystallize', 'geo', 1.6).transMulti
    ).toBeCloseTo(1.3, 9)
    expect(hit(on, 'skill_stride2Dmg')).toBeCloseTo(w.value, 4)
    expect(hit(on, 'skill_stride2Dmg')).toBeCloseTo(28340.65694, 3)
    expect(hit(off, 'skill_stride2Dmg')).toBeCloseTo(15294.25399, 3)
    // The whole delta is the coefficient part only: the Moonfall and
    // Illuga flats in `w` do not take the 2.2.
    expect(
      hit(on, 'skill_stride2Dmg') - hit(off, 'skill_stride2Dmg')
    ).toBeCloseTo(
      w.base * 1.6 * 2.2 * (1 + w.baseDmg_) * (1 + w.specialDmg_) * 0.9,
      4
    )
    // No leak: the other Lunar-Crystallize listings keep 1.3 and their
    // exact C1-off values, and the indirect listing (`name:
    // lunarcrystallize`) stays the structural 0.
    for (const name of ['skill_shift4GleamDmg', 'burst_skill2Dmg']) {
      expect(
        wrHit(on, name, 'lunarcrystallize', 'geo', 1.6).transMulti
      ).toBeCloseTo(1.3, 9)
      expect(hit(on, name)).toBeCloseTo(hit(off, name), 6)
    }
    expect(hit(on, 'skill_shift4GleamDmg')).toBeCloseTo(2188.25599, 3)
    expect(hit(on, 'burst_skill2Dmg')).toBeCloseTo(10297.80923, 3)
    expect(indirect(on, 'lunarcrystallize')).toBe(0)
    // Ordinary stride1 reads no reaction bucket either.
    expect(hit(on, 'skill_stride1Dmg')).toBeCloseTo(
      hit(off, 'skill_stride1Dmg'),
      6
    )
  })

  test('Zibai shift4Gleam: moonsign 2 is the listing cond, not just the base', () => {
    const names = (calc: Calc) =>
      calc
        .listFormulas(own.listing.formulas)
        .map((x) => (x.tag as { name?: string }).name)
    // Solo Zibai is moonsign 1: WR `greaterEq(tally.moonsign, 2, …)` means
    // the hit does not exist, so it is neither listed nor pickable.
    const solo = at(build([{ key: 'Zibai', conds: { a1Moonfall: 1 } }]))
    expect(names(solo)).not.toContain('skill_shift4GleamDmg')
    expect(names(solo)).toContain('skill_stride2Dmg')
    const duo = at(build([{ key: 'Zibai' }, { key: 'Illuga' }]))
    expect(names(duo)).toContain('skill_shift4GleamDmg')
    expect(hit(duo, 'skill_shift4GleamDmg')).toBeGreaterThan(0)
  })

  test('Linnea C2 lumi: +150% CRIT DMG on crush crit/avg, nowhere else', () => {
    const team: Member[] = [
      {
        key: 'Linnea',
        conds: {
          c1TeamStacks: 1,
          c1LumiStacks: 10,
          a1Lumi: 1,
          c2Moondrift: 1,
        },
      },
      { key: 'Zibai' },
    ]
    const calc = (crit: 'nonCrit' | 'crit' | 'avg') => at(build(team, { crit }))
    const non = calc('nonCrit')
    const trans = (name: string) =>
      non.withTag({ trans: 'lunarcrystallize', ele: 'geo', name })
    // One tick, two writers: the C2 Hydro/Geo team critDMG_ 0.4 reaches
    // everyone (final 0.5 + 0.4 = 0.9), the listing-local lumi 1.5
    // (constellation2[2]) only crush. CRIT Rate is untouched.
    expect(non.compute(own.final.critDMG_).val).toBeCloseTo(0.9, 9)
    expect(non.compute(own.final.critRate_).val).toBeCloseTo(0.242, 9)
    expect(trans('skill_crushDmg').compute(own.trans.critDMG_).val).toBeCloseTo(
      2.4,
      9
    )
    expect(
      trans('skill_crushDmg').compute(own.trans.critRate_).val
    ).toBeCloseTo(0.242, 9)
    expect(
      trans('skill_hammerDmg').compute(own.trans.critDMG_).val
    ).toBeCloseTo(0.9, 9)
    // WR assembly is the non-crit hit; crit = x(1 + 2.4), avg =
    // x(1 + 0.242 x 2.4). CD is not clamped.
    const w = wrHit(non, 'skill_crushDmg', 'lunarcrystallize', 'geo', 1.6)
    expect(hit(non, 'skill_crushDmg')).toBeCloseTo(w.value, 3)
    expect(hit(non, 'skill_crushDmg')).toBeCloseTo(49938.89626, 3)
    expect(hit(calc('crit'), 'skill_crushDmg')).toBeCloseTo(w.value * 3.4, 3)
    expect(hit(calc('crit'), 'skill_crushDmg')).toBeCloseTo(169792.24727, 3)
    expect(hit(calc('avg'), 'skill_crushDmg')).toBeCloseTo(
      w.value * (1 + 0.242 * 2.4),
      3
    )
    expect(hit(calc('avg'), 'skill_crushDmg')).toBeCloseTo(78943.4072, 3)
    // Hammer (special) and pummeler (ordinary) crit at the team 0.9 only:
    // x1.9, never x3.4. The indirect listing stays 0 in crit mode too.
    for (const name of ['skill_hammerDmg', 'skill_pummelerDmg'])
      expect(hit(calc('crit'), name)).toBeCloseTo(hit(non, name) * 1.9, 3)
    expect(hit(calc('crit'), 'skill_hammerDmg')).toBeCloseTo(18723.31583, 3)
    expect(hit(calc('avg'), 'skill_hammerDmg')).toBeCloseTo(
      hit(non, 'skill_hammerDmg') * (1 + 0.242 * 0.9),
      3
    )
    expect(indirect(calc('crit'), 'lunarcrystallize')).toBe(0)
  })

  test('Nefer skill_nefer2Dmg: debug (unique-read) compute, C0 and C6', () => {
    for (const [c, q] of [
      [0, 'dmg'],
      [6, 'special'],
    ] as const) {
      const calc = at(build([{ key: 'Nefer', c }]))
      const read = listing(calc, 'skill_nefer2Dmg')
      expect((read.tag as Record<string, string>)['q']).toBe(q)
      const value = calc.compute(read).val as number
      expect(value).toBeGreaterThan(0)
      // Both halves share one name, so this is where a duplicate
      // `prep.ele` / iso entry would surface as an ill-formed unique
      // read. DebugCalculator turns a throw into NaN, so the value itself
      // is the assertion, not just the absence of a throw.
      let debug: number | undefined
      expect(() => {
        debug = calc.toDebug().compute(read).val as number
      }).not.toThrow()
      expect(debug).toBeCloseTo(value, 6)
    }
  })

  test('classic reactionOnly regression: Lauma Bloom, absolute', () => {
    // Keeping `name` must not move a classic hit: the Bloom listing
    // carries `name: bloom`, Lauma's listing-local writers carry their
    // own names, and her character CRIT (5% / 50%) and Lunar-Bloom
    // buckets stay out. Only her A1 Bloom CRIT (15% / 100%, moonsign 1)
    // is in the reaction bucket, and the curve is the classic 16.
    const calc = (crit: 'nonCrit' | 'crit' | 'avg') =>
      at(build([{ key: 'Lauma', conds: { a1AfterSkill: 1 } }], { crit }))
    const non = calc('nonCrit')
    const em = non.compute(own.final.eleMas).val as number
    expect(em).toBeCloseTo(315.2, 6)
    expect(non.compute(own.final.critRate_).val).toBeCloseTo(0.05, 9)
    const bloom = non.withTag({
      trans: 'bloom',
      ele: 'dendro',
      name: 'bloom',
    })
    expect(bloom.compute(own.reaction.transMulti).val).toBeCloseTo(
      1 + (16 * em) / (em + 2000),
      9
    )
    expect(bloom.compute(own.trans.critRate_).val).toBeCloseTo(0.15, 9)
    expect(bloom.compute(own.trans.critDMG_).val).toBeCloseTo(1, 9)
    expect(bloom.compute(own.trans.indirectFlat).val).toBe(0)
    // 2 x level-90 1446.8535 x (1 + 16x315.2/2315.2) x 0.9 RES.
    expect(indirect(non, 'bloom')).toBeCloseTo(
      2 * 1446.8535 * (1 + (16 * 315.2) / 2315.2) * 0.9,
      6
    )
    expect(indirect(non, 'bloom')).toBeCloseTo(8277.36188, 3)
    expect(indirect(calc('crit'), 'bloom')).toBeCloseTo(16554.72376, 3)
    expect(indirect(calc('avg'), 'bloom')).toBeCloseTo(9518.96616, 3)
  })
})
