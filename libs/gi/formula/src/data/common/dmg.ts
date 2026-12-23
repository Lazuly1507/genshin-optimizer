import { tagVal } from '@genshin-optimizer/game-opt/engine'
import {
  cmpGE,
  custom,
  lookup,
  min,
  prod,
  subscript,
  sum,
  sumfrac,
} from '@genshin-optimizer/pando/engine'
import type { TagMapNodeEntries } from '../util'
import {
  enemy,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  priorityTable,
} from '../util'
import { critModeSource } from './critMode'

/** Higher index wins (`infusionIndex.max`). Tiers match WR `stringPrio`:
 * overridableSelf < team < nonOverridableSelf. Element order inside a tier is
 * stable but unused when only one infusion is on. */
export const infusionPrio = {
  overridable: {
    physical: 0,
    hydro: 1,
    pyro: 2,
    cryo: 3,
    electro: 4,
    anemo: 5,
    dendro: 6,
    geo: 7,
  },
  team: {
    hydro: 8,
    pyro: 9,
    cryo: 10,
    electro: 11,
    anemo: 12,
    dendro: 13,
  },
  nonOverridable: {
    hydro: 14,
    pyro: 15,
    geo: 16,
    cryo: 17,
    electro: 18,
    anemo: 19,
    dendro: 20,
  },
}
const infusionTable = priorityTable(infusionPrio),
  preRes = enemy.common.preRes

const data: TagMapNodeEntries = [
  enemyDebuff.common.postRes.add(custom('res', preRes)),
  ownBuff.dmg.def_mult_.add(
    sumfrac(
      sum(own.char.lvl, 100),
      prod(
        sum(enemy.common.lvl, 100),
        sum(percent(1), prod(-1, min(enemy.common.defRed_, percent(0.9)))),
        sum(percent(1), prod(-1, enemy.common.defIgn))
      )
    )
  ),
  ownBuff.dmg.inDmg.add(prod(own.dmg.def_mult_, enemy.common.postRes)),
  // Reaction dimensions are erased on the DMG Bonus read: this node runs
  // in amp/cata context (`formula.dmg` dynTag), so a plain `final.dmg_`
  // also gathered reaction-tagged writers (Crimson Witch `dmg_.vaporize`,
  // Thundering Fury/Baizhu `.aggravate`, Mona C1, Durin, ...) that already
  // enter `reactionDmgBonus` in reaction.ts -- Reaction Bonus counted
  // twice (P0 found 2026-12-21). `null` keeps untagged/element/move/name
  // entries exactly as before; `formula.special`/trans never read this
  // node, so Lunar/Stellar buckets are untouched.
  ownBuff.dmg.out.add(
    prod(
      own.reaction.ampMulti,
      sum(own.formula.base, own.reaction.cataAddi),
      sum(
        percent(1),
        own.final.dmg_.withTag({ amp: null, cata: null, trans: null })
      )
    )
  ),
  ownBuff.dmg.critMulti.add(
    lookup(critModeSource, {
      crit: sum(1, own.final.critDMG_),
      nonCrit: 1,
      avg: sum(1, prod(own.common.cappedCritRate_, own.final.critDMG_)),
    })
  ),

  // Đợt B per-row infusion: the `inf` tag dimension pins one Multi-Opt
  // row's infusion (physical/pyro/hydro/cryo/electro). Unset -- single-opt,
  // stats, default rows -- reads the natural infusion exactly as before.
  // A nonOverridable self infusion (index >= 14, Hu Tao E, Pingmo C6)
  // wins over the pin, matching WR `stringPrio(nonOverridableSelf, team,
  // overridableSelf)`; below that tier the pin replaces team/overridable
  // infusion directly, `physical` included. Listing-local fixed-element
  // hits never read this node (prep.ele is stamped), so they stay locked.
  ownBuff.reaction.infusion.add(
    cmpGE(
      own.reaction.infusionIndex.max,
      infusionPrio.nonOverridable.hydro,
      subscript(own.reaction.infusionIndex.max, infusionTable),
      lookup(
        tagVal('inf'),
        {
          physical: 'physical',
          pyro: 'pyro',
          hydro: 'hydro',
          cryo: 'cryo',
          electro: 'electro',
        },
        subscript(own.reaction.infusionIndex.max, infusionTable)
      )
    )
  ),
  ownBuff.reaction.infusionIndex.add(0),
]
export default data
