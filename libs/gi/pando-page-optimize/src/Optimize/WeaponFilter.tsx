import { useBoolState } from '@genshin-optimizer/common/react-util'
import { CardThemed, ModalWrapper, SqBadge } from '@genshin-optimizer/common/ui'
import { stableArr, toggleArr } from '@genshin-optimizer/common/util'
import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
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
import { CharacterName } from '@genshin-optimizer/gi/ui'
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
  Tooltip,
  Typography,
} from '@mui/material'
import { Box } from '@mui/system'
import { Suspense, useContext, useMemo, useState } from 'react'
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
              <WeaponCondSelector weapons={weapons} disabled={disabled} />
            </Stack>
          </Suspense>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}

/** Owned weapons of one WeaponKey, stable-sorted: equipped by the
 * optimized character first, then level, ascension, refinement, id. */
export function sortOwnedWeapons(
  owned: ICachedWeapon[],
  equippedWeaponId?: string
): ICachedWeapon[] {
  return [...owned].sort(
    (a, b) =>
      Number(b.id === equippedWeaponId) - Number(a.id === equippedWeaponId) ||
      b.level - a.level ||
      b.ascension - a.ascension ||
      b.refinement - a.refinement ||
      a.id.localeCompare(b.id)
  )
}

/** Group toggle: all excluded -> include all of this key; otherwise
 * exclude every missing id of this key. Other keys untouched. */
export function toggleWeaponGroupExclusion(
  excluded: string[],
  owned: ICachedWeapon[]
): string[] {
  const ids = owned.map((w) => w.id)
  return ids.every((id) => excluded.includes(id))
    ? excluded.filter((id) => !ids.includes(id))
    : [...excluded, ...ids.filter((id) => !excluded.includes(id))]
}

export function WeaponExclusionHeader({
  count,
  disabled,
  onClear,
}: {
  count: number
  disabled?: boolean
  onClear: () => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      <Typography variant="body2">
        {t('excludeWeapons', { count })}
      </Typography>
      <Button
        size="small"
        disabled={disabled || count === 0}
        onClick={onClear}
      >
        {t('excludeWeaponsClear')}
      </Button>
    </Box>
  )
}

function WeaponCondSelector({
  weapons,
  disabled,
}: {
  weapons: ICachedWeapon[]
  disabled?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const { character } = useContext(CharacterContext)
  const allWeapons = useDataManagerValues(database.weapons)
  const pandoTeam = usePandoTeam(character.key)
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
  const ownedByKey = useMemo(() => {
    const map = new Map<WeaponKey, ICachedWeapon[]>()
    for (const w of allWeapons) {
      if (getWeaponStat(w.key).weaponType !== charWeaponType) continue
      const list = map.get(w.key) ?? []
      list.push(w)
      map.set(w.key, list)
    }
    for (const [key, list] of map)
      map.set(key, sortOwnedWeapons(list, character.equippedWeapon))
    return map
  }, [allWeapons, charWeaponType, character.equippedWeapon])
  const excluded = optConfig.weaponExclusion
  const setExclusion = (weaponExclusion: string[]) =>
    database.pandoOptConfigs.set(optConfigId, { weaponExclusion })
  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        <Typography variant="h6">{t('weaponCondConfig')}</Typography>
        <WeaponExclusionHeader
          count={excluded.filter((id) => allWeapons.some((w) => w.id === id)).length}
          disabled={disabled}
          onClear={() => setExclusion([])}
        />
      </Box>
      <Typography>{t('weaponCondMockHint')}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('excludeWeaponsDesc')}
      </Typography>
      <CharCalcMockCountProvider
        character={character}
        conditionals={conditionals}
        beta7350={pandoTeam?.beta7350 ?? true}
      >
        <MemberConditionalProvider member="0">
          <Grid container spacing={1} columns={{ xs: 1, md: 3, lg: 4 }}>
            {weaponKeys.map((d) => (
              <Grid key={d} size={1}>
                <WeaponCondCard
                  weaponKey={d}
                  count={weapons.filter((w) => w.key === d).length}
                  owned={ownedByKey.get(d) ?? []}
                  excluded={excluded}
                  disabled={disabled}
                  onExclusionChange={setExclusion}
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

const weaponLabel = (w: ICachedWeapon) => (
  <>
    {`${w.level}/${[20, 40, 50, 60, 70, 80, 90][w.ascension] ?? 90} R${w.refinement}`}
    {w.location ? (
      <>
        {' · '}
        <CharacterName characterKey={w.location === 'Traveler' ? 'TravelerAnemo' : w.location} gender="F" />
      </>
    ) : null}
  </>
)

/** Per-copy exclusion controls inside one WeaponCondCard. Excluded ids
 * are dropped from solver candidates while optWeapon is on. */
export function WeaponExclusionControls({
  owned,
  excluded,
  disabled,
  onExclusionChange,
}: {
  owned: ICachedWeapon[]
  excluded: string[]
  disabled?: boolean
  onExclusionChange: (next: string[]) => void
}) {
  const { t } = useTranslation('page_optimize')
  const [expanded, setExpanded] = useState(false)
  if (!owned.length) return null
  const excludedCount = owned.filter((w) => excluded.includes(w.id)).length
  if (owned.length === 1) {
    const w = owned[0]!
    const isExcluded = excluded.includes(w.id)
    const button = (
      <Button
        size="small"
        fullWidth
        disabled={disabled}
        aria-pressed={isExcluded}
        variant={isExcluded ? 'contained' : 'outlined'}
        color={isExcluded ? 'error' : 'inherit'}
        onClick={() => onExclusionChange(toggleArr(excluded, w.id))}
        sx={{ textTransform: 'none' }}
      >
        {weaponLabel(w)} ·{' '}
        {isExcluded ? t('excludeWeaponExcluded') : t('excludeWeapon')}
      </Button>
    )
    return w.location ? (
      <Tooltip title={<CharacterName characterKey={w.location === 'Traveler' ? 'TravelerAnemo' : w.location} gender="F" />}>
        <span>{button}</span>
      </Tooltip>
    ) : (
      button
    )
  }
  const visible = expanded ? owned : owned.slice(0, 4)
  return (
    <Stack spacing={0.5}>
      <Button
        size="small"
        fullWidth
        disabled={disabled}
        aria-pressed={excludedCount === owned.length ? true : excludedCount ? 'mixed' : false}
        variant={excludedCount ? 'contained' : 'outlined'}
        color={excludedCount ? 'error' : 'inherit'}
        onClick={() =>
          onExclusionChange(toggleWeaponGroupExclusion(excluded, owned))
        }
        sx={{ textTransform: 'none' }}
      >
        {excludedCount === owned.length ? t('excludeWeaponGroupExcluded') : t('excludeWeaponGroup')} {excludedCount}/{owned.length}
      </Button>
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {visible.map((w) => {
          const isExcluded = excluded.includes(w.id)
          const chip = (
            <Button
              size="small"
              disabled={disabled}
              aria-pressed={isExcluded}
              variant={isExcluded ? 'contained' : 'outlined'}
              color={isExcluded ? 'error' : 'inherit'}
              onClick={() => onExclusionChange(toggleArr(excluded, w.id))}
              sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
            >
              {weaponLabel(w)}
            </Button>
          )
          return w.location ? (
            <Tooltip key={w.id} title={<CharacterName characterKey={w.location === 'Traveler' ? 'TravelerAnemo' : w.location} gender="F" />}>
              <span>{chip}</span>
            </Tooltip>
          ) : (
            <Box key={w.id}>{chip}</Box>
          )
        })}
        {owned.length > 4 && (
          <Button
            size="small"
            disabled={disabled}
            onClick={() => setExpanded(!expanded)}
            sx={{ textTransform: 'none', minWidth: 0, px: 1 }}
          >
            {expanded
              ? t('excludeWeaponShowLess')
              : t('excludeWeaponShowMore', { count: owned.length - 4 })}
          </Button>
        )}
      </Box>
    </Stack>
  )
}

function WeaponCondCard({
  weaponKey,
  count,
  owned,
  excluded,
  disabled,
  onExclusionChange,
}: {
  weaponKey: WeaponKey
  count: number
  owned: ICachedWeapon[]
  excluded: string[]
  disabled?: boolean
  onExclusionChange: (next: string[]) => void
}) {
  const weapon = useMemo(() => getMockWeapon(weaponKey), [weaponKey])
  const allExcluded =
    owned.length > 0 && owned.every((w) => excluded.includes(w.id))
  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        border: allExcluded ? '1px solid' : '1px solid transparent',
        borderColor: allExcluded ? 'error.main' : 'transparent',
        borderRadius: 1,
      }}
    >
      <Box sx={{ flexGrow: 1, opacity: allExcluded ? 0.65 : 1 }}>
        <WeaponSheetDisplay
          weapon={weapon}
          headerAction={
            <SqBadge color={count ? 'primary' : 'secondary'}>{count}</SqBadge>
          }
          fade={!count && !allExcluded}
        />
      </Box>
      {!!owned.length && (
        <Box sx={{ p: 1, pt: 0 }}>
          <WeaponExclusionControls
            owned={owned}
            excluded={excluded}
            disabled={disabled}
            onExclusionChange={onExclusionChange}
          />
        </Box>
      )}
    </Box>
  )
}
