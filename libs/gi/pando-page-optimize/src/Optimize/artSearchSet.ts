import { objKeyMap } from '@genshin-optimizer/common/util'
import type {
  ArtifactSlotKey,
  LocationCharacterKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, PandoOptConfig } from '@genshin-optimizer/gi/db'

/** The slice of the opt config that decides the artifact search set. */
export type ArtSearchConfig = Pick<
  PandoOptConfig,
  | 'levelLow'
  | 'levelHigh'
  | 'sands'
  | 'goblet'
  | 'circlet'
  | 'useEquipped'
  | 'excludedLocations'
  | 'artExclusion'
  | 'useExcludedArts'
>

/**
 * Preprocess filter for Generate, before anything reaches the solver or
 * its hot loop: the solver only ever sees the artifacts returned here,
 * so an excluded artifact cannot appear in candidates, filter groups or
 * returned builds. One helper for the page and its tests (rule 4).
 *
 * M1d exclusions follow the legacy oracle (`TabOptimize` getFilteredArts):
 * - `artExclusion` drops individual ids whatever they are equipped on,
 *   unless `useExcludedArts` temporarily lets them back in;
 * - `excludedLocations` locks out other characters' equipped artifacts.
 *   The optimized character's own location is never locked out, even if
 *   a stale save lists it.
 * Interaction with the pre-existing `useEquipped`: off, every other
 * character's artifacts are already out and location locks change
 * nothing; on, locks subtract from the equipped pool. Empty exclusions
 * reproduce the pre-M1d set exactly, order included.
 */
export function filterArtsBySlot(
  arts: readonly ICachedArtifact[],
  optConfig: ArtSearchConfig,
  locKey: LocationCharacterKey
): Record<ArtifactSlotKey, ICachedArtifact[]> {
  const slotKeyMap = {
    sands: optConfig.sands,
    goblet: optConfig.goblet,
    circlet: optConfig.circlet,
  } as const
  const isFilteredSlot = (
    slotKey: ArtifactSlotKey
  ): slotKey is 'sands' | 'goblet' | 'circlet' =>
    slotKey === 'sands' || slotKey === 'goblet' || slotKey === 'circlet'
  const excludedIds = optConfig.useExcludedArts
    ? undefined
    : new Set(optConfig.artExclusion)
  const lockedLocations = new Set(optConfig.excludedLocations)

  return arts.reduce(
    (artsBySlot, art) => {
      const { slotKey, mainStatKey, level, location } = art
      if (level < optConfig.levelLow || level > optConfig.levelHigh)
        return artsBySlot
      if (excludedIds?.has(art.id)) return artsBySlot
      if (location && location !== locKey) {
        if (!optConfig.useEquipped) return artsBySlot
        if (lockedLocations.has(location)) return artsBySlot
      }
      if (isFilteredSlot(slotKey) && !slotKeyMap[slotKey].includes(mainStatKey))
        return artsBySlot
      artsBySlot[art.slotKey].push(art)
      return artsBySlot
    },
    objKeyMap(allArtifactSlotKeys, () => [] as ICachedArtifact[])
  )
}
