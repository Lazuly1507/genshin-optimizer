import { tagVal } from '@genshin-optimizer/game-opt/engine'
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
  ownBuff.formula.trans.add(
    prod(
      sum(prod(own.trans.multi, own.reaction.transBase), own.trans.dmgInc),
      enemy.common.postRes
    )
  ),
  ownBuff.formula.transCrit.add(
    prod(
      sum(prod(own.trans.multi, own.reaction.transBase), own.trans.dmgInc),
      own.trans.critMulti,
      enemy.common.postRes
    )
  ),
  ownBuff.formula.swirl.add(
    dynTag(
      prod(
        sum(
          prod(own.trans.multi, own.reaction.transBase),
          own.trans.dmgInc,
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
        cryo: cmpEq(enemy.reaction.amp, 'melt', 'melt', ''),
        hydro: cmpEq(enemy.reaction.amp, 'vaporize', 'vaporize', ''),
        pyro: lookup(
          enemy.reaction.amp,
          { melt: 'melt', vaporize: 'vaporize' },
          ''
        ),
      },
      ''
    )
  ),
  ownBuff.prep.cata.add(
    lookup(
      own.prep.ele,
      {
        dendro: cmpEq(enemy.reaction.cata, 'spread', 'spread', ''),
        electro: cmpEq(enemy.reaction.cata, 'aggravate', 'aggravate', ''),
      },
      ''
    )
  ),
]
export default data
