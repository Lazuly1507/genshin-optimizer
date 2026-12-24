import type {
  ArtifactSetKey,
  CharacterKey,
  CharacterRarityKey,
  ElementKey,
  WeaponTypeKey,
} from '@genshin-optimizer/gi/consts'
import { allCharacterKeys } from '@genshin-optimizer/gi/consts'
import type {
  ArtCharDatabase,
  ICachedArtifact,
  ICachedCharacter,
} from '@genshin-optimizer/gi/db'
import { getCharEle, getCharStat } from '@genshin-optimizer/gi/stats'

export const pandoCharacterSortKeys = [
  'level',
  'rarity',
  'constellation',
  'name',
] as const
export type PandoCharacterSortKey = (typeof pandoCharacterSortKeys)[number]

/** Pure-beta 7.3.50 characters (reworked live characters are not beta-only). */
export const beta7350CharacterKeys: readonly CharacterKey[] = [
  'Pingmo',
  'Qingping',
  'Danica',
]

export interface PandoCharacterFilter {
  elements: ElementKey[]
  types: WeaponTypeKey[]
  rarities: CharacterRarityKey[]
  search: string
}

/** Lowercase + strip Vietnamese diacritics so "ho dao" finds "Hồ Đào". */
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

export function characterMatches(
  key: CharacterKey,
  filter: PandoCharacterFilter,
  nameFields: (key: CharacterKey) => readonly string[]
): boolean {
  const stat = getCharStat(key)
  return (
    filter.elements.includes(getCharEle(key)) &&
    filter.types.includes(stat.weaponType) &&
    filter.rarities.includes(stat.rarity as CharacterRarityKey) &&
    matchesSearch(nameFields(key), filter.search)
  )
}

export function sortCharacters(
  chars: readonly ICachedCharacter[],
  key: PandoCharacterSortKey,
  ascending: boolean,
  displayName: (key: CharacterKey) => string
): ICachedCharacter[] {
  const rarity = (c: ICachedCharacter) => getCharStat(c.key).rarity
  const cmp = (a: ICachedCharacter, b: ICachedCharacter) => {
    switch (key) {
      case 'rarity':
        return rarity(a) - rarity(b) || a.level - b.level
      case 'constellation':
        return a.constellation - b.constellation || a.level - b.level
      case 'name':
        return displayName(a.key).localeCompare(displayName(b.key))
      default:
        return (
          a.level - b.level ||
          a.ascension - b.ascension ||
          rarity(a) - rarity(b)
        )
    }
  }
  return [...chars].sort((a, b) =>
    ascending
      ? cmp(a, b) || a.key.localeCompare(b.key)
      : -cmp(a, b) || a.key.localeCompare(b.key)
  )
}

/**
 * `beta7350` is per PandoTeam in gi/db (default true, no global field),
 * so there is no single global switch to read. Quick Create defaults
 * to showing beta unless every existing team has explicitly turned it
 * off, and the dialog switch can override that locally without
 * touching any team.
 */
export function betaDefaultOn(
  teams: readonly { beta7350: boolean }[]
): boolean {
  return !teams.length || teams.some((team) => team.beta7350)
}

export function quickCreateCandidates(
  existing: ReadonlySet<CharacterKey>,
  betaOn: boolean
): CharacterKey[] {
  return allCharacterKeys.filter(
    (key) =>
      !existing.has(key) && (betaOn || !beta7350CharacterKeys.includes(key))
  )
}

/** Equipped set counts, largest first (e.g. 4pc + 1, 2+2). */
export function setSummary(
  arts: readonly (ICachedArtifact | undefined)[]
): { setKey: ArtifactSetKey; count: number }[] {
  const counts = new Map<ArtifactSetKey, number>()
  for (const art of arts)
    if (art) counts.set(art.setKey, (counts.get(art.setKey) ?? 0) + 1)
  return [...counts]
    .map(([setKey, count]) => ({ setKey, count }))
    .sort((a, b) => b.count - a.count || a.setKey.localeCompare(b.setKey))
}

/**
 * Delete a character without losing gear or breaking teams:
 * `chars.remove` (gi/db) unequips weapon + artifacts back to inventory
 * and drops legacy team chars; here we first clear this character out
 * of every PandoTeam slot (`setTeamMember` also drops that
 * member's conditionals and repairs `onField`), then remove the
 * character's own PandoTeam and its opt config. Team schemas keep
 * `.catch(...)` defaults, so a save that still references the key
 * parses to an empty slot instead of crashing.
 */
export function deleteCharacterSafely(
  database: ArtCharDatabase,
  key: CharacterKey
): boolean {
  if (!database.chars.get(key)) return false
  // Teams are keyed by teamId now: clear the character out of every
  // slot of every team that is not their own primary team (slot `0`
  // included), then remove the primary team itself.
  for (const team of database.pandoTeams.values) {
    if (team.primaryFor === key) continue
    team.members.forEach((member, slot) => {
      if (member === key)
        database.pandoTeams.setTeamMember(team.id, slot as 0 | 1 | 2 | 3, '')
    })
  }
  const ownTeam = database.pandoTeams.get(key)
  if (ownTeam?.optConfigId) database.pandoOptConfigs.remove(ownTeam.optConfigId)
  if (ownTeam) database.pandoTeams.remove(ownTeam.id)
  return !!database.chars.remove(key)
}
