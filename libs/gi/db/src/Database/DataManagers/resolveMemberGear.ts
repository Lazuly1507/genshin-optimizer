import { objKeyMap } from '@genshin-optimizer/common/util'
import type {
  ArtifactSlotKey,
  CharacterKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import { getCharStat, getWeaponStat } from '@genshin-optimizer/gi/stats'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import type { PandoArtIds } from './PandoGeneratedBuildListDataManager'
import type { PandoTeamRecord } from './PandoTeamDataManager'

/**
 * M5 loadout resolution: the one derivation of "which weapon/artifacts
 * does this team member use" (AGENTS rule 4 — calc, solver and UI
 * warnings must all read this, never re-derive it).
 *
 * A member config may carry `savedBuildId`, a reference to a shared
 * `pandoSavedBuilds` record. Resolution never mutates anything: it does
 * not equip, swap locations or rewrite the reference, so the same
 * artifact can be referenced by several teams/members at once (see
 * `detectTeamLoadoutConflicts` for the warn-only check).
 */
export type ResolvedMemberGearSource =
  /** No `savedBuildId`: the member's equipped gear (`database.chars`). */
  | 'equipped'
  /** A valid saved build for this character supplies the gear. */
  | 'loadout'
  /** `savedBuildId` points at a deleted build, or a build saved for a
   * different character: equipped gear is used instead. The reference
   * itself is left in place (the build may reappear via GOOD import),
   * and `buildId` still reports it so the UI can warn. */
  | 'fallback_deleted_build'

export interface ResolvedMemberGear {
  source: ResolvedMemberGearSource
  /** The member's `savedBuildId`, when one is set (any source except
   * plain `equipped`). */
  buildId?: string
  /** Weapon to use. In a loadout whose saved weapon is missing or the
   * wrong type this is the equipped weapon (with `missingWeapon`), and
   * likewise when the build captured no weapon at all. `undefined`
   * only when there is no usable equipped weapon either. */
  weaponId?: string
  /** Same shape as a saved build's `artIds`
   * (`Record<ArtifactSlotKey, string | undefined>`); the equipped
   * record's `''` empty slots normalize to `undefined`. A loadout slot
   * whose piece is gone is `undefined` — equipped pieces are never
   * mixed into a loadout. */
  artIds: PandoArtIds
  /** The build named a weapon that no longer exists or is the wrong
   * weapon type for the character (equipped weapon substituted). */
  missingWeapon: boolean
  /** Slots where the build named a piece that no longer exists or sits
   * in the wrong slot. A slot the build left empty is not missing. */
  missingSlots: ArtifactSlotKey[]
}

function equippedGear(
  database: ArtCharDatabase,
  characterKey: CharacterKey
): { weaponId?: string; artIds: PandoArtIds } {
  const char = database.chars.get(characterKey)
  return {
    weaponId: char?.equippedWeapon || undefined,
    artIds: objKeyMap(
      allArtifactSlotKeys,
      (slotKey) => char?.equippedArtifacts[slotKey] || undefined
    ),
  }
}

export function resolveMemberGear(
  database: ArtCharDatabase,
  team: PandoTeamRecord,
  characterKey: CharacterKey
): ResolvedMemberGear {
  const buildId = team.memberConfigs[characterKey]?.savedBuildId
  if (!buildId)
    return {
      source: 'equipped',
      ...equippedGear(database, characterKey),
      missingWeapon: false,
      missingSlots: [],
    }

  const build = database.pandoSavedBuilds.get(buildId)
  if (!build || build.characterKey !== characterKey)
    return {
      source: 'fallback_deleted_build',
      buildId,
      ...equippedGear(database, characterKey),
      missingWeapon: false,
      missingSlots: [],
    }

  const equipped = equippedGear(database, characterKey)
  let weaponId = equipped.weaponId
  let missingWeapon = false
  if (build.weaponId) {
    const weapon = database.weapons.get(build.weaponId)
    if (
      weapon &&
      getWeaponStat(weapon.key)?.weaponType ===
        getCharStat(characterKey).weaponType
    )
      weaponId = build.weaponId
    else missingWeapon = true
  }

  const missingSlots: ArtifactSlotKey[] = []
  const artIds = objKeyMap(allArtifactSlotKeys, (slotKey) => {
    const artId = build.artIds[slotKey]
    if (!artId) return undefined
    if (database.arts.get(artId)?.slotKey !== slotKey) {
      missingSlots.push(slotKey)
      return undefined
    }
    return artId
  })

  return {
    source: 'loadout',
    buildId,
    weaponId,
    artIds,
    missingWeapon,
    missingSlots,
  }
}

export interface TeamLoadoutConflict {
  id: string
  kind: 'weapon' | 'artifact'
  /** Current team members using this item, in slot order. */
  members: CharacterKey[]
}

/**
 * Warn-only duplicate check over the resolved gear of the members
 * currently in the team: the same weapon/artifact referenced by two or
 * more members (possible once loadouts are references, not equipped
 * locations). Resolved entries for characters no longer in
 * `team.members` are ignored, as are empty slots. Nothing is blocked
 * or rewritten — the UI surfaces these as a warning.
 */
export function detectTeamLoadoutConflicts(
  team: PandoTeamRecord,
  resolvedByMember: Partial<Record<CharacterKey, ResolvedMemberGear>>
): TeamLoadoutConflict[] {
  const byItem = new Map<string, TeamLoadoutConflict>()
  const note = (
    kind: TeamLoadoutConflict['kind'],
    id: string | undefined,
    member: CharacterKey
  ) => {
    if (!id) return
    const key = `${kind}:${id}`
    const conflict = byItem.get(key) ?? { id, kind, members: [] }
    if (!conflict.members.includes(member)) conflict.members.push(member)
    byItem.set(key, conflict)
  }
  for (const member of team.members) {
    if (!member) continue
    const resolved = resolvedByMember[member]
    if (!resolved) continue
    note('weapon', resolved.weaponId, member)
    for (const slotKey of allArtifactSlotKeys)
      note('artifact', resolved.artIds[slotKey], member)
  }
  return [...byItem.values()].filter((c) => c.members.length > 1)
}

/**
 * Ids of teams where a CURRENT member's loadout references `buildId`
 * (configs kept for removed members do not count). For the delete-build
 * confirmation UI: `findTeamsUsingBuild(database, id).length` is the
 * affected-team count, and the ids let it name/link them.
 */
export function findTeamsUsingBuild(
  database: ArtCharDatabase,
  buildId: string
): string[] {
  return database.pandoTeams.values
    .filter((team) =>
      team.members.some(
        (member) =>
          member && team.memberConfigs[member]?.savedBuildId === buildId
      )
    )
    .map((team) => team.id)
}
