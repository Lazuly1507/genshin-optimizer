import { tag } from '@genshin-optimizer/game-opt/engine'
import type {
  ElementWithPhyKey,
  TransformativeReactionKey,
} from '@genshin-optimizer/gi/consts'
import {
  allElementKeys,
  allElementWithPhyKeys,
  allTransformativeReactionKeys,
} from '@genshin-optimizer/gi/consts'
import type { NumNode, StrNode } from '@genshin-optimizer/pando/engine'
import {
  cmpEq,
  cmpGE,
  lookup,
  prod,
  subscript,
  sum,
  sumfrac,
} from '@genshin-optimizer/pando/engine'
import type { Read, TagMapNodeEntries } from '../util'
import { own, ownBuff, percent, team } from '../util'
import { polestarStacks } from './conds'
import { critModeSource } from './critMode'

const transLvlMultis = [
  Number.NaN, // lvl 0
  17.165606,
  18.535048,
  19.904854,
  21.274902,
  22.6454,
  24.649612,
  26.640642,
  28.868587,
  31.36768,
  34.143345,
  37.201,
  40.66,
  44.446667,
  48.56352,
  53.74848,
  59.081898,
  64.420044,
  69.72446,
  75.12314,
  80.58478,
  86.11203,
  91.70374,
  97.24463,
  102.812645,
  108.40956,
  113.20169,
  118.102905,
  122.97932,
  129.72733,
  136.29291,
  142.67085,
  149.02902,
  155.41699,
  161.8255,
  169.10631,
  176.51808,
  184.07274,
  191.70952,
  199.55692,
  207.38205,
  215.3989,
  224.16566,
  233.50217,
  243.35057,
  256.06308,
  268.5435,
  281.52606,
  295.01364,
  309.0672,
  323.6016,
  336.75754,
  350.5303,
  364.4827,
  378.61917,
  398.6004,
  416.39825,
  434.387,
  452.95105,
  472.60623,
  492.8849,
  513.56854,
  539.1032,
  565.51056,
  592.53876,
  624.4434,
  651.47015,
  679.4968,
  707.79407,
  736.67145,
  765.64026,
  794.7734,
  824.67737,
  851.1578,
  877.74207,
  914.2291,
  946.74677,
  979.4114,
  1011.223,
  1044.7917,
  1077.4437,
  1109.9976,
  1142.9766,
  1176.3695,
  1210.1844,
  1253.8357,
  1288.9528,
  1325.4841,
  1363.4569,
  1405.0974,
  1446.8535,
]
// PlayerShieldLevelCo
const cryLvlMultis = [
  Number.NaN, // lvl 0
  91.1791,
  98.707664,
  106.23622,
  113.76477,
  121.29332,
  128.82188,
  136.35042,
  143.87898,
  151.40752,
  158.93608,
  169.99149,
  181.07625,
  192.19037,
  204.0482,
  215.939,
  227.86275,
  247.68594,
  267.5421,
  287.4312,
  303.82642,
  320.22522,
  336.62762,
  352.31927,
  368.01093,
  383.70255,
  394.43237,
  405.18146,
  415.94992,
  426.73764,
  437.5447,
  450.6,
  463.7003,
  476.84558,
  491.1275,
  502.55457,
  514.0121,
  531.4096,
  549.9796,
  568.5849,
  584.9965,
  605.67035,
  626.3862,
  646.0523,
  665.7556,
  685.4961,
  700.8394,
  723.3331,
  745.8653,
  768.4357,
  786.79193,
  809.5388,
  832.32904,
  855.16266,
  878.0396,
  899.4848,
  919.362,
  946.0396,
  974.7642,
  1003.5786,
  1030.077,
  1056.635,
  1085.2463,
  1113.9244,
  1149.2587,
  1178.0648,
  1200.2238,
  1227.6603,
  1257.243,
  1284.9174,
  1314.7529,
  1342.6652,
  1372.7524,
  1396.321,
  1427.3124,
  1458.3745,
  1482.3358,
  1511.9109,
  1541.5493,
  1569.1537,
  1596.8143,
  1622.4197,
  1648.074,
  1666.3761,
  1684.6782,
  1702.9803,
  1726.1047,
  1754.6715,
  1785.8666,
  1817.1375,
  1851.0603,
]

const {
  final: { eleMas },
  char: { lvl },
  reaction: { ampBase, cataBase },
} = own

/**
 * Reaction-only part of a stat whose kit writers are tagged with a reaction
 * dimension (`premod.dmg_.swirl`, `premod.dmg_.vaporize`,
 * `premod.critRate_.bloom`, …).
 *
 * A plain read in reaction context would also gather every untagged entry
 * (Brave Heart's all-DMG%, the character's own CRIT Rate, …) and, with `ele`
 * in context, elemental DMG% — none of which belong in a reaction bucket.
 * Pando has no "only entries carrying this dimension" gather, so isolate by
 * difference: the read that keeps `dim` from the context minus the same read
 * with `dim` erased (`null` removes a category when tags combine). The
 * second gather is a subset of the first, so the difference is exactly the
 * entries tagged with the context's `dim` value. `move`/`region` and the
 * other reaction dimensions are erased in both reads: a Swirl context can
 * carry `trans` + `amp` + `cata` at once (chain reaction), and each bucket
 * must see only its own writers. This is also why there is no single
 * `reaction.bonus` node feeding every formula.
 *
 * `name` is deliberately KEPT (M3.7c; it was erased until then, which left
 * Zibai's C1 stride `lunarcrystallize_dmg_` dead). A listing-local writer
 * carrying both `name` and `dim` (a kit `extra` overlay, where
 * `registerFormula` stamps the listing name) is gathered only in that
 * listing's own context: sibling listings carry a different `name`, and an
 * indirect listing carries `name: <trans>`, so it cannot leak either way.
 * A named writer WITHOUT `dim` appears in both reads and cancels, exactly
 * like an untagged one. `move` stays erased, so a named+`move` reaction
 * writer is still dead — a kit migrating such an overlay onto
 * `customSpecial` must drop the `move` tag, not expect this read to see it
 * (Sandrone's C2 beam CRIT is the standing example, KNOWN-DIVERGENCES).
 *
 * `keepEle` is for transformative CRIT, where a writer may be element-scoped
 * (`critDMG_.stellarconduct.electro`); elemental CRIT writers then appear in
 * both reads and cancel. Reaction DMG% writers are never element-scoped, so
 * `ele` is erased there and the solver never sees the goblet variable.
 * Known cost: untagged (and named-plain) dynamic CRIT stats appear in both
 * CRIT reads and cancel numerically, which only widens the prune bound of a
 * `transCrit` target; it cannot change the computed value.
 */
function reactionOnly(
  read: Read,
  dim: 'trans' | 'amp' | 'cata',
  keepEle = false
): NumNode {
  const erase = {
    move: null,
    region: null,
    trans: null,
    amp: null,
    cata: null,
    ...(keepEle ? {} : { ele: null }),
  }
  const { [dim]: _kept, ...eraseOthers } = erase
  return sum(read.withTag(eraseOthers), prod(-1, read.withTag(erase)))
}

/** `1 + EM bonus + Reaction Bonus` for the reaction in context. */
function eleMasMulti(a: number, b: number, bonus?: NumNode): NumNode {
  return sum(percent(1), prod(a, sumfrac(eleMas, b)), ...(bonus ? [bonus] : []))
}
const reactionDmgBonus = (dim: 'trans' | 'amp' | 'cata') =>
  reactionOnly(own.final.dmg_, dim)

const _crystallizeHit = prod(
  subscript(lvl, cryLvlMultis),
  eleMasMulti(40 / 9, 1400)
)

type TransInfo = {
  multi: number
  canCrit: boolean
  triggeredBy: ElementWithPhyKey[]
  variants: ElementWithPhyKey[]
}
/**
 * Base reaction coefficients, live-checked 2026-12-20 (root `AGENTS.md`
 * rule 11; beta 7.3.50 data untouched). Genshin Impact Wiki "Damage"
 * (https://genshin-impact.fandom.com/wiki/Damage, crawled 2026-12-20; its
 * change history dates the Overloaded 2→2.75, Electro-Charged 1.2→2,
 * Superconduct 0.5→1.5 and Shatter 1.5→3 raises to Version 5.2), KQM TCL
 * (https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions)
 * and gcsim (https://github.com/genshinsim/gcsim/pull/2275) agree with each
 * other and with the frozen WR oracle (`libs/gi/keymap` `transformativeReactions`)
 * on all nine classic transformative reactions and on the structure
 * `coeff × levelMulti × (1 + 16·EM/(EM+2000) + Reaction Bonus) × RES`,
 * ignoring DEF and ordinary DMG Bonus, CRIT only from reaction-specific
 * sources. Reaction Bonus is additive with the EM bonus (e.g. Viridescent
 * Venerer's 60% Swirl DMG, https://genshin-impact.fandom.com/wiki/Viridescent_Venerer).
 *
 * Lunar/Stellar are NOT classic transformative and are not re-modeled here.
 *
 * **Lunar-Charged convention, locked M2.5b (James, 2026-12-20): solo 1.8.**
 * Live indirect DMG (Wiki "Damage", https://genshin-impact.fandom.com/wiki/Damage,
 * crawled 2026-12-20) computes each contributor at coefficient 3 for
 * Lunar-Charged, ranks them, and sums highest x0.6 + 2nd x0.3 + 3rd/4th
 * x0.05, omitting missing participants without rescaling. A single
 * contributor is therefore exactly 3 x 0.6 = 1.8, which is what this
 * listing means: **this character alone, as the highest contributor**.
 * WR lists the unranked 3, so a parity assert here must allowlist the
 * 0.6 — do not "fix" 1.8 back to 3. Team indirect DMG (who contributed,
 * ranking, the other seats' stats) is NOT modeled and must not be
 * approximated inside this listing; in a real team the hit is higher than
 * 1.8 whenever anyone else contributed.
 *
 * M3.6a fixed ONLY the indirect EM curve (6·EM/(EM+2000), separate
 * branch below; classic 16 untouched). M3.7a (2026-12-21) added the
 * rest of the WR `special.ts` pipeline — standard CRIT, `baseDmg_` /
 * `specialDmg_` buckets (WR has no `elevated_`), scoped flats and the
 * direct `formula.special` hit; M3.7b migrated the eight Lunar kits onto
 * it, and M3.7c kept `name` in the reaction-bonus / standard-CRIT reads so
 * their listing-local overlays (Zibai C1, Linnea C2) are gathered too. The
 * Stellar kits still fold `baseDmg_`/`specialDmg_` into `dmg_` with
 * `customDmg` direct hits, so their buckets are empty (`x(1+0)`), and
 * contributor ranking / Polestar remain open. The kit list is in
 * KNOWN-DIVERGENCES.md.
 *
 * The rest is unchanged: Stellar Swirl 0.75 is the unranked initial hit
 * (vortex 2 / 3 missing, and no solo convention has been picked for it),
 * Lunar-Crystallize 1.6 is still 0 here, and Lunar-Bloom / Stellar-Conduct
 * have no indirect DMG at all.
 */
const transInfo: Record<TransformativeReactionKey, TransInfo> = {
  overloaded: {
    multi: 2.75,
    canCrit: false,
    triggeredBy: ['pyro'],
    variants: ['pyro'],
  },
  shattered: {
    multi: 3,
    canCrit: false,
    triggeredBy: ['physical'],
    variants: ['physical'],
  },
  electrocharged: {
    multi: 2,
    canCrit: false,
    triggeredBy: ['electro'],
    variants: ['electro'],
  },
  lunarcharged: {
    multi: 1.8,
    canCrit: true,
    triggeredBy: ['electro'],
    variants: ['electro'],
  },
  superconduct: {
    multi: 1.5,
    canCrit: false,
    triggeredBy: ['cryo'],
    variants: ['cryo'],
  },
  swirl: {
    multi: 0.6,
    canCrit: false,
    triggeredBy: ['anemo'],
    variants: ['pyro', 'hydro', 'electro', 'cryo'],
  },
  burning: {
    multi: 0.25,
    canCrit: true,
    triggeredBy: ['pyro', 'dendro'],
    variants: ['pyro'],
  },
  bloom: {
    multi: 2,
    canCrit: true,
    triggeredBy: ['dendro', 'hydro'],
    variants: ['dendro'],
  },
  burgeon: {
    multi: 3,
    canCrit: true,
    triggeredBy: ['pyro'],
    variants: ['dendro'],
  },
  hyperbloom: {
    multi: 3,
    canCrit: true,
    triggeredBy: ['electro'],
    variants: ['dendro'],
  },
  lunarbloom: {
    multi: 0,
    canCrit: true,
    triggeredBy: ['dendro', 'hydro'],
    variants: ['dendro'],
  },
  lunarcrystallize: {
    multi: 0,
    canCrit: true,
    triggeredBy: ['geo', 'hydro'],
    variants: ['geo'],
  },
  stellarconduct: {
    multi: 0,
    canCrit: true,
    triggeredBy: ['electro', 'cryo'],
    variants: ['electro', 'cryo'],
  },
  stellarswirl: {
    multi: 0.75,
    canCrit: true,
    triggeredBy: ['anemo', 'cryo'],
    variants: ['anemo', 'cryo'],
  },
}
const transTriggerByEle = Object.fromEntries(
  allElementWithPhyKeys.map((ele) => [ele, new Set()])
) as Record<ElementWithPhyKey, Set<TransformativeReactionKey>>
function trigger(
  ele: ElementWithPhyKey,
  trans: TransformativeReactionKey,
  immediateFromEle: Record<ElementWithPhyKey, Set<TransformativeReactionKey>>
) {
  if (transTriggerByEle[ele].has(trans)) return
  transTriggerByEle[ele].add(trans)

  for (const variant of transInfo[trans].variants)
    for (const trans of immediateFromEle[variant])
      trigger(ele, trans, immediateFromEle)
}
{
  const immediateFromEle = Object.fromEntries(
    allElementWithPhyKeys.map((ele) => [ele, new Set()])
  ) as Record<ElementWithPhyKey, Set<TransformativeReactionKey>>
  for (const trans of allTransformativeReactionKeys)
    for (const ele of transInfo[trans].triggeredBy)
      immediateFromEle[ele].add(trans)

  for (const ele of allElementWithPhyKeys)
    for (const trans of immediateFromEle[ele])
      trigger(ele, trans, immediateFromEle)
}

const lunarStellar = new Set<TransformativeReactionKey>([
  'lunarcharged',
  'lunarbloom',
  'lunarcrystallize',
  'stellarconduct',
  'stellarswirl',
])

const data: TagMapNodeEntries = [
  // Amplifying / Catalyze / transformative EM curves, each plus only its own
  // Reaction Bonus writers (Crimson Witch Vaporize/Melt, Thundering Fury
  // Aggravate, Baizhu, Mona C1, …). Catalyze stays a flat additive term in
  // `dmg.out`; it is not a transformative hit and takes no RES of its own.
  ownBuff.reaction.ampBase.add(
    eleMasMulti(25 / 9, 1400, reactionDmgBonus('amp'))
  ),
  ownBuff.reaction.ampMulti.melt.cryo.add(prod(1.5, ampBase)),
  ownBuff.reaction.ampMulti.melt.pyro.add(prod(2.0, ampBase)),
  ownBuff.reaction.ampMulti.vaporize.pyro.add(prod(1.5, ampBase)),
  ownBuff.reaction.ampMulti.vaporize.hydro.add(prod(2.0, ampBase)),

  ownBuff.reaction.cataBase.add(eleMasMulti(5, 1200, reactionDmgBonus('cata'))),
  ownBuff.reaction.cataAddi.spread.dendro.add(
    prod(subscript(own.char.lvl, transLvlMultis), 1.25, cataBase)
  ),
  ownBuff.reaction.cataAddi.aggravate.electro.add(
    prod(subscript(own.char.lvl, transLvlMultis), 1.15, cataBase)
  ),

  // M3.6a (2026-12-21): separate indirect branch per reaction, mirroring
  // WR `libs/gi/wr/src/reaction/special.ts`. The classic 16*EM/(EM+2000)
  // is NOT changed; Lunar/Stellar get 6*EM/(EM+2000). Sources: Wiki
  // "Damage" https://genshin-impact.fandom.com/wiki/Damage (crawled
  // 2026-12-21: indirect LC 3 / LCrys 1.6 / SS initial 0.75, vortex 2/3,
  // ranked 0.6/0.3/0.05/0.05; Lunar-Bloom and Stellar-Conduct have no
  // indirect DMG), KQM https://keqingmains.com/misc/lunar/ (Luna VI).
  // Coefficients unchanged: solo LC 1.8, SS 0.75 unranked initial,
  // LCrys/LB/SC 0. Scope stop (James): no baseDmg_/specialDmg_/standard
  // CRIT/direct migration of the Lunar kits in M3.6.
  // M3.7a: the EM curve is its own per-reaction node so the direct
  // pipeline (`formula.special`, WR `transformative_dmg_`) reuses exactly
  // the indirect curve + Reaction Bonus, minus the level multiplier.
  ...allTransformativeReactionKeys.map((trans) =>
    ownBuff.reaction.transMulti[trans].add(
      eleMasMulti(
        lunarStellar.has(trans) ? 6 : 16,
        2000,
        reactionDmgBonus('trans')
      )
    )
  ),
  ...allTransformativeReactionKeys.map((trans) =>
    ownBuff.reaction.transBase[trans].add(
      prod(subscript(lvl, transLvlMultis), own.reaction.transMulti)
    )
  ),
  // Indirect flat, per reaction (M3.7a). WR `special.ts` indirect reads
  // `_dmgInc + _reactionDmgInc`; classic `trans.ts` reads plain `_dmgInc`
  // only. The `multi: 0` listings get a structural 0 here — Lunar-Bloom
  // and Stellar-Conduct have no indirect DMG at all, and
  // Lunar-Crystallize stays 0 through M3.7 by James's decision even
  // though WR lists it at 1.6 (`transformativeReactions` multi 1.6,
  // `trans.ts` indirect + `lunar.ts` direct 1.6; reported, not changed).
  // A flat writer can therefore never invent an indirect hit; no clamp
  // either way (WR keeps a negative flat / total negative).
  ...allTransformativeReactionKeys.map((trans) =>
    ownBuff.trans.indirectFlat[trans].add(
      transInfo[trans].multi === 0
        ? 0
        : lunarStellar.has(trans)
          ? sum(own.trans.dmgInc, own.trans.reactionDmgInc)
          : own.trans.dmgInc
    )
  ),
  // WR direct reaction multiplier: `lunar.ts` 3 / 1 / 1.6, `stellar.ts`
  // `1 + <variant>_mult_`. Stellar-Conduct `_mult_` is the Polestar
  // field (WR sheets `Reaction.tsx:24-86`, teamBuff premod wrapped in
  // activeCharBuff which only deduplicates the source): gate
  // tally.cryo + tally.electro >= 1, tables by stack 0..12, encoded
  // zero-is-off in `polestarStacks` (see conds.ts). Stellar Swirl has
  // no `_mult_` writer anywhere in WR, so it stays 1. Wording live
  // chưa xác minh beyond WR.
  ...(
    [
      ['lunarcharged', 3],
      ['lunarbloom', 1],
      ['lunarcrystallize', 1.6],
      ['stellarswirl', 1],
    ] as const
  ).map(([trans, multi]) => ownBuff.trans.directMulti[trans].add(multi)),
  ownBuff.trans.directMulti.stellarconduct.add(
    sum(
      1,
      cmpGE(
        sum(team.common.count.cryo, team.common.count.electro),
        1,
        subscript(
          polestarStacks,
          [0, 0, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]
        )
      )
    )
  ),
  // Polestar field Cryo/Electro DMG Bonus (WR cryo_electro_dmg_arr,
  // same gate; encoded 0 = off grants nothing, encoded 1 = stack 0
  // grants +20%). ownBuff, not teamBuff: this common sheet is read
  // per member, so a teamBuff writer here would stack once per
  // teammate (QA caught 2x); WR's activeCharBuff dedup makes it
  // exactly once per member, which ownBuff reproduces.
  ...(['cryo', 'electro'] as const).map((ele) =>
    ownBuff.premod.dmg_[ele].add(
      cmpGE(
        sum(team.common.count.cryo, team.common.count.electro),
        1,
        subscript(
          polestarStacks,
          [
            0, 0.2, 0.29, 0.3, 0.31, 0.32, 0.33, 0.34, 0.35, 0.36, 0.37, 0.38,
            0.39, 0.4,
          ]
        )
      )
    )
  ),
  // CRIT, per reaction (M3.7a). Classic transformative keeps
  // reaction-specific writers only (Nahida C2, Lauma, Yumemizuki Mizuki
  // C6 Swirl, …), never the character's own CRIT stats. Lunar/Stellar
  // take standard CRIT, WR `special.ts` verbatim:
  // `total.critRate_ + <variant>_critRate_ + <resist>_critRate_` (same
  // for CRIT DMG, plus `stellarconduct_electro_critDMG_` on the Electro
  // half). In Pando that sum is ONE bare `final` read in `trans` + `ele`
  // context — untagged, variant, element and variant+element writers are
  // exactly its subsets, so nothing is added twice and no
  // `reactionOnly` difference is needed. `move`/`region`/`amp`/`cata` are
  // erased because WR reads no move CRIT (a direct skill hit stamps
  // `move: skill`) and no chain-reaction CRIT into a special hit. `name` is
  // KEPT (M3.7c): WR's `additional` overlay is listing-scoped CRIT (Linnea
  // C2 crush plain `critDMG_`), gathered only under that listing's name —
  // siblings and the indirect listing (`name: <trans>`) never see it. A
  // named+`move` CRIT writer stays dead, since `move` is erased (Sandrone
  // C2 beam, KNOWN-DIVERGENCES). CR is clamped 0..1 in
  // `trans.cappedCritRate_` (`common/index.ts`), CD is not clamped, and
  // the modes stay non 1 / crit 1+CD / avg 1+clampedCRxCD.
  ...allTransformativeReactionKeys.flatMap((trans) => {
    const standard = (read: Read) =>
      read.withTag({
        move: null,
        region: null,
        amp: null,
        cata: null,
      })
    const crit = (read: Read) =>
      lunarStellar.has(trans)
        ? standard(read)
        : reactionOnly(read, 'trans', true)
    return [
      ownBuff.trans.critRate_[trans].add(crit(own.final.critRate_)),
      ownBuff.trans.critDMG_[trans].add(crit(own.final.critDMG_)),
    ]
  }),
  ownBuff.trans.critMulti.add(
    lookup(critModeSource, {
      crit: sum(1, own.trans.critDMG_),
      nonCrit: 1,
      avg: sum(1, prod(own.trans.cappedCritRate_, own.trans.critDMG_)),
    })
  ),
  ...allTransformativeReactionKeys.map((trans) =>
    ownBuff.trans.multi[trans].add(transInfo[trans].multi)
  ),

  // Trans listing
  ...allTransformativeReactionKeys.flatMap((trans) => {
    const { canCrit, variants } = transInfo[trans]
    const q = trans === 'swirl' ? 'swirl' : canCrit ? 'transCrit' : 'trans'
    let cond: string | StrNode = 'infer'
    const available = allElementKeys.filter((ele) =>
      transTriggerByEle[ele].has(trans)
    )
    if (
      !transTriggerByEle['physical'].has(trans) &&
      available.length !== allElementKeys.length
    )
      cond =
        available.length === 1
          ? cmpEq(own.char.ele, available[0], cond, '')
          : lookup(
              own.char.ele,
              Object.fromEntries(available.map((k) => [k, cond])),
              ''
            )
    return variants.flatMap((ele) => {
      const name = trans === 'swirl' ? `swirl_${ele}` : trans
      return [
        ownBuff.listing.formulas.add(
          tag(cond, { trans, qt: 'formula', q, ele, sheet: 'static', name })
        ),
        ownBuff.prep.ele.name(name).add(ele),
      ]
    })
  }),
]

export default data
