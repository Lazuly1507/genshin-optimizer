import { detach, prod } from '@genshin-optimizer/pando/engine'
import { genshinCalculatorWithEntries } from '../../index'
import { artifactsData, teamData, withMember } from '../../util'
import type { Tag, TagMapNodeEntries } from '../util'
import { polestarStacksEntry } from './conds'
import {
  customSpecial,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  tagToStat,
} from '../util'

/**
 * M3.7a — direct Lunar/Stellar pipeline (`formula.special`) and the
 * indirect flat lock. Expected values are computed from WR
 * `libs/gi/wr/src/reaction/special.ts` verbatim (checked 2026-12-21),
 * not copied from the implementation:
 *
 *   (multiplier x stat x reactionMultiplier
 *      x (1 + 6EM/(EM+2000) + <variant>_dmg_) x (1 + <variant>_baseDmg_)
 *    + <variant>_dmgInc + <variant>_directDmgInc)
 *   x CRIT x (1 + <variant>_specialDmg_) x transDef x <resist>_resMulti
 *
 * with the one recorded difference that Pando has no `transDef`
 * (~0.99999 in WR, classic and indirect included — KNOWN-DIVERGENCES.md),
 * so DEF is ignored exactly. No kit is migrated in M3.7a: every bucket
 * writer below is synthetic, and the real kits' folded `dmg_` amounts
 * keep working exactly as before.
 */
const L90 = 1446.8535
const curve6 = (em: number, bonus = 0) => 1 + (6 * em) / (em + 2000) + bonus

type Opts = {
  em?: number
  res?: number
  critMode?: 'crit' | 'nonCrit' | 'avg'
  member?: TagMapNodeEntries
  enemy?: TagMapNodeEntries
}
function calcFor({
  em = 0,
  res = 0,
  critMode = 'nonCrit',
  member = [],
  enemy = [],
}: Opts = {}) {
  return genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...withMember(
      '0',
      own.char.lvl.add(90),
      ownBuff.char.ele.add('anemo'),
      ownBuff.premod.eleMas.add(em),
      ownBuff.premod.atk.add(1000),
      ...member
    ),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(res),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.reaction.cata.add(''),
    ownBuff.common.critMode.add(critMode),
    ...enemy,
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
/**
 * Synthetic listings reuse names that already exist in the compiled
 * tag keys (`skill`, `burst`, ...): a brand-new name in a test entry
 * compiles to no `name` bit at all, so every base would sum together.
 * Real kit names are compiled from `data` itself. No character sheet
 * is reread here, so the borrowed names bring nothing with them.
 */
/** Talent 200% ATK, ATK 1000 -> base 2000. */
const base2000 = prod(percent(2), own.final.atk)
/** Talent 100% ATK -> base 1000. */
const base1000 = prod(percent(1), own.final.atk)

describe('direct Lunar/Stellar (formula.special)', () => {
  test('WR golden: every factor once, in its own bucket, no leaks', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      member: [
        ...customSpecial('skill', 'lunarcharged', 'electro', 'skill', base2000),
        ownBuff.premod.dmg_.lunarcharged.add(percent(0.2)),
        ownBuff.trans.baseDmg_.lunarcharged.add(percent(0.14)),
        ownBuff.trans.specialDmg_.lunarcharged.add(percent(0.3)),
        ownBuff.trans.dmgInc.lunarcharged.add(500),
        ownBuff.trans.directDmgInc.lunarcharged.add(700),
        // None of these may enter a direct special hit:
        ownBuff.trans.reactionDmgInc.lunarcharged.add(9999), // indirect only
        ownBuff.premod.dmg_.electro.add(percent(0.466)), // goblet
        ownBuff.premod.dmg_.add(percent(0.15)), // untagged all-DMG%
        ownBuff.premod.dmg_.skill.add(percent(0.2)), // move DMG%
        ownBuff.premod.dmg_.electrocharged.add(percent(0.4)), // neighbour
        ownBuff.trans.baseDmg_.lunarbloom.add(percent(0.5)),
        ownBuff.trans.specialDmg_.lunarbloom.add(percent(0.5)),
        // Talent Additive Base DMG, every scoping the kits use:
        ownBuff.formula.base.skill.add(9999),
        ownBuff.formula.base.electro.add(9999),
        ownBuff.formula.base.lunarcharged.add(9999),
      ],
      enemy: [
        enemyDebuff.common.defRed_.add(percent(0.6)),
        enemyDebuff.common.defIgn.add(percent(0.5)),
      ],
    })
    // (2000 x 3 x (1+2+0.2) x 1.14 + 500+700) x 1.3 x 0.9, DEF ignored.
    expect(hit(calc, 'skill')).toBeCloseTo(
      (2000 * 3 * curve6(1000, 0.2) * 1.14 + 1200) * 1.3 * 0.9,
      6
    )
  })

  test('direct multipliers: LC 3, LB 1, LCrys 1.6, Stellar 1 (no _mult_ yet)', () => {
    const calc = calcFor({
      member: [
        ...customSpecial('skill', 'lunarcharged', 'electro', 'skill', base1000),
        ...customSpecial('burst', 'lunarbloom', 'dendro', 'skill', base1000),
        ...customSpecial(
          'charged',
          'lunarcrystallize',
          'geo',
          'skill',
          base1000
        ),
        ...customSpecial('a1', 'stellarconduct', 'electro', 'skill', base1000),
        ...customSpecial('a4', 'stellarswirl', 'anemo', 'skill', base1000),
      ],
    })
    expect(hit(calc, 'skill')).toBeCloseTo(3000, 9)
    expect(hit(calc, 'burst')).toBeCloseTo(1000, 9)
    expect(hit(calc, 'charged')).toBeCloseTo(1600, 9)
    // WR Stellar is `1 + <variant>_mult_`; Polestar off by default
    // (encoded 0), so exactly 1 — not a guessed stack value.
    expect(hit(calc, 'a1')).toBeCloseTo(1000, 9)
    expect(hit(calc, 'a4')).toBeCloseTo(1000, 9)
  })

  test('bucket position: baseDmg_ never scales the flat, specialDmg_ does', () => {
    const flat = [ownBuff.trans.directDmgInc.lunarbloom.add(1000)]
    const listing = customSpecial(
      'burst',
      'lunarbloom',
      'dendro',
      'burst',
      base1000
    )
    const base = calcFor({
      member: [
        ...listing,
        ...flat,
        ownBuff.trans.baseDmg_.lunarbloom.add(percent(1)),
      ],
    })
    expect(hit(base, 'burst')).toBeCloseTo(1000 * 2 + 1000, 9)
    const special = calcFor({
      member: [
        ...listing,
        ...flat,
        ownBuff.trans.specialDmg_.lunarbloom.add(percent(1)),
      ],
    })
    expect(hit(special, 'burst')).toBeCloseTo((1000 + 1000) * 2, 9)
    // Reaction Bonus is additive with the EM curve, not a third bucket:
    // EM 1000 + 20% is x3.2 on the coefficient part, flat untouched.
    const bonus = calcFor({
      em: 1000,
      member: [
        ...listing,
        ...flat,
        ownBuff.premod.dmg_.lunarbloom.add(percent(0.2)),
      ],
    })
    expect(hit(bonus, 'burst')).toBeCloseTo(1000 * curve6(1000, 0.2) + 1000, 6)
  })

  test('no clamp: a negative flat and a negative total stay negative', () => {
    const calc = calcFor({
      res: 0.1,
      member: [
        ...customSpecial('burst', 'lunarbloom', 'dendro', 'skill', base1000),
        ownBuff.trans.dmgInc.lunarbloom.add(-5000),
      ],
    })
    expect(hit(calc, 'burst')).toBeCloseTo((1000 - 5000) * 0.9, 9)
  })

  test('RES follows the variant element, one name per variant', () => {
    const calc = calcFor({
      res: 0.1,
      member: [
        ...customSpecial(
          'skill',
          'stellarconduct',
          'electro',
          'skill',
          base1000
        ),
        ...customSpecial('burst', 'stellarconduct', 'cryo', 'skill', base1000),
      ],
      enemy: [enemyDebuff.common.preRes.electro.add(percent(-0.4))],
    })
    // Electro RES -30% -> x1.15; the Cryo half keeps x0.9, and neither
    // listing summed the other variant's base.
    expect(hit(calc, 'skill')).toBeCloseTo(1150, 9)
    expect(hit(calc, 'burst')).toBeCloseTo(900, 9)
  })

  test('reaction CRIT writers reach the direct hit in every mode', () => {
    const member = [
      ...customSpecial('skill', 'lunarcharged', 'electro', 'skill', base1000),
      ownBuff.premod.critRate_.lunarcharged.add(percent(0.5)),
      ownBuff.premod.critDMG_.lunarcharged.add(percent(1)),
    ]
    expect(hit(calcFor({ member, critMode: 'nonCrit' }), 'skill')).toBeCloseTo(
      3000,
      9
    )
    expect(hit(calcFor({ member, critMode: 'crit' }), 'skill')).toBeCloseTo(
      6000,
      9
    )
    expect(hit(calcFor({ member, critMode: 'avg' }), 'skill')).toBeCloseTo(
      4500,
      9
    )
  })
})

describe('indirect flat lock (trans.indirectFlat)', () => {
  test('multi:0 listings stay 0 with +5000 in every flat bucket', () => {
    const member = (
      ['lunarbloom', 'lunarcrystallize', 'stellarconduct'] as const
    ).flatMap((trans) => [
      ownBuff.trans.dmgInc[trans].add(5000),
      ownBuff.trans.reactionDmgInc[trans].add(5000),
      ownBuff.trans.directDmgInc[trans].add(5000),
      ownBuff.trans.baseDmg_[trans].add(percent(0.5)),
      ownBuff.trans.specialDmg_[trans].add(percent(0.5)),
      ownBuff.premod.dmg_[trans].add(percent(0.5)),
    ])
    for (const critMode of ['nonCrit', 'crit', 'avg'] as const) {
      const calc = calcFor({ em: 1000, res: 0.1, critMode, member })
      for (const name of ['lunarbloom', 'lunarcrystallize', 'stellarconduct'])
        expect(hit(calc, name)).toBeCloseTo(0, 9)
    }
  })

  test('indirect LS flat is dmgInc + reactionDmgInc, never directDmgInc', () => {
    const calc = calcFor({
      res: 0.1,
      member: [
        ownBuff.trans.dmgInc.lunarcharged.add(500),
        ownBuff.trans.reactionDmgInc.lunarcharged.add(700),
        ownBuff.trans.directDmgInc.lunarcharged.add(9999),
      ],
    })
    expect(hit(calc, 'lunarcharged')).toBeCloseTo((1.8 * L90 + 1200) * 0.9, 6)
  })

  test('classic indirect flat is plain dmgInc only (WR trans.ts)', () => {
    const calc = calcFor({
      em: 1000,
      res: 0.1,
      member: [
        ownBuff.trans.dmgInc.bloom.add(500),
        ownBuff.trans.reactionDmgInc.bloom.add(9999),
        ownBuff.trans.directDmgInc.bloom.add(9999),
      ],
    })
    // Classic 16xEM curve, unchanged: (2 x L x (1+16/3) + 500) x 0.9.
    expect(hit(calc, 'bloom')).toBeCloseTo(
      (2 * L90 * (1 + (16 * 1000) / 3000) + 500) * 0.9,
      6
    )
  })
})

/**
 * M3.7a second half — indirect buckets and standard CRIT. WR
 * `special.ts`: CR = `total + <variant> + <resist>` clamped 0..1, CD the
 * same sum unclamped (plus `stellarconduct_electro_critDMG_` on the
 * Electro half); classic `trans.ts` has neither bucket nor standard CRIT.
 */
describe('indirect buckets and standard CRIT (M3.7a)', () => {
  test('WR indirect golden: buckets, scoped flat and standard CRIT once each', () => {
    const member = [
      ownBuff.premod.dmg_.lunarcharged.add(percent(0.2)),
      ownBuff.trans.baseDmg_.lunarcharged.add(percent(0.14)),
      ownBuff.trans.specialDmg_.lunarcharged.add(percent(0.3)),
      ownBuff.trans.dmgInc.lunarcharged.add(500),
      ownBuff.trans.reactionDmgInc.lunarcharged.add(700),
      ownBuff.trans.directDmgInc.lunarcharged.add(9999),
      ownBuff.premod.critRate_.add(percent(0.7)),
      ownBuff.premod.critDMG_.add(percent(1.5)),
      ownBuff.premod.dmg_.electro.add(percent(0.466)),
    ]
    const plain = (1.8 * L90 * curve6(1000, 0.2) * 1.14 + 1200) * 1.3 * 0.9
    const at = (critMode: 'crit' | 'nonCrit' | 'avg') =>
      hit(calcFor({ em: 1000, res: 0.1, critMode, member }), 'lunarcharged')
    expect(at('nonCrit')).toBeCloseTo(plain, 6)
    expect(at('crit')).toBeCloseTo(plain * 2.5, 6)
    expect(at('avg')).toBeCloseTo(plain * (1 + 0.7 * 1.5), 6)
  })

  test('classic has no bucket and no standard CRIT, even from stray writers', () => {
    const member = [
      ownBuff.trans.baseDmg_.bloom.add(percent(0.5)),
      ownBuff.trans.specialDmg_.bloom.add(percent(0.5)),
      ownBuff.premod.critRate_.add(percent(0.8)),
      ownBuff.premod.critDMG_.add(percent(2)),
      ownBuff.premod.critRate_.dendro.add(percent(0.15)),
    ]
    for (const critMode of ['nonCrit', 'crit', 'avg'] as const)
      expect(
        hit(calcFor({ em: 1000, res: 0.1, critMode, member }), 'bloom')
      ).toBeCloseTo(2 * L90 * (1 + (16 * 1000) / 3000) * 0.9, 6)
  })

  test('standard CRIT is own + element + variant, never move CRIT, no double count', () => {
    const member = [
      ...customSpecial('skill', 'lunarcharged', 'electro', 'skill', base1000),
      ownBuff.premod.critRate_.add(percent(0.5)),
      ownBuff.premod.critRate_.electro.add(percent(0.1)),
      ownBuff.premod.critRate_.lunarcharged.add(percent(0.1)),
      ownBuff.premod.critDMG_.add(percent(1)),
      ownBuff.premod.critDMG_.electro.add(percent(0.2)),
      ownBuff.premod.critDMG_.lunarcharged.add(percent(0.3)),
      // The listing stamps move:skill, but WR reads no move CRIT; a
      // neighbour element/variant must not enter either.
      ownBuff.premod.critRate_.skill.add(percent(0.4)),
      ownBuff.premod.critDMG_.skill.add(percent(1)),
      ownBuff.premod.critRate_.pyro.add(percent(0.4)),
      ownBuff.premod.critDMG_.lunarbloom.add(percent(1)),
    ]
    const at = (critMode: 'crit' | 'nonCrit' | 'avg') =>
      hit(calcFor({ critMode, member }), 'skill')
    expect(at('nonCrit')).toBeCloseTo(3000, 9)
    expect(at('crit')).toBeCloseTo(3000 * 2.5, 9)
    expect(at('avg')).toBeCloseTo(3000 * (1 + 0.7 * 1.5), 9)
  })

  test('CR clamps at both ends, CD does not clamp at all', () => {
    const listing = customSpecial(
      'burst',
      'lunarbloom',
      'dendro',
      'skill',
      base1000
    )
    const over = [
      ...listing,
      ownBuff.premod.critRate_.add(percent(1.5)),
      ownBuff.premod.critDMG_.add(percent(3)),
    ]
    expect(
      hit(calcFor({ critMode: 'avg', member: over }), 'burst')
    ).toBeCloseTo(4000, 9)
    const under = [
      ...listing,
      ownBuff.premod.critRate_.add(percent(-0.2)),
      ownBuff.premod.critDMG_.add(percent(-0.5)),
    ]
    expect(
      hit(calcFor({ critMode: 'avg', member: under }), 'burst')
    ).toBeCloseTo(1000, 9)
    expect(
      hit(calcFor({ critMode: 'crit', member: under }), 'burst')
    ).toBeCloseTo(500, 9)
  })

  test('stellarconduct_electro CRIT DMG reaches only the Electro half', () => {
    const calc = calcFor({
      critMode: 'crit',
      member: [
        ...customSpecial(
          'skill',
          'stellarconduct',
          'electro',
          'skill',
          base1000
        ),
        ...customSpecial('burst', 'stellarconduct', 'cryo', 'skill', base1000),
        ownBuff.premod.critDMG_.add(percent(1)),
        // Valeriy C6's writer shape.
        ownBuff.premod.critDMG_.stellarconduct.electro.add(percent(0.6)),
      ],
    })
    expect(hit(calc, 'skill')).toBeCloseTo(1000 * 2.6, 9)
    expect(hit(calc, 'burst')).toBeCloseTo(1000 * 2, 9)
  })

  test('detached Lunar-Charged target keeps EM and CRIT, drops the goblet', () => {
    const calc = calcFor({
      res: 0.1,
      critMode: 'avg',
      member: artifactsData([
        {
          set: 'ThunderingFury',
          stats: [
            { key: 'eleMas', value: 187 },
            { key: 'electro_dmg_', value: 0.466 },
            { key: 'critRate_', value: 0.3 },
            { key: 'critDMG_', value: 0.6 },
            { key: 'atk', value: 311 },
          ],
        },
      ]),
    })
    const read = calc
      .listFormulas(own.listing.formulas)
      .find((x) => x.tag.name === 'lunarcharged')!
    const graph = JSON.stringify(
      detach([read], calc, (tag: Tag) => {
        if (tag['src'] !== '0' || tag['et'] !== 'own') return undefined
        if (tag['sheet'] === 'dyn' && tag['qt'] === 'premod')
          return { q: tagToStat(tag) }
        if (tag['q'] === 'count') return { q: tag['sheet']! }
        return undefined
      })
    )
    expect(graph).toContain('eleMas')
    expect(graph).toContain('critRate_')
    expect(graph).toContain('critDMG_')
    expect(graph).not.toContain('electro_dmg_')
  })

  test('Polestar stacks: zero-is-off, WR tables, element gate', () => {
    const listing = [
      ...customSpecial('a1', 'stellarconduct', 'electro', 'skill', base1000),
      ...customSpecial('a4', 'stellarswirl', 'anemo', 'skill', base1000),
    ]
    const dmg = (calc: ReturnType<typeof calcFor>, ele: string) =>
      calc.compute(own.premod.dmg_.withTag({ ele })).val as number
    // Off (no entry): directMulti 1, no Cryo/Electro DMG bonus.
    const off = calcFor({ member: listing })
    expect(hit(off, 'a1')).toBeCloseTo(1000, 9)
    expect(dmg(off, 'cryo')).toBeCloseTo(0, 9)
    expect(dmg(off, 'electro')).toBeCloseTo(0, 9)
    // Encoded 1 = stack 0: mult 0 but +20% Cryo/Electro DMG (WR).
    // Member ele is anemo in calcFor, so add a cryo teammate via ele
    // override entry on member 0 instead.
    const stack0 = calcFor({
      member: [...listing, ownBuff.common.count.cryo.add(1)],
      enemy: [polestarStacksEntry(1)],
    })
    expect(hit(stack0, 'a1')).toBeCloseTo(1000, 9)
    expect(dmg(stack0, 'cryo')).toBeCloseTo(0.2, 9)
    expect(dmg(stack0, 'electro')).toBeCloseTo(0.2, 9)
    // Encoded 2 = 1 stack: 1.45x direct, +29% DMG; swirl stays 1.
    const stack1 = calcFor({
      member: [...listing, ownBuff.common.count.electro.add(1)],
      enemy: [polestarStacksEntry(2)],
    })
    expect(hit(stack1, 'a1')).toBeCloseTo(1450, 9)
    expect(hit(stack1, 'a4')).toBeCloseTo(1000, 9)
    expect(dmg(stack1, 'cryo')).toBeCloseTo(0.29, 9)
    // Encoded 13 = 12 stacks: 2x direct, +40% DMG.
    const stack12 = calcFor({
      member: [...listing, ownBuff.common.count.cryo.add(1)],
      enemy: [polestarStacksEntry(13)],
    })
    expect(hit(stack12, 'a1')).toBeCloseTo(2000, 9)
    expect(dmg(stack12, 'electro')).toBeCloseTo(0.4, 9)
    // No Cryo/Electro in team: gate blocks everything even at 13.
    const gated = calcFor({
      member: listing,
      enemy: [polestarStacksEntry(13)],
    })
    expect(hit(gated, 'a1')).toBeCloseTo(1000, 9)
    expect(dmg(gated, 'cryo')).toBeCloseTo(0, 9)
    // Indirect Stellar-Conduct stays structural 0.
    expect(hit(stack12, 'stellarconduct')).toBeCloseTo(0, 9)
  })
})
