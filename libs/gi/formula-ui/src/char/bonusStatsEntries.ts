import {
  allElementWithPhyKeys,
  allTransformativeReactionKeys,
} from '@genshin-optimizer/gi/consts'
import type { PandoBonusStats } from '@genshin-optimizer/gi/db'
import {
  pandoBonusCritTrans,
  pandoBonusMoves,
  pandoBonusReactions,
} from '@genshin-optimizer/gi/db'
import type { Read, TagMapNodeEntries } from '@genshin-optimizer/gi/formula'
import { percent, userBuff } from '@genshin-optimizer/gi/formula'

/**
 * M1c manual bonus stats ("Buff Khác") -> Pando graph, the one mapping.
 *
 * Oracle (legacy WR): `bonusStats` become `customBonus`
 * (`libs/gi/wr/src/api.ts`, trailing `_` = percent points / 100, else
 * flat) and `libs/gi/wr/src/formula.ts` adds them into `premod` — mod
 * stats alongside artifacts, `base_*` into base — so ATK% scales base
 * ATK, crit feeds the crit multiplier and element/move DMG% land in the
 * one DMG Bonus bucket. The Pando equivalent already existed:
 * `userBuff` is `sheet: 'custom'`, and `data/common/index.ts` rereads
 * `custom` into `agg` (and `iso`), with `final <= premod` and
 * `premod X += base X * premod X%`. So this only has to pin each key to
 * its bucket; element and move DMG% use the same `ele` / `move` tag
 * dimensions kit buffs use (`premod.dmg_.pyro`, `premod.dmg_.skill`),
 * which is why Hydro DMG% cannot leak into a Pyro hit. `all_dmg_` is
 * the untagged `dmg_`, like Brave Heart.
 *
 * Scoped groups, each verified against its reader in
 * `libs/gi/formula/src/data/common/`:
 * - `<move>_dmgInc` x5 / `<ele>_dmgInc` x8 -> `formula.base.<tag>`, the
 *   talent Additive Base DMG bucket `dmg.out` reads in listing context.
 *   Known leak, accepted and pinned by test: a shield listing carries
 *   its element tag (`customShield`), so `<ele>_dmgInc` also raises
 *   that element's shield by the flat amount (before Shield Strength).
 *   Heal/param listings carry no ele/move tag, `formula.special`
 *   erases both, so nothing else sees it.
 * - `<trans>_dmgInc` x14 -> `trans.dmgInc.<trans>`, the Reaction
 *   Additive Base DMG Bonus (after the EM curve, before RES/CRIT).
 *   The `multi: 0` listings stay structurally 0 via `indirectFlat`,
 *   but Lunar/Stellar direct hits read the same bucket.
 * - `<reaction>_dmg_` x18 -> `premod.dmg_.<reaction>`, gathered only
 *   by `reactionOnly` into the Reaction Bonus; `dmg.out` erases the
 *   amp/cata/trans dimensions, so it never double-counts as DMG Bonus.
 * - `<ele|move|trans>_critRate_` x8+x5+x10 -> `premod.critRate_.<tag>`:
 *   element/move scope the standard CRIT read in listing context,
 *   crittable-transformative scope feeds `trans.critRate_` (classic
 *   reactions see only their own writers, Lunar/Stellar the standard
 *   sum). Non-crittable transformative CRIT is not offered.
 *
 * Deliberately not offered: `all_dmgInc` — an untagged `formula.base`
 * flat would leak into every heal/shield/param/special row; the DB
 * drops it on save and this mapping ignores it even if cast in.
 * Talent boosts, display-only stats (ATK SPD, own RES, CD, stamina)
 * and enemy RES/DEF (already the M1b enemy editor) stay out too.
 *
 * Zero values inject nothing, so an empty or all-zero record leaves the
 * compiled calc exactly at baseline. The optimizer detaches only
 * `sheet: 'dyn'` artifact stats from this same calc, so `custom` entries
 * stay in the solver nodes exactly once.
 */
const eles = allElementWithPhyKeys as readonly string[]
const moves = pandoBonusMoves as readonly string[]
const reactions = pandoBonusReactions as readonly string[]
const critTags = [
  ...eles,
  ...moves,
  ...(pandoBonusCritTrans as readonly string[]),
]

export function bonusStatsEntries(
  bonusStats: PandoBonusStats
): TagMapNodeEntries {
  const { premod, base, formula, trans } = userBuff
  const premodByKey = premod as unknown as Record<string, Read>
  const baseByKey = base as unknown as Record<string, Read>
  const tagged = (read: Read, tag: string) =>
    (read as unknown as Record<string, Read>)[tag]!
  return Object.entries(bonusStats).flatMap(([key, value]) => {
    if (!value) return []
    const node = key.endsWith('_') ? percent(value / 100) : value
    if (key.startsWith('base_'))
      return [baseByKey[key.slice('base_'.length)]!.add(node)]
    if (key === 'all_dmg_') return [premod.dmg_.add(node)]
    if (key.endsWith('_dmgInc')) {
      const tag = key.slice(0, -'_dmgInc'.length)
      if (eles.includes(tag) || moves.includes(tag))
        return [tagged(formula.base, tag).add(node)]
      // Transformative flat; `all_dmgInc` and anything unknown drop here.
      return (allTransformativeReactionKeys as readonly string[]).includes(tag)
        ? [tagged(trans.dmgInc, tag).add(node)]
        : []
    }
    if (key.endsWith('_critRate_')) {
      const tag = key.slice(0, -'_critRate_'.length)
      return critTags.includes(tag)
        ? [tagged(premod.critRate_, tag).add(node)]
        : []
    }
    const dmg = key.endsWith('_dmg_')
      ? key.slice(0, -'_dmg_'.length)
      : undefined
    if (
      dmg &&
      (eles.includes(dmg) || moves.includes(dmg) || reactions.includes(dmg))
    )
      return [tagged(premod.dmg_, dmg).add(node)]
    const read = premodByKey[key]
    return read ? [read.add(node)] : []
  })
}
