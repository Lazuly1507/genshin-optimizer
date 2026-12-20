import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { detach } from '@genshin-optimizer/pando/engine'
import { genshinCalculatorWithEntries } from '../../index'
import {
  artifactsData,
  charData,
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
 * Lunar/Stellar listings are only pinned for the shared RES/bonus plumbing
 * and their unchanged coefficients; their own formula (6·EM curve, standard
 * CRIT, base-DMG bucket, contributor ranking) is not modeled yet.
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
  // Unchanged on purpose: 3 per contributor × 0.6 solo-highest (see
  // `reaction.ts`); Stellar Swirl 0.75 is the unranked initial hit.
  ['lunarcharged', 'electro', 1.8],
  ['stellarswirl', 'anemo', 0.75],
] as const

type Opts = {
  em?: number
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
      own.char.lvl.add(90),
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
      trans(0.75, 1000, 0.2, 0.1),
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
