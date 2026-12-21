import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import type {
  CharacterKey,
  ElementWithPhyKey,
} from '@genshin-optimizer/gi/consts'
import type {
  PandoBonusStatKey,
  PandoMember,
  PandoMultiOpt,
  PandoTeam,
} from '@genshin-optimizer/gi/db'
import { useContext, useMemo } from 'react'
import { CharacterContext } from '../contexts/CharacterContext'
import { PandoTeamProjectionContext } from '../contexts/PandoTeamProjectionContext'
import { useDatabase } from './useDatabase'

export function usePandoTeam(characterKey: CharacterKey) {
  const database = useDatabase()
  // Subscribed unconditionally (hook order, and the fallback below); the
  // page re-projects on every team write, so the context value is fresh.
  const primary = useDataManagerBase(database.pandoTeams, characterKey)
  const projection = useContext(PandoTeamProjectionContext)
  return projection?.activeCharKey === characterKey ? projection.team : primary
}

/** Pando team for the character currently in `CharacterContext`. */
export function useRequiredPandoTeam(): PandoTeam {
  const { character } = useContext(CharacterContext)
  const team = usePandoTeam(character.key)
  if (!team) throw new Error(`Missing PandoTeam for ${character.key}`)
  return team
}

/**
 * The one write path for optimize UI. Inside a team tab every write goes
 * to the open `teamId` through the inverse slot mapping (member fields to
 * that member's config, conditional `src`/`dst` and on-field back to
 * canonical slots); without a projection it is the step-1 primary shim,
 * unchanged. Components must not call `database.pandoTeams.set(charKey)`
 * directly — that would edit the character's primary team behind the
 * open tab's back.
 */
export function usePandoTeamWriter(characterKey: CharacterKey | undefined) {
  const database = useDatabase()
  const projection = useContext(PandoTeamProjectionContext)
  const teamId =
    projection && projection.activeCharKey === characterKey
      ? projection.teamId
      : undefined
  return useMemo(() => {
    const teams = database.pandoTeams
    return {
      set: (patch: Partial<PandoTeam>) =>
        characterKey &&
        (teamId
          ? teams.updateProjectedTeam(teamId, characterKey, patch)
          : teams.set(characterKey, patch)),
      setEnemyRes: (ele: ElementWithPhyKey, value: number) =>
        characterKey &&
        (teamId
          ? teams.setProjectedEnemyRes(teamId, characterKey, ele, value)
          : teams.setEnemyRes(characterKey, ele, value)),
      setBonusStat: (stat: PandoBonusStatKey, value: number | undefined) =>
        characterKey &&
        (teamId
          ? teams.setProjectedBonusStat(teamId, characterKey, stat, value)
          : teams.setBonusStat(characterKey, stat, value)),
      setMultiOpt: (multiOpt: PandoMultiOpt) =>
        characterKey &&
        (teamId
          ? teams.updateProjectedTeam(teamId, characterKey, { multiOpt })
          : teams.setMultiOpt(characterKey, multiOpt)),
      setTeammate: (slot: 0 | 1 | 2, teammateKey: CharacterKey | '') =>
        characterKey &&
        (teamId
          ? teams.setProjectedTeammate(teamId, characterKey, slot, teammateKey)
          : teams.setTeammate(characterKey, slot, teammateKey)),
      setActiveMember: (member: PandoMember) =>
        characterKey &&
        (teamId
          ? teams.updateProjectedTeam(teamId, characterKey, {
              activeMember: member,
            })
          : teams.setActiveMember(characterKey, member)),
      setConditional: (
        sheet: string,
        condKey: string,
        src: string,
        dst: string | null,
        condValue: number
      ) =>
        characterKey &&
        (teamId
          ? teams.setProjectedConditional(
              teamId,
              characterKey,
              sheet,
              condKey,
              src,
              dst,
              condValue
            )
          : teams.setConditional(
              characterKey,
              sheet,
              condKey,
              src,
              dst,
              condValue
            )),
    }
  }, [characterKey, database.pandoTeams, teamId])
}
