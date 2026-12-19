import type { Preset } from '@genshin-optimizer/game-opt/engine'
import type { PandoTeam, PandoTeammates } from '@genshin-optimizer/gi/db'
import { pandoTeamSrcKeys } from '@genshin-optimizer/gi/db'
import type { Member } from '@genshin-optimizer/gi/formula'
import {
  forceOnFieldPreset,
  isMember,
  resolveActiveMember,
} from '@genshin-optimizer/gi/formula'

/** Calc member keys for a saved team (`0` plus occupied teammate slots). */
export function pandoTeamMemberKeys(teammates: PandoTeammates): Member[] {
  return pandoTeamSrcKeys(teammates).filter(isMember)
}

type TeamFieldState = Pick<
  PandoTeam,
  'forceOnField' | 'teammates' | 'activeMember'
>

/**
 * Preset the optimization target is evaluated in for this saved team, or
 * `undefined` for the team context. The one derivation shared by the
 * solver caller, the equipped-value preview and the toggle UI, so they
 * can never disagree about which context the target is in.
 */
export function pandoTeamForceOnFieldPreset(
  team: TeamFieldState
): Preset | undefined {
  return forceOnFieldPreset({
    forceOnField: team.forceOnField,
    memberKeys: pandoTeamMemberKeys(team.teammates),
    activeMember: team.activeMember,
  })
}

/** Whether the optimized character (`0`) is already the on-field member. */
export function pandoTeamAlreadyOnField(
  team: Pick<PandoTeam, 'teammates' | 'activeMember'>
): boolean {
  return (
    resolveActiveMember(
      pandoTeamMemberKeys(team.teammates),
      team.activeMember
    ) === '0'
  )
}
