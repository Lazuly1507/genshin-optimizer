import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { PandoGeneratedBuild } from '@genshin-optimizer/gi/db'
import { ArtifactCard, WeaponCard } from '@genshin-optimizer/gi/ui'
import { Grid, Stack } from '@mui/material'
import { ArtExclusionButton } from './Optimize/ExcludeArts'

const columns = {
  xs: 1,
  sm: 2,
  md: 3,
  lg: 3,
  xl: 3,
} as const

/** Read-only weapon + artifact cards for generated build details. */
export function BuildEquipGrid({
  artIds,
  weaponId,
  excludable = false,
}: {
  artIds: PandoGeneratedBuild['artIds']
  weaponId: string | undefined
  /** M1d: per-artifact exclude button under each card (generated builds). */
  excludable?: boolean
}) {
  return (
    <Grid container columns={columns} spacing={1}>
      {weaponId ? (
        <Grid size={1}>
          <WeaponCard weaponId={weaponId} />
        </Grid>
      ) : null}
      {allArtifactSlotKeys.map((slot) => {
        const artId = artIds[slot]
        if (!artId) return null
        return (
          <Grid key={slot} size={1}>
            <Stack spacing={0.5}>
              <ArtifactCard artifactId={artId} hideLocation />
              {excludable && <ArtExclusionButton artifactId={artId} />}
            </Stack>
          </Grid>
        )
      })}
    </Grid>
  )
}
