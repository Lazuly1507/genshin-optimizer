import {
  useDataManagerBase,
  useDataManagerValues,
} from '@genshin-optimizer/common/database-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type {
  PandoTeamRecord,
  ResolvedMemberGear,
} from '@genshin-optimizer/gi/db'
import { resolveMemberGear } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoTeamProjectionContext,
  useDatabase,
} from '@genshin-optimizer/gi/db-ui'
import { useContext } from 'react'

/**
 * M5 loadout wiring for /optimize: every surface that used to read a
 * member's equipped gear (calc, conditional tick cards, solver weapon,
 * opt signature, Upgrade Opt baseline) resolves through here instead,
 * so they can never disagree about which gear a member uses
 * (AGENTS rule 4; the derivation itself is `resolveMemberGear` in
 * gi-db).
 *
 * Resolution is always by ORIGINAL characterKey against the
 * unprojected team record: `memberConfigs` is keyed by characterKey,
 * and the projected `PandoTeam` only carries the active member's
 * config (teammates' `savedBuildId`s are not in it). Projected slot
 * order only decides where a member lands in the calc (`src`), never
 * whose loadout they get — swapping tabs swaps slots, not gear.
 */
export type LoadoutGearOverride = {
  weaponId?: string
  artIds: ResolvedMemberGear['artIds']
}

/**
 * The override to hand a calc/card/signature, or `undefined` when the
 * member uses equipped gear (no loadout, or a deleted-build fallback
 * that already resolved to equipped). Passing `undefined` keeps every
 * pre-loadout code path — and the opt signature — bit for bit.
 */
export function loadoutGearOverride(
  gear: ResolvedMemberGear | undefined
): LoadoutGearOverride | undefined {
  return gear?.source === 'loadout'
    ? { weaponId: gear.weaponId, artIds: gear.artIds }
    : undefined
}

/**
 * `resolveMemberGear` is a synchronous read, so reactivity is the
 * caller's job: subscribe to everything resolution reads. The saved
 * build record (its `artIds`/`weaponId` edits), the items themselves
 * (upgrade/delete — a deleted loadout weapon falls back to equipped, a
 * deleted piece empties its slot) and the characters (the equipped
 * fallback). `followAny` via values, not per-id `follow`: a removed
 * entry drops its per-id listeners, so a delete-then-reimport of the
 * same id would never retrigger. Consumers are small (or the calc
 * provider wrapper, whose children bail out when the calc is
 * unchanged), and the resolved ids then drive the existing
 * `useWeapon`/`useArtifacts` subscriptions downstream.
 */
function useGearResolutionDatabase() {
  const database = useDatabase()
  useDataManagerValues(database.pandoSavedBuilds)
  useDataManagerValues(database.arts)
  useDataManagerValues(database.weapons)
  useDataManagerValues(database.chars)
  return database
}

/** Resolved gear for several members of one record, aligned with
 * `memberKeys` (projected order at the call site; keys original). */
export function useResolvedTeamGear(
  record: PandoTeamRecord | undefined,
  memberKeys: ReadonlyArray<CharacterKey | ''>
): Array<ResolvedMemberGear | undefined> {
  const database = useGearResolutionDatabase()
  if (!record) return memberKeys.map(() => undefined)
  return memberKeys.map((key) =>
    key ? resolveMemberGear(database, record, key) : undefined
  )
}

/**
 * Resolved gear for one member of the open team. The record comes
 * from the projection context (the open `teamId`); without one
 * (specs, other surfaces) it is the main character's primary team,
 * matching `usePandoTeam`'s fallback.
 */
export function useResolvedMemberGear(
  characterKey: CharacterKey | ''
): ResolvedMemberGear | undefined {
  const database = useGearResolutionDatabase()
  const projection = useContext(PandoTeamProjectionContext)
  const { character } = useContext(CharacterContext)
  const recordKey = projection?.teamId ?? character?.key ?? ''
  const record = useDataManagerBase(database.pandoTeams, recordKey)
  if (!characterKey || !record) return undefined
  return resolveMemberGear(database, record, characterKey)
}
