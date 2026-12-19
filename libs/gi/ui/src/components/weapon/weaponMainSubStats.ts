import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { allStats, getWeaponStat } from '@genshin-optimizer/gi/stats'

export type WeaponMainSubStat = { path: string; value: number }

/**
 * Weapon main/sub stat values computed directly from gi/stats, without
 * loading the legacy WR weapon sheets (libs/gi/sheets).
 *
 * This is exactly the formula the WR sheet used
 * (libs/gi/sheets/src/Weapons/util.ts `dataObjForWeaponSheet`):
 *   main = mainStat.base * expCurve[mainStat.curve][level]
 *        + (ascensionBonus.atk[ascension] ?? 0)
 *   sub  = subStat.base * expCurve[subStat.curve][level]
 * No weapon sheet ever defined `weapon.sub2`, so there is no third stat.
 */
export function getWeaponMainSubStats(
  weapon: Pick<ICachedWeapon, 'key' | 'level' | 'ascension'>
): WeaponMainSubStat[] {
  const { mainStat, subStat, ascensionBonus } = getWeaponStat(weapon.key)
  const { expCurve } = allStats.weapon
  const stats: WeaponMainSubStat[] = []
  if (mainStat.type)
    stats.push({
      path: mainStat.type,
      value:
        mainStat.base * (expCurve[mainStat.curve]?.[weapon.level] ?? 0) +
        (ascensionBonus['atk']?.[weapon.ascension] ?? 0),
    })
  if (subStat?.type)
    stats.push({
      path: subStat.type,
      value: subStat.base * (expCurve[subStat.curve]?.[weapon.level] ?? 0),
    })
  return stats
}
