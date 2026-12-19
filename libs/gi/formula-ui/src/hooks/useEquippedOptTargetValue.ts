import { CharacterContext, usePandoTeam } from '@genshin-optimizer/gi/db-ui'
import { useContext, useMemo } from 'react'
import { listingReadForRef } from '../catalogListing'
import { pandoTeamForceOnFieldPreset } from './forceOnField'
import { useCharCatalogRows } from './useCharCatalogRows'
import { useGiCalcContext } from './useGiCalcContext'
import { useResolvedOptTarget } from './useResolvedOptTarget'

/**
 * Optimization-target value for the currently equipped build, in the same
 * active-member context the solver objective uses: with `forceOnField` on
 * (and the optimized character off-field) the target alone is read as
 * on-field, so the preview and the generated-build delta follow the flag.
 */
export function useEquippedOptTargetValue(): number | undefined {
  const { character } = useContext(CharacterContext)
  const calc = useGiCalcContext()
  const team = usePandoTeam(character.key)
  const { ref } = useResolvedOptTarget()
  const { rows } = useCharCatalogRows(character?.key, calc)
  const preset = team ? pandoTeamForceOnFieldPreset(team) : undefined
  return useMemo(() => {
    if (!character || !calc || !ref) return undefined
    const read = listingReadForRef(ref, rows)
    if (!read) return undefined
    // The listing read pins the team preset in its own tag, and a read tag
    // overrides the calc tag, so the preset must be set on the read itself
    // (`calc.withTag({ preset })` would silently keep the team context).
    return calc.compute(preset ? read.with('preset', preset) : read).val
  }, [character, calc, ref, rows, preset])
}
