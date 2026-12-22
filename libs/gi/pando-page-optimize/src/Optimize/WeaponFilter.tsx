import { useBoolState } from '@genshin-optimizer/common/react-util'
import { CardThemed, ModalWrapper, SqBadge } from '@genshin-optimizer/common/ui'
import { stableArr, toggleArr } from '@genshin-optimizer/common/util'
import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { WeaponCardPico } from '@genshin-optimizer/gi/ui'
import type { WeaponKey } from '@genshin-optimizer/gi/consts'
import { allWeaponKeys } from '@genshin-optimizer/gi/consts'
import type {
  ICachedWeapon,
  PandoTeamConditional,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigContext,
  useDatabase,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import {
  CharCalcMockCountProvider,
  pandoCardSx,
  WeaponSheetDisplay,
} from '@genshin-optimizer/gi/formula-ui'
import { getCharStat, getWeaponStat } from '@genshin-optimizer/gi/stats'
import CheckBoxIcon from '@mui/icons-material/CheckBox'
import CheckBoxOutlineBlankIcon from '@mui/icons-material/CheckBoxOutlineBlank'
import CloseIcon from '@mui/icons-material/Close'
import {
  Button,
  CardContent,
  CardHeader,
  Divider,
  Grid,
  IconButton,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material'
import { Box } from '@mui/system'
import { Suspense, useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MemberConditionalProvider } from '../MemberConditionals'
import { WeaponLevelFilter } from './WeaponLevelFilter'

export function WeaponFilter({
  weapons,
  disabled,
}: {
  weapons: ICachedWeapon[]
  disabled?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const [show, onOpen, onClose] = useBoolState()
  return (
    <CardThemed bgt="light" sx={pandoCardSx}>
      <CardContent>
        <Stack spacing={1}>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Box
              sx={{ display: 'flex', gap: 1, justifyContent: 'space-between' }}
            >
              {t('weaponFilter')}:{' '}
              <SqBadge color={weapons.length ? 'primary' : 'error'}>
                {weapons.length}
              </SqBadge>
            </Box>
            <Button
              sx={{ flexGrow: 1 }}
              startIcon={
                optConfig.optWeapon ? (
                  <CheckBoxIcon />
                ) : (
                  <CheckBoxOutlineBlankIcon />
                )
              }
              color={optConfig.optWeapon ? 'success' : 'secondary'}
              onClick={() =>
                database.pandoOptConfigs.set(optConfigId, {
                  optWeapon: !optConfig.optWeapon,
                })
              }
            >
              {t('optimizeWeapon')}
            </Button>
          </Box>
          <WeaponFilterModal
            show={show}
            onClose={onClose}
            disabled={disabled}
            weapons={weapons}
          />
          <Button
            color="info"
            fullWidth
            onClick={onOpen}
            disabled={disabled || !optConfig.optWeapon}
          >
            {t('weaponFilterConfig')}
          </Button>
        </Stack>
      </CardContent>
    </CardThemed>
  )
}

function WeaponFilterModal({
  weapons,
  show,
  onClose,
  disabled,
}: {
  weapons: ICachedWeapon[]
  show: boolean
  onClose: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  return (
    <ModalWrapper open={show} onClose={onClose}>
      <CardThemed>
        <CardHeader
          title={t('weaponFilter')}
          action={
            <IconButton onClick={onClose}>
              <CloseIcon />
            </IconButton>
          }
        />
        <Divider />
        <CardContent>
          <Suspense fallback={<Skeleton width="100%" height={'500px'} />}>
            <Stack spacing={1}>
              <WeaponLevelFilter disabled={disabled} />
              <Button
                disabled={disabled}
                onClick={() =>
                  database.pandoOptConfigs.set(optConfigId, {
                    useEquippedWeapon: !optConfig.useEquippedWeapon,
                  })
                }
                color={optConfig.useEquippedWeapon ? 'success' : 'secondary'}
              >
                {t('useEquippedWeapon')}
              </Button>
              <WeaponExclusionSelector disabled={disabled} />
              <WeaponCondSelector weapons={weapons} />
            </Stack>
          </Suspense>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}

function WeaponCondSelector({ weapons }: { weapons: ICachedWeapon[] }) {
  const { t } = useTranslation('page_optimize')
  const { character } = useContext(CharacterContext)
  const pandoTeam = usePandoTeam(character.key)
  // Main-character config only (M1a): teammate equipment ticks live on the
  // teammate cards and must not appear here or in the mock calc.
  const conditionals = (
    pandoTeam?.conditionals ?? stableArr<PandoTeamConditional>()
  ).filter(({ src }) => src === '0')
  const charWeaponType = getCharStat(character.key).weaponType
  const weaponKeys = useMemo(
    () =>
      allWeaponKeys.filter(
        (key) => getWeaponStat(key).weaponType === charWeaponType
      ),
    [charWeaponType]
  )
  return (
    <Box>
      <Typography variant="h6">{t('weaponCondConfig')}</Typography>
      <Typography>{t('weaponCondMockHint')}</Typography>
      <CharCalcMockCountProvider
        character={character}
        conditionals={conditionals}
        beta7350={pandoTeam?.beta7350 ?? true}
      >
        <MemberConditionalProvider member="0">
          <Grid container spacing={1} columns={{ xs: 2, md: 3, lg: 4 }}>
            {weaponKeys.map((d) => (
              <Grid key={d} size={1}>
                <WeaponCondCard
                  weaponKey={d}
                  count={weapons.filter((w) => w.key === d).length}
                />
              </Grid>
            ))}
          </Grid>
        </MemberConditionalProvider>
      </CharCalcMockCountProvider>
    </Box>
  )
}

function getMockWeapon(key: WeaponKey) {
  return {
    key,
    level: 90,
    ascension: 6 as const,
    refinement: 1 as const,
    location: '' as const,
    lock: false,
  }
}

function WeaponCondCard({
  weaponKey,
  count,
}: {
  weaponKey: WeaponKey
  count: number
}) {
  const weapon = useMemo(() => getMockWeapon(weaponKey), [weaponKey])
  return (
    <WeaponSheetDisplay
      weapon={weapon}
      headerAction={
        <SqBadge color={count ? 'primary' : 'secondary'}>{count}</SqBadge>
      }
      fade={!count}
    />
  )
}


/** Per-weapon exclusion (like artExclusion): owned weapons of this
 * character's type, tap to exclude/include. Excluded ids are dropped
 * from solver candidates while optWeapon is on; excluding the equipped
 * weapon is fine (Generate just picks another), excluding all leaves
 * 0 candidates and Generate disables. */
function WeaponExclusionSelector({ disabled }: { disabled?: boolean }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const { character } = useContext(CharacterContext)
  const allWeapons = useDataManagerValues(database.weapons)
  const charWeaponType = getCharStat(character.key).weaponType
  const owned = useMemo(
    () =>
      allWeapons.filter(
        (w) => getWeaponStat(w.key).weaponType === charWeaponType
      ),
    [allWeapons, charWeaponType]
  )
  const excluded = optConfig.weaponExclusion
  return (
    <Box>
      <Typography variant="h6">
        {t('excludeWeapons', { count: excluded.length })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('excludeWeaponsDesc')}
      </Typography>
      <Grid container spacing={1} columns={{ xs: 2, md: 3, lg: 4 }}>
        {owned.map((w) => {
          const isExcluded = excluded.includes(w.id)
          return (
            <Grid key={w.id} size={1}>
              <Button
                fullWidth
                disabled={disabled}
                aria-pressed={isExcluded}
                variant={isExcluded ? 'contained' : 'outlined'}
                color={isExcluded ? 'error' : 'inherit'}
                onClick={() =>
                  database.pandoOptConfigs.set(optConfigId, {
                    weaponExclusion: toggleArr(excluded, w.id),
                  })
                }
                sx={{ opacity: isExcluded ? 0.65 : 1, textTransform: 'none' }}
              >
                <WeaponCardPico weaponId={w.id} />
              </Button>
            </Grid>
          )
        })}
      </Grid>
    </Box>
  )
}
