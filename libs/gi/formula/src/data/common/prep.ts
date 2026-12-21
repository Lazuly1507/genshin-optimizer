import { tagVal } from '@genshin-optimizer/game-opt/engine'
import {
  allLunarReactionKeys,
  allStellarReactionKeys,
  allTransformativeReactionKeys,
} from '@genshin-optimizer/gi/consts'
import {
  cmpEq,
  dynTag,
  lookup,
  prod,
  sum,
} from '@genshin-optimizer/pando/engine'
import type { TagMapNodeEntries } from '../util'
import { enemy, own, ownBuff, percent } from '../util'

const { ele, amp, cata } = own.prep
const lunarStellar = new Set<string>([
  ...allLunarReactionKeys,
  ...allStellarReactionKeys,
])

/** M4a: reaction source for one read. The `rxn` tag dimension pins a
 * Multi-Opt row's reaction (`none` / one amplifying / one catalyze
 * reaction, the other bucket off); unset -- single-opt, stats table,
 * every `team` row -- reads the enemy reaction exactly as before.
 * Element validity is NOT decided here: the `prep.amp`/`prep.cata`
 * lookups below still gate by the hit's element, so a vaporize row on a
 * Cryo hit is simply no reaction, same as the team setting. */
const ampSource = lookup(
  tagVal('rxn'),
  { none: '', vaporize: 'vaporize', melt: 'melt', spread: '', aggravate: '' },
  enemy.reaction.amp
)
const cataSource = lookup(
  tagVal('rxn'),
  {
    none: '',
    vaporize: '',
    melt: '',
    spread: 'spread',
    aggravate: 'aggravate',
  },
  enemy.reaction.cata
)

const data: TagMapNodeEntries = [
  // Formulas
  // If any `prep` nodes are available, put them in `dynTag` or note them here
  ownBuff.formula.dmg.add(
    dynTag(prod(own.dmg.out, own.dmg.critMulti, own.dmg.inDmg), {
      ele,
      amp,
      cata /* `move` is fixed */,
    })
  ),
  ownBuff.formula.shield.add(
    prod(own.formula.base, sum(percent(1), own.premod.shield_))
  ),
  ownBuff.formula.heal.add(
    prod(own.formula.base, sum(percent(1), own.premod.heal_))
  ),
  // Kit display rows (CD, duration, chance, stamina cost, …)
  ownBuff.formula.param.add(own.formula.base),

  // Transformative reactions
  // `prep.trans` and `prep.ele` are fixed on `trans`, `transCrit`, and `swirl`.
  // `ele` is the element the reaction deals (see `transInfo.variants`), so
  // `postRes` is that element's RES multiplier, shred included; DEF and
  // ordinary DMG Bonus never apply. Coefficients, EM curve, Reaction Bonus
  // and reaction CRIT live in `reaction.ts`.
  //
  // `trans.dmgInc` is the Reaction Additive Base DMG Bonus (M2.5a,
  // live-checked 2026-12-20, root `AGENTS.md` rule 11; beta 7.3.50
  // untouched): Genshin Impact Wiki "Damage"
  // (https://genshin-impact.fandom.com/wiki/Damage, crawled 2026-12-20)
  // puts it inside the parentheses, added AFTER
  // `coeff x level x (1 + EM Bonus + Reaction Bonus)` and before the RES
  // and transformative CRIT multipliers — it is not scaled by the EM curve
  // or the coefficient, and it is not talent Additive Base DMG
  // (`formula.base`, which takes DMG Bonus and DEF). The frozen WR oracle
  // (`libs/gi/wr/src/reaction/trans.ts`) has the same structure, including
  // Swirl chain reactions: Catalyze is added to the same flat term and the
  // Amplifying Multiplier multiplies the whole hit, flat included.
  // `trans.indirectFlat` (M3.7a) is that flat resolved per reaction:
  // classic `dmgInc`, Lunar/Stellar `dmgInc + reactionDmgInc`, and a
  // structural 0 for the `multi: 0` listings.
  ownBuff.formula.trans.add(
    prod(
      sum(
        prod(own.trans.multi, own.reaction.transBase),
        own.trans.indirectFlat
      ),
      enemy.common.postRes
    )
  ),
  // Crittable indirect, per reaction (M3.7a) so the buckets are
  // structural, not conventional: Lunar/Stellar get WR `special.ts`
  // with a reaction base — `(coeff x level x (1 + 6EM + bonus) x
  // (1 + baseDmg_) + indirectFlat) x CRIT x (1 + specialDmg_) x RES`
  // (no `transDef`, see `formula.special` below) — while a classic hit
  // has no such bucket in WR `trans.ts` and cannot gain one from a stray
  // writer. The Lunar buckets have real writers since M3.7b; the Stellar
  // ones are still empty (`x(1+0)`) until those kits migrate. The
  // `multi: 0` listings stay 0 through
  // `indirectFlat`. CRIT itself is resolved per reaction in
  // `reaction.ts` (classic reaction-only, Lunar/Stellar standard).
  ...allTransformativeReactionKeys.map((trans) =>
    ownBuff.formula.transCrit[trans].add(
      lunarStellar.has(trans)
        ? prod(
            sum(
              prod(
                own.trans.multi,
                own.reaction.transBase,
                sum(percent(1), own.trans.baseDmg_)
              ),
              own.trans.indirectFlat
            ),
            own.trans.critMulti,
            sum(percent(1), own.trans.specialDmg_),
            enemy.common.postRes
          )
        : prod(
            sum(
              prod(own.trans.multi, own.reaction.transBase),
              own.trans.indirectFlat
            ),
            own.trans.critMulti,
            enemy.common.postRes
          )
    )
  ),
  ownBuff.formula.swirl.add(
    dynTag(
      prod(
        sum(
          prod(own.trans.multi, own.reaction.transBase),
          own.trans.indirectFlat,
          own.reaction.cataAddi
        ),
        // Swirl CRIT only from reaction writers (Yumemizuki Mizuki C6);
        // 1 when there are none, in every crit mode.
        own.trans.critMulti,
        enemy.common.postRes,
        own.reaction.ampMulti
      ),
      { cata: own.prep.cata, amp: own.prep.amp }
    )
  ),

  // Direct Lunar/Stellar hit (M3.7a), WR `special.ts`
  // `specialReactionDmgNode` with a stat base, checked verbatim
  // 2026-12-21:
  //   (multiplier x stat x [specialMultiplier] x reactionMultiplier
  //      x (1 + 6EM/(EM+2000) + <variant>_dmg_) x (1 + <variant>_baseDmg_)
  //    + <variant>_dmgInc + <variant>_directDmgInc)
  //   x CRIT x (1 + <variant>_specialDmg_) x transDef x <resist>_resMulti
  // `customSpecial` stamps `move`/`ele`/`trans` on the listing (no
  // `dynTag`: the element dealt is the variant's resist element, never an
  // infusion), and its `base` is `multiplier x stat` with any WR
  // `specialMultiplier` folded in by the caller — never the direct
  // multiplier, EM curve or buckets, which live here exactly once.
  // DEF and ordinary DMG Bonus never apply; no clamp on the flat or the
  // total (WR keeps negatives). The one deliberate difference is
  // `transDef`: WR's `frac(99999999, (5xlevel+500) x (1-defRed) x
  // (1-defIgn))` is ~0.99999, not 1, and Pando's classic/indirect hits
  // have never had it — it is NOT added here either, so no existing
  // number moves silently (KNOWN-DIVERGENCES.md).
  //
  // The base read is isolated to this listing's `name`: talent Additive
  // Base DMG writers are move/element/reaction-scoped
  // (`formula.base.skill`, Song of Days Past, `formula.base.hydro`, …)
  // and WR reads none of them into a special hit, so those dimensions
  // are erased (`null` keeps only untagged entries) while `name` stays.
  ownBuff.formula.special.add(
    prod(
      sum(
        prod(
          own.formula.base.withTag({
            trans: null,
            ele: null,
            move: null,
            region: null,
            amp: null,
            cata: null,
          }),
          own.trans.directMulti,
          own.reaction.transMulti,
          sum(percent(1), own.trans.baseDmg_)
        ),
        own.trans.dmgInc,
        own.trans.directDmgInc
      ),
      own.trans.critMulti,
      sum(percent(1), own.trans.specialDmg_),
      enemy.common.postRes
    )
  ),

  /* `prep:` formulas have a stricter restriction as it is computed before most
   * computations are ready. Most `stats`-related queries are not available, and
   * we are essentially limited to other preps and conditionals. If the value is
   * always awailable from the tag, we can use an unrestricted `tagVal` here.
   *
   * Some are outside of this file as it has to be in a util function, but the
   * restriction nonetheless applies.
   */

  ownBuff.prep.move.add(tagVal('move')),
  ownBuff.prep.trans.add(tagVal('trans')),
  ownBuff.prep.amp.add(
    lookup(
      own.prep.ele,
      {
        cryo: cmpEq(ampSource, 'melt', 'melt', ''),
        hydro: cmpEq(ampSource, 'vaporize', 'vaporize', ''),
        pyro: lookup(ampSource, { melt: 'melt', vaporize: 'vaporize' }, ''),
      },
      ''
    )
  ),
  ownBuff.prep.cata.add(
    lookup(
      own.prep.ele,
      {
        dendro: cmpEq(cataSource, 'spread', 'spread', ''),
        electro: cmpEq(cataSource, 'aggravate', 'aggravate', ''),
      },
      ''
    )
  ),
]
export default data
