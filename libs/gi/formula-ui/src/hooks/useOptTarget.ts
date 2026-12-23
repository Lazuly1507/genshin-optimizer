import { CharacterContext, usePandoTeam } from '@genshin-optimizer/gi/db-ui'
import type {
  OptTargetDerivation,
  ResolvedOptTargetRow,
} from '@genshin-optimizer/gi/formula'
import {
  deriveOptTarget,
  Read,
  weightedOptTotal,
} from '@genshin-optimizer/gi/formula'
import { useContext, useMemo } from 'react'
import { listingReadForRef } from '../catalogListing'
import { pandoTeamMemberKeys } from './forceOnField'
import { useCharCatalogRows } from './useCharCatalogRows'
import { useGiCalcContext } from './useGiCalcContext'

/**
 * The saved team's objective, derived by the one pure helper
 * (`deriveOptTarget` in gi/formula): the solver caller takes `.frames`,
 * the preview takes `.rows`, Generate/readiness take `.error`. Disabled
 * Multi-Opt is the pre-M2 single target bit for bit.
 */
export function useOptTargetDerivation(): OptTargetDerivation {
  const { character } = useContext(CharacterContext)
  const team = usePandoTeam(character.key)
  return useMemo(
    () =>
      deriveOptTarget({
        ref: team?.ref,
        forceOnField: team?.forceOnField ?? false,
        multiOpt: team?.multiOpt ?? { enabled: false, rows: [] },
        memberKeys: team ? pandoTeamMemberKeys(team.teammates) : ['0'],
        activeMember: team?.activeMember,
      }),
    [team]
  )
}

export type EquippedOptTargetRow = ResolvedOptTargetRow & {
  value: number
  contribution: number
}

/** Per-row equipped-build values in each row's own field context, plus the
 * weighted total the solver objective computes for that same build. */
export function useEquippedOptTargetRows(): {
  derivation: OptTargetDerivation
  rows: EquippedOptTargetRow[]
  total: number | undefined
} {
  const { character } = useContext(CharacterContext)
  const calc = useGiCalcContext()
  const derivation = useOptTargetDerivation()
  const { rows: catalogRows } = useCharCatalogRows(character?.key, calc)
  return useMemo(() => {
    if (!character || !calc) return { derivation, rows: [], total: undefined }
    const rows = derivation.rows.map((row) => {
      // Live listing read when there is one (infusion-resolved identity),
      // else the catalog tag the solver frame itself carries. The listing
      // read pins the team preset in its own tag and a read tag overrides
      // the calc tag, so the row preset goes on the read itself.
      const read =
        listingReadForRef(row.ref, catalogRows) ??
        new Read({ src: '0', ...row.tag }, undefined)
      // M4a: the listing read does not carry the row tag, so pin the
      // reaction / crit dimensions here too -- preview = solver frame.
      const withRxn =
        row.reaction === 'team' ? read : read.with('rxn', row.reaction)
      const withCrit = row.critMode ? withRxn.with('crit', row.critMode) : withRxn
      const pinned = row.infusion ? withCrit.with('inf', row.infusion) : withCrit
      const value = calc.compute(
        row.preset ? pinned.with('preset', row.preset) : pinned
      ).val as number
      return { ...row, value, contribution: row.weight * value }
    })
    return {
      derivation,
      rows,
      total:
        derivation.error || !rows.length ? undefined : weightedOptTotal(rows),
    }
  }, [character, calc, derivation, catalogRows])
}
