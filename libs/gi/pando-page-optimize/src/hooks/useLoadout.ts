import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type {
  ArtCharDatabase,
  PandoTeamCached,
  ResolvedMemberGear,
  TeamLoadoutConflict,
} from '@genshin-optimizer/gi/db'
import {
  detectTeamLoadoutConflicts,
  resolveMemberGear,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoTeamProjectionContext,
  useDatabase,
} from '@genshin-optimizer/gi/db-ui'
import { useContext } from 'react'
import {
  useResolvedMemberGear,
  useResolvedTeamGear,
} from './useResolvedMemberGear'

/**
 * M5 loadout UI state (commit 3): which team a loadout edit belongs
 * to, and the one write path for it. Everything resolves by ORIGINAL
 * characterKey against the unprojected record, exactly like the calc
 * wiring in `useResolvedMemberGear` — the projected `PandoTeam` only
 * carries the active member's config, so a teammate's `savedBuildId`
 * is never read (or written) through it.
 */

/**
 * The team a loadout surface edits: an explicit `teamId` (Team Setup,
 * which renders outside the projection), else the open team tab, else
 * the main character's primary team — the same fallback
 * `useResolvedMemberGear`/`usePandoTeam` use. `teamId` is the record's
 * real id (the primary shim key is a characterKey, which
 * `updateProjectedTeam` does not accept).
 */
export function useOpenTeamRecord(explicitTeamId?: string): {
  record: PandoTeamCached | undefined
  teamId: string | undefined
} {
  const database = useDatabase()
  const projection = useContext(PandoTeamProjectionContext)
  const { character } = useContext(CharacterContext)
  const record = useDataManagerBase(
    database.pandoTeams,
    explicitTeamId ?? projection?.teamId ?? character?.key ?? ''
  )
  return { record, teamId: record?.id }
}

/**
 * Resolved gear for one member of the open (or explicit) team, for
 * chips/warnings. Same derivation the calc uses — never re-derived
 * here (AGENTS rule 4).
 */
export function useMemberLoadoutGear(
  // Saved builds carry `CharacterKey | ''` (a malformed record's key).
  characterKey: CharacterKey | '',
  explicitTeamId?: string
): ResolvedMemberGear | undefined {
  const database = useDatabase()
  const { record } = useOpenTeamRecord(explicitTeamId)
  // Also the reactivity subscription (saved builds / arts / weapons /
  // chars) for the explicit-team path below.
  const gear = useResolvedMemberGear(characterKey)
  if (!characterKey) return undefined
  if (!explicitTeamId) return gear
  return record ? resolveMemberGear(database, record, characterKey) : undefined
}

/**
 * Attach (`buildId`) or clear (`undefined` = back to equipped gear) a
 * member's loadout in one team. Writes ONLY
 * `memberConfigs[characterKey].savedBuildId` through the existing
 * projected-team write path — `database.chars` and item `location`s
 * are never touched, so equipped gear and every other team keep
 * exactly what they had.
 */
export function setMemberLoadout(
  database: ArtCharDatabase,
  teamId: string | undefined,
  characterKey: CharacterKey | '',
  buildId: string | undefined
): boolean {
  if (!teamId || !characterKey) return false
  return database.pandoTeams.updateProjectedTeam(teamId, characterKey, {
    savedBuildId: buildId,
  })
}

/** Warn-only duplicate-item conflicts across the open team's members. */
export function useTeamLoadoutConflicts(
  explicitTeamId?: string
): TeamLoadoutConflict[] {
  const { record } = useOpenTeamRecord(explicitTeamId)
  const gears = useResolvedTeamGear(record, record?.members ?? [])
  if (!record) return []
  const resolvedByMember: Partial<Record<CharacterKey, ResolvedMemberGear>> = {}
  record.members.forEach((member, i) => {
    const gear = gears[i]
    if (member && gear) resolvedByMember[member] = gear
  })
  return detectTeamLoadoutConflicts(record, resolvedByMember)
}
