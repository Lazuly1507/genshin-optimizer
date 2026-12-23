import type {
  ICachedCharacter,
  PandoTeam,
  PandoTeamRecord,
} from '@genshin-optimizer/gi/db'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import type { ReactNode } from 'react'
import {
  loadoutGearOverride,
  useResolvedTeamGear,
} from './hooks/useResolvedMemberGear'

/**
 * The /optimize calc with M5 loadouts resolved: main + teammates by
 * ORIGINAL characterKey against the unprojected record (`team`), then
 * handed to `CharCalcProvider` in projected slot order — main through
 * the existing `equippedWeapon`/`equippedArtifacts` override props,
 * teammates through `teammateGear`. A member without a loadout (or on
 * the deleted-build fallback) passes `undefined`, so their calc
 * entries are exactly the equipped-gear ones from before loadouts; a
 * loadout slot left empty stays empty in the calc.
 *
 * This wrapper is also the reactivity boundary: it subscribes to the
 * saved builds / inventory resolution reads, and when an unrelated
 * item changes the calc memo inside `CharCalcProvider` is unchanged,
 * so `children` (a stable element from the page) bail out.
 */
export function TeamCharCalcProvider({
  character,
  team,
  pandoTeam,
  children,
}: {
  character: ICachedCharacter
  /** Unprojected record: `memberConfigs` keyed by original characterKey. */
  team: PandoTeamRecord
  /** Projected flat team: active member at calc `src '0'`. */
  pandoTeam: PandoTeam
  children: ReactNode
}) {
  const gears = useResolvedTeamGear(team, [
    character.key,
    ...pandoTeam.teammates,
  ])
  const main = loadoutGearOverride(gears[0])
  return (
    <CharCalcProvider
      character={character}
      pandoTeam={pandoTeam}
      equippedWeapon={main?.weaponId}
      equippedArtifacts={main?.artIds}
      teammateGear={gears.slice(1).map(loadoutGearOverride)}
    >
      {children}
    </CharCalcProvider>
  )
}
