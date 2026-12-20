import {
  type Desc as BaseDesc,
  createAllBoolConditionals,
  createAllListConditionals,
  createAllNumConditionals,
  createConditionalEntries,
  createConvert,
  tag,
} from '@genshin-optimizer/game-opt/engine'
import type { StatKey } from '@genshin-optimizer/gi/dm'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import { constant } from '@genshin-optimizer/pando/engine'
import type { Sheet, Stat } from './listing'
import type { Read, Tag } from './read'
import { reader } from './read'

export function percent(x: number | NumNode): NumNode {
  return tag(typeof x === 'number' ? constant(x) : x, { qt: 'misc', q: '_' })
}
export function priorityTable(
  entries: Record<string, Record<string, number>>,
  defaultValue = ''
): string[] {
  const map = new Map(
    Object.values(entries).flatMap((entries) =>
      Object.entries(entries).map(([k, v]) => [v, k])
    )
  )
  const max = Math.max(...map.keys()),
    table: string[] = []
  for (let i = 0; i <= max; i++) table.push(map.get(i) ?? defaultValue)
  return table
}

/**
 * Possible types of queries:
 *
 * *--------*-----------------------------------------------------*
 * |        |                      Affected By                    |
 * | sheet: *-----------*-----*----------*--------*------*--------*
 * |        | Team Buff | Art | Reaction | Weapon | Char | Custom |
 * *--------*-----------*-----*----------*--------*------*--------*
 * |  agg   |    YES    | YES |   YES    |  YES   | YES  |  YES   |
 * |  iso   |     -     |  -  |    -     |   -    | YES  |  YES   |
 * | static |     -     |  -  |    -     |   -    |  -   |   -    |
 * *--------*-----------*-----*----------*--------*------*--------*
 *
 * Entries below list queries in the following format:
 *
 * ```
 * <tag list> = {
 *   <query type>: {
 *     <query>: Desc
 *   }
 * }
 *
 * The correct "final" value of a query must have `sheet:` be as specified
 * by the corresponding `Desc`. They are treated as a rendezvous point for
 * calculation to gather relevant components. Each of the `sheet:` here gather
 * different values as shown in the table above. The "gathering" are done by
 * adding appropriate entries, such as `sheet:agg <= sheet:custom` in
 * `common/index`. Many of the entries are in either `common/index` or in
 * dynamic util functions, e.g., `sheet:agg <= sheet:art` in `artifactsData`,
 * and `sheet:agg <= src:<team member>` in `teamData`.
 *
 * In effect, `read`ing a `sheet:agg` entry will include contributions from
 * team member, weapon, custom values, etc., while `read`ing a `sheet:iso`
 * only include contributions from character and custom values.
 */

type Desc = BaseDesc<Sheet>
const aggStr: Desc = { sheet: 'agg' }
const agg: Desc = { sheet: 'agg', accu: 'sum' }
const iso: Desc = { sheet: 'iso' }
const isoSum: Desc = { sheet: 'iso', accu: 'sum' }
/** `sheet:`-agnostic calculation */
const fixed: Desc = { sheet: 'static' }
/** The calculation must have a matching `sheet:` */
const prep: Desc = { sheet: undefined }

const stats: Record<Stat, Desc> = {
  hp: agg,
  hp_: agg,
  atk: agg,
  atk_: agg,
  def: agg,
  def_: agg,
  eleMas: agg,
  enerRech_: agg,
  critRate_: agg,
  critDMG_: agg,
  dmg_: agg,
  heal_: agg,
  incHeal_: agg,
  atkSPD_: agg,
  moveSPD_: agg,
  weakspotDMG_: agg,
  res_: agg,
  staminaChargedDec_: agg,
  staminaDec_: agg,
  cdRed_: agg,
} as const
export const ownTag = {
  base: { atk: agg, def: agg, hp: agg },
  weaponRefinement: { ...stats, shield_: agg },
  premod: { ...stats, shield_: agg },
  final: stats,
  char: {
    lvl: iso,
    ele: iso,
    charKey: iso,
    ascension: iso,
    constellation: iso,
    auto: agg,
    skill: agg,
    burst: agg,
    stamina: agg,
    specialized: iso,
  },
  weapon: {
    lvl: iso,
    refinement: iso,
    ascension: iso,
    primary: agg,
    secondary: agg,
  },
  common: {
    weaponType: iso,
    critMode: fixed,
    cappedCritRate_: fixed,
    count: isoSum,
    eleCount: fixed,
    moonsign: isoSum,
    hexerei: isoSum,
    /** 1 for Enlightened (启玄, beta 7.3.50) characters. */
    enlightened: isoSum,
    enlightenedYang: isoSum,
    enlightenedYin: isoSum,
    /** 1 when WR `flags.radiance` is `'sc'`. */
    radianceSc: isoSum,
    /** 1 when this member is on-field and has `ele`. Team max is `active.charEle`. */
    activeEle: isoSum,
  },
  reaction: {
    infusion: iso,
    infusionIndex: agg,
    ampBase: iso,
    ampMulti: { ...agg, accu: 'prod' },
    transBase: iso,
    transMulti: iso,
    cataBase: iso,
    cataAddi: agg,
    bonus: agg,
  },
  trans: {
    multi: fixed,
    out: fixed,
    cappedCritRate_: fixed,
    critRate_: agg,
    critDMG_: agg,
    critMulti: fixed,
    /**
     * Reaction Additive Base DMG Bonus (WR `<reaction>_dmgInc`): flat DMG
     * added after `coeff x level x (1 + EM + Reaction Bonus)`, before RES
     * and CRIT. Writers MUST carry a `trans` tag
     * (`teamBuff.trans.dmgInc.bloom`); an untagged writer would reach every
     * transformative listing. For Lunar/Stellar the plain bucket is read
     * by BOTH halves of WR `special.ts` (indirect `dmgInc +
     * reactionDmgInc`, direct `dmgInc + directDmgInc`); the two scoped
     * buckets below are Lunar/Stellar only. No kit writes the scoped
     * buckets or `baseDmg_`/`specialDmg_` yet (M3.7a is pipeline only —
     * the folded `dmg_` writers migrate kit by kit later, see
     * KNOWN-DIVERGENCES.md), so every `(1 + bucket)` below is `x1` today
     * and nothing is lost or double-counted in the meantime.
     */
    dmgInc: agg,
    /** WR `<variant>_reactionDmgInc`: indirect-only flat. LS writers only. */
    reactionDmgInc: agg,
    /** WR `<variant>_directDmgInc`: direct (`formula.special`) flat only. */
    directDmgInc: agg,
    /**
     * WR `<variant>_baseDmg_`: `(1 + baseDmg_)` multiplies the coefficient
     * part only, never the flat. LS writers only; NOT DMG Bonus (`dmg_`
     * stays additive with the EM curve) and NOT an independent multiplier
     * over the whole hit.
     */
    baseDmg_: agg,
    /**
     * WR `<variant>_specialDmg_`: `(1 + specialDmg_)` outside, after CRIT,
     * flat included. LS writers only. (WR has no `elevated_` stat.)
     */
    specialDmg_: agg,
    /**
     * Indirect flat, resolved per reaction in `reaction.ts` so the
     * `multi: 0` listings (Lunar-Bloom / Lunar-Crystallize /
     * Stellar-Conduct) are structurally 0 even with flat writers present.
     */
    indirectFlat: fixed,
    /**
     * WR direct `reactionMultiplier` (`lunar.ts` / `stellar.ts`):
     * Lunar-Charged 3, Lunar-Bloom 1, Lunar-Crystallize 1.6, Stellar
     * `1 + <variant>_mult_` — Pando has no `_mult_` writer yet, so 1
     * (Polestar stacks are a later phase; chưa xác minh beyond WR).
     */
    directMulti: fixed,
  },
  dmg: { out: fixed, inDmg: fixed, def_mult_: fixed, critMulti: fixed },
  prep: { ele: prep, move: prep, amp: prep, cata: prep, trans: prep },
  formula: {
    base: agg,
    dmg: prep,
    shield: prep,
    heal: prep,
    param: prep,
    trans: prep,
    transCrit: prep,
    swirl: prep,
    /** Direct Lunar/Stellar hit (WR `specialReactionDmgNode`, stat base). */
    special: prep,
  },
  listing: {
    formulas: aggStr,
  },
} as const
export const enemyTag = {
  common: {
    lvl: fixed,
    defRed_: agg,
    defIgn: agg,
    preRes: agg,
    postRes: fixed,
  },
  reaction: { amp: fixed, cata: fixed },
} as const

export const convert = createConvert<Read>()

// Default queries
const noName = { src: null, name: null }
export const own = convert(ownTag, { et: 'own', dst: null })
export const team = convert(ownTag, { et: 'team', dst: null, ...noName })
export const target = convert(ownTag, { et: 'target', ...noName })
export const enemy = convert(enemyTag, { et: 'enemy', dst: null, ...noName })

// Default tag DB keys
export const ownBuff = convert(ownTag, { et: 'own' })
export const teamBuff = convert(ownTag, { et: 'teamBuff' })
export const notOwnBuff = convert(ownTag, { et: 'notOwnBuff' })
export const enemyDebuff = convert(enemyTag, { et: 'enemy' })
export const userBuff = convert(ownTag, { et: 'own', sheet: 'custom' })

// Custom tags
const nullTag: Tag = {
  name: null,
  region: null,
  ele: null,
  move: null,
  trans: null,
  amp: null,
  cata: null,
}
export const allStatics = (sheet: Sheet) =>
  reader.withTag({ et: 'own', sheet, qt: 'misc' }).withAll('q', [])
export const allBoolConditionals = createAllBoolConditionals(nullTag)
export const allListConditionals = createAllListConditionals(nullTag)
export const allNumConditionals = createAllNumConditionals(nullTag)
export const conditionalEntries = createConditionalEntries(own)

export const queryTypes = new Set([
  ...Object.keys(ownTag),
  ...Object.keys(enemyTag),
  'cond',
  'misc',
  'stackIn',
  'stackTmp',
  'stackOut',
])
// Register `q:`
for (const values of [...Object.values(ownTag), ...Object.values(enemyTag)])
  for (const q of Object.keys(values)) reader.with('q', q)

export function tagToStat(tag: Tag): StatKey {
  return tag.q === 'dmg_' || tag.q === 'res_'
    ? (`${tag['ele']}_${tag.q}` as StatKey)
    : (tag.q as StatKey)
}
