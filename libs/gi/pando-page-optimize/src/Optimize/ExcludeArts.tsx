import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CardThemed } from '@genshin-optimizer/common/ui'
import { toggleArr } from '@genshin-optimizer/common/util'
import type { LocationCharacterKey } from '@genshin-optimizer/gi/consts'
import { charKeyToLocCharKey } from '@genshin-optimizer/gi/consts'
import {
  CharacterContext,
  PandoOptConfigContext,
  useDatabase,
} from '@genshin-optimizer/gi/db-ui'
import { ArtifactCard, CharacterName } from '@genshin-optimizer/gi/ui'
import CheckBoxIcon from '@mui/icons-material/CheckBox'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import LockIcon from '@mui/icons-material/Lock'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import { Box, Button, CardContent, Stack, Typography } from '@mui/material'
import { useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * M1d exclusion controls in the artifact filter modal, the oracle's two
 * main flows at minimum usable scope: lock other characters' equipped
 * artifacts out of the search (oracle `UseEquipped` modal, without its
 * element/weapon/search filters and drag-select), and manage individual
 * excluded artifacts (oracle `ExcludeArt`; pieces are added from a
 * generated build via `ArtExclusionButton`, not from a full inventory
 * browser — that arrives with the inventory pages).
 */
export function ExcludeArtsSection({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const { character } = useContext(CharacterContext)
  const locKey = charKeyToLocCharKey(character.key)
  const arts = useDataManagerValues(database.arts)
  const { excludedLocations, artExclusion, useExcludedArts } = optConfig

  // Every other character currently wearing something, plus anyone
  // already locked (so a lock can be lifted after they unequip).
  const locations = useMemo(() => {
    const set = new Set<LocationCharacterKey>(excludedLocations)
    for (const art of arts) if (art.location) set.add(art.location)
    set.delete(locKey)
    return [...set].sort()
  }, [arts, excludedLocations, locKey])

  const set = (patch: Partial<typeof optConfig>) =>
    database.pandoOptConfigs.set(optConfigId, patch)

  return (
    <Stack spacing={1}>
      <CardThemed bgt="light">
        <CardContent>
          <Stack spacing={1}>
            <Typography>
              <strong>{t('excludeLocations')}</strong>
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {optConfig.useEquipped
                ? t('excludeLocationsDesc')
                : t('excludeLocationsOffDesc')}
            </Typography>
            {locations.length ? (
              <>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {/* Locked = filled red + closed lock; unlocked = plain
                      outline + open lock. Green unlocked chips read as
                      "everything is locked" at a glance (M1.5a). */}
                  {locations.map((lk) => {
                    const locked = excludedLocations.includes(lk)
                    return (
                      <Button
                        key={lk}
                        disabled={disabled}
                        size="small"
                        aria-pressed={locked}
                        variant={locked ? 'contained' : 'outlined'}
                        color={locked ? 'error' : 'inherit'}
                        startIcon={locked ? <LockIcon /> : <LockOpenIcon />}
                        onClick={() =>
                          set({
                            excludedLocations: toggleArr(excludedLocations, lk),
                          })
                        }
                      >
                        <CharacterName
                          characterKey={database.chars.LocationToCharacterKey(
                            lk
                          )}
                          gender="F"
                        />
                      </Button>
                    )
                  })}
                </Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    disabled={disabled}
                    size="small"
                    color="success"
                    onClick={() => set({ excludedLocations: [] })}
                  >
                    {t('excludeLocationsUnlockAll')}
                  </Button>
                  <Button
                    disabled={disabled}
                    size="small"
                    color="error"
                    onClick={() => set({ excludedLocations: locations })}
                  >
                    {t('excludeLocationsLockAll')}
                  </Button>
                </Box>
              </>
            ) : (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('excludeLocationsNone')}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </CardThemed>
      <CardThemed bgt="light">
        <CardContent>
          <Stack spacing={1}>
            <Typography>
              <strong>
                {t('excludeArts', { count: artExclusion.length })}
              </strong>
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('excludeArtsDesc')}
            </Typography>
            {!!artExclusion.length && (
              <>
                <Button
                  disabled={disabled}
                  fullWidth
                  startIcon={
                    useExcludedArts ? (
                      <CheckBoxIcon />
                    ) : (
                      <CheckBoxOutlineBlankIcon />
                    )
                  }
                  color={useExcludedArts ? 'success' : 'secondary'}
                  onClick={() => set({ useExcludedArts: !useExcludedArts })}
                >
                  {t('useExcludedArts')}
                </Button>
                {artExclusion.map((id) => (
                  <Box key={id}>
                    <ArtifactCard artifactId={id} />
                    <ArtExclusionButton artifactId={id} />
                  </Box>
                ))}
                <Button
                  disabled={disabled}
                  size="small"
                  color="error"
                  onClick={() =>
                    set({ artExclusion: [], useExcludedArts: false })
                  }
                >
                  {t('excludeArtsClear')}
                </Button>
              </>
            )}
          </Stack>
        </CardContent>
      </CardThemed>
    </Stack>
  )
}

/** Exclude/include one artifact; used under generated-build cards and in
 * the modal list. Excluding clears the temporary use-excluded switch,
 * like the oracle, so the piece really leaves the next search. */
export function ArtExclusionButton({ artifactId }: { artifactId: string }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  if (!optConfigId) return null
  const excluded = optConfig.artExclusion.includes(artifactId)
  return (
    <Button
      fullWidth
      size="small"
      aria-pressed={excluded}
      color={excluded ? 'success' : 'error'}
      variant={excluded ? 'contained' : 'outlined'}
      onClick={() =>
        database.pandoOptConfigs.set(optConfigId, {
          artExclusion: toggleArr(optConfig.artExclusion, artifactId),
          useExcludedArts: false,
        })
      }
    >
      {excluded ? t('excludeArtInclude') : t('excludeArtExclude')}
    </Button>
  )
}
