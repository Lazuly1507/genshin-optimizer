import type {
  RarityKey,
  WeaponKey,
  WeaponTypeKey,
} from '@genshin-optimizer/gi/consts'
import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { getWeaponStat } from '@genshin-optimizer/gi/stats'

export const pandoWeaponSortKeys = [
  'rarity',
  'level',
  'refinement',
  'name',
] as const
export type PandoWeaponSortKey = (typeof pandoWeaponSortKeys)[number]

export type WeaponLockFilter = 'all' | 'locked' | 'unlocked'
export type WeaponEquipFilter = 'all' | 'equipped' | 'inventory'

export interface PandoWeaponFilter {
  types: WeaponTypeKey[]
  rarities: RarityKey[]
  lock: WeaponLockFilter
  equipped: WeaponEquipFilter
  search: string
}

/** Lowercase + strip Vietnamese diacritics so "tien am" finds "Tiên Âm". */
export function foldSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

export function matchesSearch(fields: readonly string[], query: string) {
  const q = foldSearch(query.trim())
  if (!q) return true
  return fields.some((f) => foldSearch(f).includes(q))
}

/**
 * `nameFields` carries the key plus the vi/en/chs display names (see
 * `useNameFields`), so search works in all three languages regardless
 * of the current UI language. Beta polearms are ordinary
 * `allWeaponKeys` entries, so they filter/sort like everything else.
 */
export function filterWeapons(
  weapons: readonly ICachedWeapon[],
  filter: PandoWeaponFilter,
  nameFields: (key: WeaponKey) => readonly string[]
): ICachedWeapon[] {
  return weapons.filter((w) => {
    const stat = getWeaponStat(w.key)
    if (!filter.types.includes(stat.weaponType)) return false
    if (!filter.rarities.includes(stat.rarity)) return false
    if (filter.lock === 'locked' && !w.lock) return false
    if (filter.lock === 'unlocked' && w.lock) return false
    if (filter.equipped === 'equipped' && !w.location) return false
    if (filter.equipped === 'inventory' && w.location) return false
    return matchesSearch(nameFields(w.key), filter.search)
  })
}

export function sortWeapons(
  weapons: readonly ICachedWeapon[],
  key: PandoWeaponSortKey,
  ascending: boolean,
  displayName: (key: WeaponKey) => string
): ICachedWeapon[] {
  const rarity = (w: ICachedWeapon) => getWeaponStat(w.key).rarity
  const cmp = (a: ICachedWeapon, b: ICachedWeapon) => {
    switch (key) {
      case 'level':
        return (
          a.level - b.level ||
          a.ascension - b.ascension ||
          rarity(a) - rarity(b)
        )
      case 'refinement':
        return a.refinement - b.refinement || rarity(a) - rarity(b)
      case 'name':
        return displayName(a.key).localeCompare(displayName(b.key))
      default:
        return (
          rarity(a) - rarity(b) ||
          a.level - b.level ||
          a.refinement - b.refinement
        )
    }
  }
  return [...weapons].sort((a, b) =>
    ascending
      ? cmp(a, b) || a.id.localeCompare(b.id)
      : -cmp(a, b) || a.id.localeCompare(b.id)
  )
}
