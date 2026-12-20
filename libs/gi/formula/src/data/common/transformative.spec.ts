import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { detach } from '@genshin-optimizer/pando/engine'
import { genshinCalculatorWithEntries } from '../../index'
import {
  artifactsData,
  charData,
  dynIsActiveEntry,
  teamData,
  weaponData,
  withMember,
} from '../../util'
import type { Tag, TagMapNodeEntries } from '../util'
import {
  conditionalEntries,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  tagToStat,
  teamBuff,
} from '../util'

/**
 * Golden tests for reaction DMG (M1.6a). Expected values are computed from
 * the live formula checked 2026-12-20, not copied from the implementation:
 * `coeff × levelMulti × (1 + 16·EM/(EM+2000) + Reaction Bonus) × RES`,
 * Genshin Impact Wiki "Damage" / KQM TCL / gcsim (links in `reaction.ts`).
 * Lunar/Stellar have since gained their own formula in stages (6·EM curve
 * M3.6a, buckets / standard CRIT / direct pipeline M3.7a, see
 * special.spec.ts); contributor ranking and kit migration remain open.
 * Synthetic calcs here carry no base CRIT unless a test adds it, so the
 * avg-mode goldens below are crit-free by construction.
 */
const L90 = 1446.8535
const emBonus = (em: number) => (16 * em) / (em + 2000)
const resMulti = (res: number) =>
  res >= 0.75 ? 1 / (1 + 4 * res) : res >= 0 ? 1 - res : 1 - 0.5 * res
const trans = (coeff: number, em: number, bonus: number, res: number) =>
  coeff * L90 * (1 + emBonus(em) + bonus) * resMulti(res)

// name, element dealt, base coefficient
const reactions = [
  ['overloaded', 'pyro', 2.75],
  ['shattered', 'physical', 3],
  ['electrocharged', 'electro', 2],
  ['superconduct', 'cryo', 1.5],
  ['swirl_pyro', 'pyro', 0.6],
  ['swirl_hydro', 'hydro', 0.6],
  ['swirl_electro', 'electro', 0.6],
  ['swirl_cryo', 'cryo', 0.6],
  ['burning', 'pyro', 0.25],
  ['bloom', 'dendro', 2],
  ['burgeon', 'dendro', 3],
  ['hyperbloom', 'dendro', 3],
] as const
// Lunar/Stellar indirect listings with a coefficient (M3.6a): solo
// Lunar-Charged 3x0.6=1.8, Stellar Swirl 0.75 unranked initial.
const lsReactions = [
  ['lunarcharged', 'electro', 1.8],
  ['stellarswirl', 'anemo', 0.75],
] as const
const ls = (c: number, em: number, bonus: number, res: number) =>
  c * L90 * (1 + (6 * em) / (em + 2000) + bonus) * resMulti(res)

type Opts = {
  em?: number
  lvl?: number
  res?: number
  critMode?: 'crit' | 'nonCrit' | 'avg'
  amp?: string
  cata?: string
  member?: TagMapNodeEntries
  enemy?: TagMapNodeEntries
  extra?: TagMapNodeEntries
}
function calcFor({
  em = 0,
  lvl = 90,
  res = 0,
  critMode = 'avg',
  amp = '',
  cata = '',
  member = [],
  enemy = [],
  extra = [],
}: Opts = {}) {
  return genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...withMember(
      '0',
      own.char.lvl.add(lvl),
      ownBuff.char.ele.add('anemo'),
      ownBuff.premod.eleMas.add(em),
      ...member
    ),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(res),
    enemyDebuff.reaction.amp.add(amp),
    enemyDebuff.reaction.cata.add(cata),
    ownBuff.common.critMode.add(critMode),
    ...enemy,
    ...extra,
  ]).withTag({ src: '0' })
}
function hit(
  calc: ReturnType<typeof calcFor>,
  name: string,
  ele?: string
): number {
  const read = calc
    .listFormulas(own.listing.formulas)
    .find(
      (x) => x.tag.name === name && (ele === undefined || x.tag['ele'] === ele)
    )
  if (!read) throw new Error(`no listing ${name} ${ele ?? ''}`)
  return calc.compute(read).val as number
}

describe('transformative coefficients and EM curve', () => {
  test.each(reactions)('%s (%s) = %s × level multiplier', (name, ele, c) => {
    expect(hit(calcFor(), name, ele)).toBeCloseTo(c * L90, 6)
    expect(hit(calcFor({ em: 1000 }), name, ele)).toBeCloseTo(
      trans(c, 1000, 0, 0),
      6
    )
  })

  test('DEF and enemy level never apply', () => {
    const base = hit(calcFor({ em: 1000, res: 0.1 }), 'overloaded')
    const shredded = calcFor({
      em: 1000,
      res: 0.1,
      enemy: [
        enemyDebuff.common.defRed_.add(percent(0.6)),
        enemyDebuff.common.defIgn.add(percent(0.5)),
      ],
    })
    expect(hit(shredded, 'overloaded')).toBeCloseTo(base, 9)
  })
})

describe('transformative RES', () => {
  // Negative, zero, ordinary, just under 75%, at 75%, far above.
  const ress = [-0.4, 0, 0.1, 0.74, 0.75, 1.5]
  test.each(reactions)('%s follows all three RES branches', (name, ele, c) => {
    for (const res of ress)
      expect(hit(calcFor({ em: 1000, res }), name, ele)).toBeCloseTo(
        trans(c, 1000, 0, res),
        6
      )
  })
  test.each(lsReactions)('%s RES branches on the 6xEM curve', (name, ele, c) => {
    for (const res of ress)
      expect(hit(calcFor({ em: 1000, res, critMode: 'nonCrit' }), name, ele)).toBeCloseTo(
        ls(c, 1000, 0, res),
        6
      )
  })

  test('shred applies to the element dealt, across the zero threshold', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      enemy: [enemyDebuff.common.preRes.pyro.add(percent(-0.4))],
    })
    // Pyro RES 10% - 40% = -30% -> x1.15; Dendro/Electro hits keep x0.9.
    expect(hit(calc, 'overloaded')).toBeCloseTo(trans(2.75, 1000, 0, -0.3), 6)
    expect(hit(calc, 'swirl_pyro')).toBeCloseTo(trans(0.6, 1000, 0, -0.3), 6)
    expect(hit(calc, 'hyperbloom')).toBeCloseTo(trans(3, 1000, 0, 0.1), 6)
    expect(hit(calc, 'electrocharged')).toBeCloseTo(trans(2, 1000, 0, 0.1), 6)
  })
})

describe('Reaction Bonus bucket', () => {
  test('additive with the EM bonus, per reaction, no ordinary DMG% leak', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      member: [
        ownBuff.premod.dmg_.overloaded.add(percent(0.4)),
        ownBuff.premod.dmg_.hyperbloom.add(percent(0.8)),
        // None of these may enter any reaction bucket:
        ownBuff.premod.dmg_.add(percent(0.15)), // untagged all-DMG%
        ownBuff.premod.dmg_.pyro.add(percent(0.466)), // goblet
        ownBuff.premod.dmg_.dendro.add(percent(0.466)),
        ownBuff.premod.dmg_.skill.add(percent(0.2)),
      ],
    })
    expect(hit(calc, 'overloaded')).toBeCloseTo(trans(2.75, 1000, 0.4, 0.1), 6)
    expect(hit(calc, 'hyperbloom')).toBeCloseTo(trans(3, 1000, 0.8, 0.1), 6)
    // Neighbours sharing an element or a trigger stay at bonus 0.
    expect(hit(calc, 'burning')).toBeCloseTo(trans(0.25, 1000, 0, 0.1), 6)
    expect(hit(calc, 'bloom')).toBeCloseTo(trans(2, 1000, 0, 0.1), 6)
    expect(hit(calc, 'burgeon')).toBeCloseTo(trans(3, 1000, 0, 0.1), 6)
    expect(hit(calc, 'electrocharged')).toBeCloseTo(trans(2, 1000, 0, 0.1), 6)
  })

  test('real 4pc Viridescent Venerer raises Swirl DMG itself, shred separate', () => {
    const vv = (n: number) =>
      artifactsData(
        Array.from({ length: n }, () => ({
          set: 'ViridescentVenerer' as const,
          stats: [],
        }))
      )
    const none = calcFor({ em: 1000, res: 0.1 })
    const four = calcFor({ em: 1000, res: 0.1, member: vv(4) })
    const fourShred = calcFor({
      em: 1000,
      res: 0.1,
      member: vv(4),
      extra: [
        conditionalEntries('ViridescentVenerer', '0', null)('swirlpyro', 1),
      ],
    })
    expect(hit(none, 'swirl_pyro')).toBeCloseTo(trans(0.6, 1000, 0, 0.1), 6)
    // 4pc +60% Swirl DMG with the shred conditional OFF: the DMG itself moves.
    expect(hit(four, 'swirl_pyro')).toBeCloseTo(trans(0.6, 1000, 0.6, 0.1), 6)
    expect(hit(four, 'swirl_pyro')).toBeGreaterThan(hit(none, 'swirl_pyro'))
    // 2pc Anemo DMG% must not leak into the Pyro Swirl, and the +20%
    // Stellar Swirl writer must not enter the classic Swirl bucket.
    expect(hit(four, 'stellarswirl', 'anemo')).toBeCloseTo(
      ls(0.75, 1000, 0.2, 0.1),
      6
    )
    // Shred on top: Pyro RES -30%.
    expect(hit(fourShred, 'swirl_pyro')).toBeCloseTo(
      trans(0.6, 1000, 0.6, -0.3),
      6
    )
  })

  test('real 4pc Crimson Witch / Flower of Paradise Lost writers', () => {
    const set = (key: 'CrimsonWitchOfFlames' | 'FlowerOfParadiseLost') =>
      artifactsData(Array.from({ length: 4 }, () => ({ set: key, stats: [] })))
    const cw = calcFor({
      em: 500,
      res: 0.1,
      member: set('CrimsonWitchOfFlames'),
    })
    for (const [name, c] of [
      ['overloaded', 2.75],
      ['burning', 0.25],
      ['burgeon', 3],
    ] as const)
      expect(hit(cw, name)).toBeCloseTo(trans(c, 500, 0.4, 0.1), 6)
    expect(hit(cw, 'hyperbloom')).toBeCloseTo(trans(3, 500, 0, 0.1), 6)

    const fopl = calcFor({
      em: 500,
      res: 0.1,
      member: set('FlowerOfParadiseLost'),
    })
    // 2pc is +80 EM, so read the EM the graph actually has.
    const em = fopl.compute(own.final.eleMas).val as number
    expect(em).toBe(580)
    for (const [name, c] of [
      ['bloom', 2],
      ['hyperbloom', 3],
      ['burgeon', 3],
    ] as const)
      expect(hit(fopl, name)).toBeCloseTo(trans(c, em, 0.4, 0.1), 6)
  })
})

describe('transformative CRIT', () => {
  const critWriters = [
    ownBuff.premod.critRate_.bloom.add(percent(0.2)),
    ownBuff.premod.critDMG_.bloom.add(percent(1)),
    ownBuff.premod.critRate_.swirl.add(percent(0.3)),
    ownBuff.premod.critDMG_.swirl.add(percent(1.5)),
    // The character's own CRIT stats must never reach a reaction.
    ownBuff.premod.critRate_.add(0.65),
    ownBuff.premod.critDMG_.add(1.8),
    ownBuff.premod.critRate_.dendro.add(percent(0.15)),
    ownBuff.premod.critDMG_.skill.add(percent(0.4)),
  ]
  test.each([
    ['nonCrit', 1, 1],
    ['crit', 2, 2.5],
    ['avg', 1.2, 1.45],
  ] as const)('%s uses reaction CRIT only', (critMode, bloomX, swirlX) => {
    const calc = calcFor({ em: 1000, res: 0.1, critMode, member: critWriters })
    expect(hit(calc, 'bloom')).toBeCloseTo(trans(2, 1000, 0, 0.1) * bloomX, 6)
    expect(hit(calc, 'swirl_pyro')).toBeCloseTo(
      trans(0.6, 1000, 0, 0.1) * swirlX,
      6
    )
    // No writer -> no CRIT, even in crit mode; non-crittable stay flat.
    expect(hit(calc, 'hyperbloom')).toBeCloseTo(trans(3, 1000, 0, 0.1), 6)
    expect(hit(calc, 'overloaded')).toBeCloseTo(trans(2.75, 1000, 0, 0.1), 6)
  })

  test('real Nahida C2: Bloom/Burning crit at 20% / 100%, own CRIT ignored', () => {
    const nahida: ICharacter = {
      key: 'Nahida',
      level: 90,
      talent: { auto: 8, skill: 8, burst: 8 },
      ascension: 6,
      constellation: 2,
    }
    const weapon: IWeapon = {
      key: 'SacrificialFragments',
      level: 90,
      ascension: 6,
      refinement: 1,
      location: '',
      lock: false,
    }
    const calc = (critMode: 'crit' | 'nonCrit' | 'avg', c2: boolean) =>
      genshinCalculatorWithEntries([
        ...teamData(['0']),
        ...withMember(
          '0',
          ...charData(nahida),
          ...weaponData(weapon),
          ...artifactsData([]),
          // Loud own CRIT stats: any leak changes the numbers below.
          ownBuff.premod.critRate_.add(0.5),
          ownBuff.premod.critDMG_.add(1)
        ),
        enemyDebuff.common.lvl.add(90),
        enemyDebuff.common.preRes.add(0.1),
        enemyDebuff.reaction.amp.add(''),
        enemyDebuff.reaction.cata.add(''),
        ownBuff.common.critMode.add(critMode),
        ...(c2 ? [conditionalEntries('Nahida', '0', null)('c2Bloom', 1)] : []),
      ]).withTag({ src: '0' })

    const em = calc('avg', true).compute(own.final.eleMas).val as number
    const bloom = trans(2, em, 0, 0.1)
    expect(hit(calc('avg', false), 'bloom')).toBeCloseTo(bloom, 6)
    expect(hit(calc('crit', false), 'bloom')).toBeCloseTo(bloom, 6)
    expect(hit(calc('nonCrit', true), 'bloom')).toBeCloseTo(bloom, 6)
    expect(hit(calc('avg', true), 'bloom')).toBeCloseTo(bloom * 1.2, 6)
    expect(hit(calc('crit', true), 'bloom')).toBeCloseTo(bloom * 2, 6)
    expect(hit(calc('avg', true), 'burning')).toBeCloseTo(
      trans(0.25, em, 0, 0.1) * 1.2,
      6
    )
  })
})

describe('chain reactions and the other reaction buckets', () => {
  test('Pyro Swirl into Vaporize: each bonus in its own bucket, once', () => {
    const calc = calcFor({
      res: 0.1,
      amp: 'vaporize',
      member: [
        ownBuff.premod.dmg_.swirl.add(percent(0.6)),
        ownBuff.premod.dmg_.vaporize.add(percent(0.15)),
        ownBuff.premod.dmg_.add(percent(0.15)),
      ],
    })
    // EM 0: Swirl 0.6·L·1.6, then x0.9 RES, then 1.5·(1+0.15) Vaporize.
    expect(hit(calc, 'swirl_pyro')).toBeCloseTo(
      0.6 * L90 * 1.6 * 0.9 * 1.5 * 1.15,
      6
    )
  })

  test('Electro Swirl into Aggravate: flat Catalyze term, own bonus', () => {
    const calc = calcFor({
      res: 0.1,
      cata: 'aggravate',
      member: [
        ownBuff.premod.dmg_.swirl.add(percent(0.6)),
        ownBuff.premod.dmg_.aggravate.add(percent(0.2)),
      ],
    })
    expect(hit(calc, 'swirl_electro')).toBeCloseTo(
      (0.6 * L90 * 1.6 + 1.15 * L90 * 1.2) * 0.9,
      6
    )
  })

  test('amplifying multiplier takes Vaporize/Melt bonus only', () => {
    const calc = calcFor({
      em: 300,
      member: [
        ownBuff.premod.dmg_.vaporize.add(percent(0.15)),
        ownBuff.premod.dmg_.overloaded.add(percent(0.4)),
        ownBuff.premod.dmg_.add(percent(0.15)),
        ownBuff.premod.dmg_.hydro.add(percent(0.466)),
      ],
    })
    const ampEm = ((25 / 9) * 300) / 1700
    expect(
      calc
        .withTag({ amp: 'vaporize', ele: 'hydro' })
        .compute(own.reaction.ampMulti).val
    ).toBeCloseTo(2 * (1 + ampEm + 0.15), 9)
    expect(
      calc.withTag({ amp: 'melt', ele: 'pyro' }).compute(own.reaction.ampMulti)
        .val
    ).toBeCloseTo(2 * (1 + ampEm), 9)
  })

  test('Catalyze flat term takes Spread/Aggravate bonus only', () => {
    const calc = calcFor({
      em: 300,
      member: [
        ownBuff.premod.dmg_.spread.add(percent(0.25)),
        ownBuff.premod.dmg_.bloom.add(percent(0.4)),
        ownBuff.premod.dmg_.add(percent(0.15)),
      ],
    })
    const cataEm = (5 * 300) / 1500
    expect(
      calc
        .withTag({ cata: 'spread', ele: 'dendro' })
        .compute(own.reaction.cataAddi).val
    ).toBeCloseTo(1.25 * L90 * (1 + cataEm + 0.25), 6)
    expect(
      calc
        .withTag({ cata: 'aggravate', ele: 'electro' })
        .compute(own.reaction.cataAddi).val
    ).toBeCloseTo(1.15 * L90 * (1 + cataEm), 6)
  })
})

describe('team writers and the optimizer graph', () => {
  test('a teammate Reaction Bonus / CRIT writer reaches the trigger', () => {
    const calc = genshinCalculatorWithEntries([
      ...teamData(['0', '1']),
      ...withMember(
        '0',
        own.char.lvl.add(90),
        ownBuff.char.ele.add('anemo'),
        ownBuff.premod.eleMas.add(1000)
      ),
      ...withMember(
        '1',
        own.char.lvl.add(90),
        teamBuff.premod.dmg_.bloom.add(percent(0.5)),
        teamBuff.premod.critRate_.bloom.add(percent(0.2)),
        teamBuff.premod.critDMG_.bloom.add(percent(1))
      ),
      enemyDebuff.common.lvl.add(90),
      enemyDebuff.common.preRes.add(0.1),
      enemyDebuff.reaction.amp.add(''),
      enemyDebuff.reaction.cata.add(''),
      ownBuff.common.critMode.add('avg'),
    ]).withTag({ src: '0' })
    expect(hit(calc, 'bloom')).toBeCloseTo(trans(2, 1000, 0.5, 0.1) * 1.2, 6)
  })

  test('detached Swirl target keeps EM and set count, drops the goblet', () => {
    // Same detach rule as `libs/gi/pando-solver`: dynamic artifact stats and
    // set counts become solver variables, everything else is folded in.
    const calc = calcFor({
      res: 0.1,
      member: artifactsData([
        {
          set: 'ViridescentVenerer',
          stats: [
            { key: 'eleMas', value: 187 },
            { key: 'pyro_dmg_', value: 0.466 },
            { key: 'critRate_', value: 0.3 },
          ],
        },
        ...Array.from({ length: 3 }, () => ({
          set: 'ViridescentVenerer' as const,
          stats: [],
        })),
      ]),
    })
    const read = calc
      .listFormulas(own.listing.formulas)
      .find((x) => x.tag.name === 'swirl_pyro')!
    const detached = detach([read], calc, (tag: Tag) => {
      if (tag['src'] !== '0' || tag['et'] !== 'own') return undefined
      if (tag['sheet'] === 'dyn' && tag['qt'] === 'premod')
        return { q: tagToStat(tag) }
      if (tag['q'] === 'count') return { q: tag['sheet']! }
      return undefined
    })
    const graph = JSON.stringify(detached)
    expect(graph).toContain('eleMas')
    expect(graph).toContain('ViridescentVenerer')
    expect(graph).not.toContain('pyro_dmg_')
  })
})

/**
 * M2.5a — Reaction Additive Base DMG Bonus (`trans.dmgInc`, WR
 * `<reaction>_dmgInc`). Live structure checked 2026-12-20 (Wiki "Damage",
 * link in `prep.ts`): `(coeff x level x (1 + EM + Reaction Bonus) + flat)
 * x RES x reaction CRIT`. The flat is therefore NOT scaled by the
 * coefficient, the EM curve or the Reaction Bonus, and never takes DMG
 * Bonus or DEF. Expected values below are computed from that formula.
 */
describe('reaction flat DMG (trans.dmgInc)', () => {
  const base = (coeff: number, em: number, bonus = 0) =>
    coeff * L90 * (1 + emBonus(em) + bonus)

  test('crittable: flat after EM/bonus, before RES and reaction CRIT, once', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      member: [
        ownBuff.trans.dmgInc.bloom.add(5000),
        ownBuff.premod.dmg_.bloom.add(percent(0.4)),
        ownBuff.premod.critRate_.bloom.add(percent(0.2)),
        ownBuff.premod.critDMG_.bloom.add(percent(1)),
        // Talent Additive Base DMG must not enter a reaction either.
        ownBuff.formula.base.normal.add(9999),
        ownBuff.formula.base.add(7777),
      ],
    })
    expect(hit(calc, 'bloom')).toBeCloseTo(
      (base(2, 1000, 0.4) + 5000) * 0.9 * 1.2,
      6
    )
    // Neighbours sharing element/trigger, and the other Bloom family hits.
    for (const [name, c] of [
      ['hyperbloom', 3],
      ['burgeon', 3],
      ['burning', 0.25],
      ['overloaded', 2.75],
    ] as const)
      expect(hit(calc, name)).toBeCloseTo(trans(c, 1000, 0, 0.1), 6)
  })

  test('non-crittable and two writers: summed, each exactly once', () => {
    const calc = calcFor({
      em: 500,
      res: -0.3,
      critMode: 'crit',
      member: [
        ownBuff.trans.dmgInc.overloaded.add(3000),
        ownBuff.trans.dmgInc.overloaded.add(2000),
        ownBuff.premod.critDMG_.overloaded.add(percent(1)),
      ],
    })
    // RES -30% -> x1.15; Overloaded still cannot CRIT.
    expect(hit(calc, 'overloaded')).toBeCloseTo(
      (base(2.75, 500) + 5000) * 1.15,
      6
    )
  })

  test('Swirl chain: flat takes the Amplifying Multiplier, Catalyze adds beside it', () => {
    const vap = calcFor({
      res: 0.1,
      amp: 'vaporize',
      member: [
        ownBuff.trans.dmgInc.swirl.add(4000),
        ownBuff.premod.dmg_.swirl.add(percent(0.6)),
      ],
    })
    expect(hit(vap, 'swirl_pyro')).toBeCloseTo(
      (0.6 * L90 * 1.6 + 4000) * 0.9 * 1.5,
      6
    )
    const agg = calcFor({
      res: 0.1,
      cata: 'aggravate',
      member: [ownBuff.trans.dmgInc.swirl.add(4000)],
    })
    expect(hit(agg, 'swirl_electro')).toBeCloseTo(
      (0.6 * L90 + 4000 + 1.15 * L90) * 0.9,
      6
    )
    // A Swirl flat is not element-scoped, but stays out of Stellar Swirl.
    expect(hit(agg, 'swirl_cryo')).toBeCloseTo((0.6 * L90 + 4000) * 0.9, 6)
    expect(hit(agg, 'stellarswirl', 'anemo')).toBeCloseTo(0.75 * L90 * 0.9, 6)
  })

  // Real kits. The flat amount is read from the kit's own display param, so
  // these pin the wiring (once, xRES, right hits) without copying skill
  // params; the synthetic tests above pin the formula itself.
  const weapon: IWeapon = {
    key: 'SacrificialFragments',
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  }
  const char = (key: ICharacter['key'], constellation: number): ICharacter => ({
    key,
    level: 90,
    talent: { auto: 8, skill: 8, burst: 10 },
    ascension: 6,
    constellation,
  })
  const solo = (c: ICharacter, conds: [string, string][] = []) =>
    genshinCalculatorWithEntries([
      ...teamData(['0']),
      ...withMember(
        '0',
        ...charData(c),
        ...weaponData(weapon),
        ...artifactsData([])
      ),
      enemyDebuff.common.lvl.add(90),
      enemyDebuff.common.preRes.add(0.1),
      enemyDebuff.reaction.amp.add(''),
      enemyDebuff.reaction.cata.add(''),
      ownBuff.common.critMode.add('avg'),
      ...conds.map(([sheet, k]) =>
        conditionalEntries(sheet as never, '0', null)(k, 1)
      ),
    ]).withTag({ src: '0' })

  test('real Lauma Pale Hymn: Bloom/Hyperbloom/Burgeon +flat xRES, nothing else moves', () => {
    const off = solo(char('Lauma', 0))
    const on = solo(char('Lauma', 0), [['Lauma', 'burstPaleHymn']])
    const flat = hit(on, 'burstPaleHymn_bloom_dmgInc')
    expect(flat).toBeGreaterThan(0)
    // Burst Lv.10 is 500% of her EM (live kit text, checked 2026-12-20;
    // the stored skill param is 499.97%, hence the loose precision).
    const em = on.compute(own.final.eleMas).val as number
    expect(flat).toBeCloseTo(5 * em, 0)
    // Hyperbloom is not listed for a Dendro character (Electro triggers
    // it); the teammate test below covers that hit.
    for (const name of ['bloom', 'burgeon'])
      expect(hit(on, name) - hit(off, name)).toBeCloseTo(flat * 0.9, 6)
    for (const name of ['burning', 'overloaded', 'lunarbloom', 'normal_0'])
      expect(hit(on, name)).toBeCloseTo(hit(off, name), 9)
  })

  test('real Lauma C2 adds its flat on top, still once per hit', () => {
    const off = solo(char('Lauma', 2))
    const on = solo(char('Lauma', 2), [['Lauma', 'burstPaleHymn']])
    const flat =
      hit(on, 'burstPaleHymn_bloom_dmgInc') + hit(on, 'c2PaleHymn_bloom_dmgInc')
    expect(hit(on, 'c2PaleHymn_bloom_dmgInc')).toBeGreaterThan(0)
    for (const name of ['bloom', 'burgeon'])
      expect(hit(on, name) - hit(off, name)).toBeCloseTo(flat * 0.9, 6)
  })

  test("real Lauma flat reaches a teammate's trigger, scaled by her EM", () => {
    const team = (on: boolean) =>
      genshinCalculatorWithEntries([
        ...teamData(['0', '1']),
        ...withMember(
          '0',
          own.char.lvl.add(90),
          ownBuff.char.ele.add('electro'),
          ownBuff.premod.eleMas.add(1000)
        ),
        ...withMember(
          '1',
          ...charData(char('Lauma', 0)),
          ...weaponData(weapon),
          ...artifactsData([])
        ),
        enemyDebuff.common.lvl.add(90),
        enemyDebuff.common.preRes.add(0.1),
        enemyDebuff.reaction.amp.add(''),
        enemyDebuff.reaction.cata.add(''),
        ownBuff.common.critMode.add('avg'),
        ...(on
          ? [conditionalEntries('Lauma', '1', null)('burstPaleHymn', 1)]
          : []),
      ])
    const on = team(true)
    const flat = hit(on.withTag({ src: '1' }), 'burstPaleHymn_bloom_dmgInc')
    expect(flat).toBeGreaterThan(0)
    // Trigger EM is 1000, Lauma's is not: the delta is her flat, xRES.
    expect(
      hit(on.withTag({ src: '0' }), 'hyperbloom') -
        hit(team(false).withTag({ src: '0' }), 'hyperbloom')
    ).toBeCloseTo(flat * 0.9, 6)
    expect(hit(on.withTag({ src: '0' }), 'hyperbloom')).toBeCloseTo(
      (base(3, 1000) + flat) * 0.9,
      6
    )
  })

  test('real Mizuki C1: Swirl and Stellar Swirl +own flat xRES, talents untouched (M3.6b)', () => {
    const off = solo(char('YumemizukiMizuki', 1))
    const on = solo(char('YumemizukiMizuki', 1), [
      ['YumemizukiMizuki', 'c1Awaiting'],
    ])
    const flat = hit(on, 'c1Awaiting_swirl_dmgInc')
    const em = on.compute(own.final.eleMas).val as number
    // C1 is 1,100% of her EM (live kit text, checked 2026-12-20).
    expect(flat).toBeCloseTo(11 * em, 6)
    for (const ele of ['pyro', 'hydro', 'electro', 'cryo'])
      expect(hit(on, `swirl_${ele}`) - hit(off, `swirl_${ele}`)).toBeCloseTo(
        flat * 0.9,
        6
      )
    const ssFlat = hit(on, 'c1Awaiting_stellarswirl_dmgInc')
    expect(ssFlat).toBeGreaterThan(0)
    // M3.7a standard CRIT: this calc is avg mode, so the Stellar Swirl
    // delta also takes 1 + clamped CR x CD, read from the graph (base
    // 5% / 50% here, no variant or Anemo CRIT writer on). Classic Swirl
    // above stayed reaction-only, hence no such factor there.
    const cr = on.compute(own.final.critRate_).val as number
    const cd = on.compute(own.final.critDMG_).val as number
    expect(
      hit(on, 'stellarswirl', 'anemo') - hit(off, 'stellarswirl', 'anemo')
    ).toBeCloseTo(ssFlat * 0.9 * (1 + Math.min(1, Math.max(0, cr)) * cd), 6)
    expect(hit(on, 'normal_0')).toBeCloseTo(hit(off, 'normal_0'), 9)
    // C0 with the tick on gains nothing.
    const c0 = solo(char('YumemizukiMizuki', 0), [
      ['YumemizukiMizuki', 'c1Awaiting'],
    ])
    expect(hit(c0, 'swirl_pyro')).toBeCloseTo(
      hit(solo(char('YumemizukiMizuki', 0)), 'swirl_pyro'),
      9
    )
  })
  test('real Vodyanitsa A4: Stellar Swirl flat to active teammate, classic untouched (M3.6b)', () => {
    const team = (on: boolean) =>
      genshinCalculatorWithEntries([
        ...teamData(['0', '1']),
        ...withMember('0', own.char.lvl.add(90), ownBuff.char.ele.add('anemo'), ownBuff.premod.eleMas.add(500)),
        ...withMember('1', ...charData(char('Vodyanitsa', 0)), ...weaponData(weapon), ...artifactsData([]), ownBuff.premod.hp.add(30000)),
        enemyDebuff.common.lvl.add(90), enemyDebuff.common.preRes.add(0.1),
        enemyDebuff.reaction.amp.add(''), enemyDebuff.reaction.cata.add(''),
        ownBuff.common.critMode.add('nonCrit'), dynIsActiveEntry('0'),
        ...(on ? [conditionalEntries('Vodyanitsa', '1', null)('a4LeadVocal', 1)] : []),
      ])
    const on = team(true), off = team(false)
    const flat = hit(on.withTag({ src: '1' }), 'a4LeadVocal_stellarswirl_dmgInc')
    expect(flat).toBeGreaterThan(0)
    expect(hit(on.withTag({src:'0'}),'stellarswirl','anemo') - hit(off.withTag({src:'0'}),'stellarswirl','anemo')).toBeCloseTo(flat * 0.9, 6)
    expect(hit(on.withTag({src:'0'}),'swirl_cryo')).toBeCloseTo(hit(off.withTag({src:'0'}),'swirl_cryo'), 9)
    // multi:0 reactions never gain a fake flat.
    for (const n of ['lunarbloom','lunarcrystallize','stellarconduct'])
      expect(hit(on.withTag({src:'0'}), n)).toBeCloseTo(0, 9)
  })
  test('real Qiqi C6 Stellar Swirl half: C5 nothing, C6 flat to active teammate (M3.6c)', () => {
    const team = (c: number) =>
      genshinCalculatorWithEntries([
        ...teamData(['0', '1']),
        ...withMember('0', own.char.lvl.add(90), ownBuff.char.ele.add('anemo'), ownBuff.premod.eleMas.add(500)),
        ...withMember('1', ...charData(char('Qiqi', c)), ...weaponData(weapon), ...artifactsData([])),
        enemyDebuff.common.lvl.add(90), enemyDebuff.common.preRes.add(0.1),
        enemyDebuff.reaction.amp.add(''), enemyDebuff.reaction.cata.add(''),
        ownBuff.common.critMode.add('nonCrit'), dynIsActiveEntry('0'),
        conditionalEntries('Qiqi', '1', null)('lockRevelation', 1),
        conditionalEntries('Qiqi', '1', null)('QiqiC6', 1),
      ])
    const c6 = team(6), c5 = team(5)
    const flat = hit(c6.withTag({ src: '1' }), 'c6_stellarconduct_dmgInc')
    expect(flat).toBeGreaterThan(0)
    expect(hit(c6.withTag({src:'0'}),'stellarswirl','anemo') - hit(c5.withTag({src:'0'}),'stellarswirl','anemo')).toBeCloseTo(flat * 0.9, 6)
    // Stellar-Conduct stays 0 (no indirect), classic Swirl untouched.
    expect(hit(c6.withTag({src:'0'}),'stellarconduct')).toBeCloseTo(0, 9)
    expect(hit(c6.withTag({src:'0'}),'swirl_cryo')).toBeCloseTo(hit(c5.withTag({src:'0'}),'swirl_cryo'), 9)
  })
})

/**
 * M2.5b — Lunar-Charged solo convention: 1.8 = 3 x 0.6, locked by James
 * 2026-12-20 (live ranking and what stays unmodeled are in `reaction.ts`
 * and KNOWN-DIVERGENCES.md). These are convention and plumbing goldens,
 * Rewritten in M3.6a (6xEM curve) and M3.7a (standard CRIT); the kits'
 * folded base/special amounts remain a known gap until they migrate.
 */
describe('Lunar-Charged solo 1.8 (M2.5b)', () => {
  test('coefficient is 3 x 0.6, never the unranked 3', () => {
    expect(hit(calcFor(), 'lunarcharged')).toBeCloseTo(3 * 0.6 * L90, 6)
    expect(hit(calcFor(), 'lunarcharged')).not.toBeCloseTo(3 * L90, 3)
    // Electro-Charged next door keeps its own classic 2.
    expect(hit(calcFor(), 'electrocharged')).toBeCloseTo(2 * L90, 6)
  })

  test('level multiplier and EM plumbing', () => {
    // Level multipliers: Lv.80 1077.4437, Lv.70 765.64026.
    expect(hit(calcFor({ lvl: 80 }), 'lunarcharged')).toBeCloseTo(
      1.8 * 1077.4437,
      6
    )
    expect(hit(calcFor({ lvl: 70 }), 'lunarcharged')).toBeCloseTo(
      1.8 * 765.64026,
      6
    )
    for (const em of [0, 200, 1000, 2000])
      expect(hit(calcFor({ em, res: 0.1 }), 'lunarcharged')).toBeCloseTo(
        ls(1.8, em, 0, 0.1),
        6
      )
  })

  test('Electro RES, all three branches, shred across zero', () => {
    for (const res of [-0.4, -0.3, 0, 0.1, 0.74, 0.75, 1.5])
      expect(hit(calcFor({ em: 1000, res }), 'lunarcharged')).toBeCloseTo(
        ls(1.8, 1000, 0, res),
        6
      )
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      enemy: [
        enemyDebuff.common.preRes.electro.add(percent(-0.4)),
        enemyDebuff.common.preRes.dendro.add(percent(-0.4)),
        enemyDebuff.common.defRed_.add(percent(0.6)),
        enemyDebuff.common.defIgn.add(percent(0.5)),
      ],
    })
    // Electro RES -30% -> x1.15; DEF shred/ignore change nothing.
    expect(hit(calc, 'lunarcharged')).toBeCloseTo(ls(1.8, 1000, 0, -0.3), 6)
  })

  test('Reaction Bonus is dmg_.lunarcharged only; no leak either way', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      member: [
        ownBuff.premod.dmg_.lunarcharged.add(percent(0.2)),
        ownBuff.premod.dmg_.electro.add(percent(0.466)),
        ownBuff.premod.dmg_.add(percent(0.15)),
        ownBuff.premod.dmg_.electrocharged.add(percent(0.4)),
        ownBuff.premod.dmg_.skill.add(percent(0.2)),
      ],
    })
    expect(hit(calc, 'lunarcharged')).toBeCloseTo(ls(1.8, 1000, 0.2, 0.1), 6)
    expect(hit(calc, 'electrocharged')).toBeCloseTo(trans(2, 1000, 0.4, 0.1), 6)
    expect(hit(calc, 'overloaded')).toBeCloseTo(trans(2.75, 1000, 0, 0.1), 6)
    expect(hit(calc, 'hyperbloom')).toBeCloseTo(trans(3, 1000, 0, 0.1), 6)
  })

  test('real 4pc Thundering Fury: +20% Lunar-Charged, +40% classic neighbours', () => {
    const calc = calcFor({
      em: 500,
      res: 0.1,
      member: artifactsData(
        Array.from({ length: 4 }, () => ({
          set: 'ThunderingFury' as const,
          stats: [],
        }))
      ),
    })
    expect(hit(calc, 'lunarcharged')).toBeCloseTo(ls(1.8, 500, 0.2, 0.1), 6)
    expect(hit(calc, 'electrocharged')).toBeCloseTo(trans(2, 500, 0.4, 0.1), 6)
    // 2pc Electro DMG% is in the graph and must not have leaked in above.
    expect(hit(calc, 'burning')).toBeCloseTo(trans(0.25, 500, 0, 0.1), 6)
  })

  test('CRIT: standard CRIT since M3.7a (own + element + variant, clamped)', () => {
    const ownCrit = [
      ownBuff.premod.critRate_.add(0.8),
      ownBuff.premod.critDMG_.add(2),
      ownBuff.premod.critRate_.electro.add(percent(0.15)),
    ]
    // WR special.ts: CR = total 80% + resist (Electro) 15% = 95%, CD 200%.
    for (const [critMode, x] of [['nonCrit',1],['crit',3],['avg',1 + 0.95 * 2]] as const)
      expect(
        hit(
          calcFor({ em: 1000, res: 0.1, critMode, member: ownCrit }),
          'lunarcharged'
        )
      ).toBeCloseTo(ls(1.8, 1000, 0, 0.1) * x, 6)
    // Variant writers add on top, once: CR 95%+50% clamps to 100% in avg,
    // CD 200%+100% is not clamped. Classic next door still never CRITs.
    const rxnCrit = [
      ...ownCrit,
      ownBuff.premod.critRate_.lunarcharged.add(percent(0.5)),
      ownBuff.premod.critDMG_.lunarcharged.add(percent(1)),
    ]
    expect(
      hit(
        calcFor({ em: 1000, res: 0.1, critMode: 'avg', member: rxnCrit }),
        'lunarcharged'
      )
    ).toBeCloseTo(ls(1.8, 1000, 0, 0.1) * (1 + 1 * 3), 6)
    expect(
      hit(
        calcFor({ em: 1000, res: 0.1, critMode: 'crit', member: rxnCrit }),
        'lunarcharged'
      )
    ).toBeCloseTo(ls(1.8, 1000, 0, 0.1) * 4, 6)
    expect(
      hit(
        calcFor({ em: 1000, res: 0.1, critMode: 'avg', member: rxnCrit }),
        'electrocharged'
      )
    ).toBeCloseTo(trans(2, 1000, 0, 0.1), 6)
  })

  test('other Lunar/Stellar coefficients unchanged, SS on 6x curve', () => {
    const calc = calcFor({ em: 1000, res: 0.1 })
    expect(hit(calc, 'stellarswirl', 'anemo')).toBeCloseTo(
      ls(0.75, 1000, 0, 0.1),
      6
    )
    for (const name of ['lunarbloom', 'lunarcrystallize', 'stellarconduct'])
      expect(hit(calc, name)).toBeCloseTo(0, 9)
  })
})

/**
 * M3.6a — Lunar/Stellar indirect formula, live-checked 2026-12-21 (Wiki
 * "Damage", KQM Lunar guide, WR `special.ts`; links in `reaction.ts`):
 * coeff x level x (1 + 6EM/(EM+2000) + Reaction Bonus) x RES for the
 * indirect listing. M3.7a added the baseDmg_/specialDmg_ buckets,
 * standard CRIT and the direct pipeline (special.spec.ts); the kits'
 * folded amounts below are still unmigrated.
 */
describe('Lunar/Stellar indirect (M3.6a)', () => {
  test.each(lsReactions)('%s EM 0 / 500 / 1000 on 6x curve, not 16x', (name, ele, c) => {
    for (const em of [0, 500, 1000])
      expect(hit(calcFor({ em, res: 0.1, critMode: 'nonCrit' }), name, ele)).toBeCloseTo(ls(c, em, 0, 0.1), 6)
    // The old classic plumbing at 1000 EM was about double.
    expect(ls(c, 1000, 0, 0.1)).toBeLessThan(trans(c, 1000, 0, 0.1) * 0.6)
  })
  test('scope: kit amounts still folded in dmg_, buckets empty, standard CRIT live', () => {
    // A kit A0/C6 amount today arrives as dmg_.lunarcharged, i.e. additive
    // with the EM curve, and the M3.7a buckets read x(1+0) until that kit
    // migrates — nothing lost, nothing double-counted. Standard CRIT is
    // the only number that moved: 80% / 200%.
    const member = [
      ownBuff.premod.dmg_.lunarcharged.add(percent(0.14)),
      ownBuff.premod.critRate_.add(percent(0.8)),
      ownBuff.premod.critDMG_.add(percent(2)),
    ]
    for (const [critMode, x] of [['crit', 3], ['avg', 1 + 0.8 * 2], ['nonCrit', 1]] as const)
      expect(hit(calcFor({ em: 1000, res: 0.1, critMode, member }), 'lunarcharged')).toBeCloseTo(ls(1.8, 1000, 0.14, 0.1) * x, 6)
    expect(hit(calcFor({ em: 1000, res: 0.1, member }), 'electrocharged')).toBeCloseTo(trans(2, 1000, 0, 0.1), 6)
  })
  test('no indirect DMG invented for Lunar-Bloom / Stellar-Conduct / Lunar-Crystallize', () => {
    const calc = calcFor({ em: 1000, res: 0.1 })
    for (const n of ['lunarbloom', 'lunarcrystallize'] as const)
      expect(hit(calc, n)).toBeCloseTo(0, 9)
  })
})
