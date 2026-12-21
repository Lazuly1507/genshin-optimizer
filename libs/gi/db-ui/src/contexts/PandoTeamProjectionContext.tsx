import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoTeam } from '@genshin-optimizer/gi/db'
import { createContext } from 'react'

/**
 * The team tab currently open in `/optimize` (team-UI step 2): one
 * `teamId`, the member whose tab it is, and that member's flat projection
 * (`projectTeamForMember`, active member at calc `src '0'`).
 *
 * `usePandoTeam` reads this instead of the character's primary team, and
 * `usePandoTeamWriter` writes back through the inverse slot mapping, so
 * every existing optimize component (calc, solver, signature, ticks,
 * enemy, bonus stats) works on the open team without knowing teams exist.
 * Absent (specs, other pages) both fall back to the step-1 primary shim.
 */
export type PandoTeamProjectionContextValue = {
  teamId: string
  activeCharKey: CharacterKey
  team: PandoTeam
}

export const PandoTeamProjectionContext =
  createContext<PandoTeamProjectionContextValue | null>(null)
