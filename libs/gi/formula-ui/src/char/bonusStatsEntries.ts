import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import type { PandoBonusStats } from '@genshin-optimizer/gi/db'
import { pandoBonusMoves } from '@genshin-optimizer/gi/db'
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
 * its `premod`/`base` tag; element and move DMG% use the same `ele` /
 * `move` tag dimensions kit buffs use (`premod.dmg_.pyro`,
 * `premod.dmg_.skill`), which is why Hydro DMG% cannot leak into a Pyro
 * hit. `all_dmg_` is the untagged `dmg_`, like Brave Heart.
 *
 * Deliberately not offered (no safe live bucket, not invented here):
 * flat `*_dmgInc` (Pando flat DMG is `formula.base`, shared with
 * heal/shield/param rows, so a generic entry would leak into them),
 * reaction DMG% (`premod.dmg_.overloaded` etc. exist in kits but
 * `reaction.bonus` is never fed from them — unverified as live),
 * per-element/move crit and talent boosts (buckets exist; left out of
 * the minimal list), display-only stats (ATK SPD, own RES, CD, stamina)
 * and enemy RES/DEF (already the M1b enemy editor).
 *
 * Zero values inject nothing, so an empty or all-zero record leaves the
 * compiled calc exactly at baseline. The optimizer detaches only
 * `sheet: 'dyn'` artifact stats from this same calc, so `custom` entries
 * stay in the solver nodes exactly once.
 */
export function bonusStatsEntries(
  bonusStats: PandoBonusStats
): TagMapNodeEntries {
  const { premod, base } = userBuff
  const premodByKey = premod as unknown as Record<string, Read>
  const baseByKey = base as unknown as Record<string, Read>
  return Object.entries(bonusStats).flatMap(([key, value]) => {
    if (!value) return []
    const node = key.endsWith('_') ? percent(value / 100) : value
    if (key.startsWith('base_'))
      return [baseByKey[key.slice('base_'.length)]!.add(node)]
    if (key === 'all_dmg_') return [premod.dmg_.add(node)]
    const dmg = key.endsWith('_dmg_')
      ? key.slice(0, -'_dmg_'.length)
      : undefined
    if (
      dmg &&
      ((allElementWithPhyKeys as readonly string[]).includes(dmg) ||
        (pandoBonusMoves as readonly string[]).includes(dmg))
    )
      return [(premod.dmg_ as unknown as Record<string, Read>)[dmg]!.add(node)]
    const read = premodByKey[key]
    return read ? [read.add(node)] : []
  })
}
