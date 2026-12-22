import { ImgIcon, SqBadge } from '@genshin-optimizer/common/ui'
import { toggleInArr } from '@genshin-optimizer/common/util'
import { artifactDefIcon } from '@genshin-optimizer/gi/assets'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSetKeys,
  allArtifactSlotKeys,
} from '@genshin-optimizer/gi/consts'
import type {
  ArtSetExclusion,
  ArtSetExclusionKey,
  ICachedArtifact,
} from '@genshin-optimizer/gi/db'
import {
  allArtifactSetExclusionKeys,
  setFilterConfigOf,
} from '@genshin-optimizer/gi/db'
import { PandoOptConfigContext, useDatabase } from '@genshin-optimizer/gi/db-ui'
import {
  isSetFilterEmpty,
  setFilterSummary,
} from '@genshin-optimizer/gi/pando-solver'
import { SlotIcon } from '@genshin-optimizer/gi/svgicons'
import { ArtifactSetName } from '@genshin-optimizer/gi/ui'
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

type ArtsBySlot = Record<ArtifactSlotKey, ICachedArtifact[]>

/**
 * M4b set filter UI, one source of truth: the per-member opt config
 * fields (`allow4pc`/`allow2pc2pc`/`allowRainbow`, `artSetExclusion`,
 * `setFilter2`/`setFilter4` pin lists, `requiredArtSet`), derived through
 * `setFilterConfigOf` + the solver's `setFilterSummary` /
 * `isSetFilterEmpty` -- the same derivation Generate runs, so the badges
 * and the empty warning can never disagree with the solver. No
 * `libs/gi/sheets`: set names from localization, icons from Pando assets.
 *
 * `SetFilterQuick` lives on the artifact filter card (mode toggles +
 * badges for whatever is active + the empty warning); `ArtSetFilter` is
 * the detail list inside the filter modal (search, per-set ban/pin,
 * reset).
 */
export function SetFilterQuick({ artsBySlot }: { artsBySlot: ArtsBySlot }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const setFilter = useMemo(() => setFilterConfigOf(optConfig), [optConfig])
  const summary = setFilterSummary(setFilter)
  // 0 solver groups for the inventory at hand: Generate is already
  // disabled (`cfg` null); say why here instead of a silent grey button.
  // Only meaningful once every slot has candidates -- an empty slot has
  // its own warning on the card.
  const empty = useMemo(
    () =>
      summary.empty ||
      (allArtifactSlotKeys.every((slot) => artsBySlot[slot].length) &&
        isSetFilterEmpty(artsBySlot, setFilter)),
    [artsBySlot, setFilter, summary.empty]
  )
  const excludedCount = Object.keys(optConfig.artSetExclusion).length
  // Pinning a 4pc set overrides modes/bans in the solver. Dim + disable
  // them here so 2+2+1 does not look effective, but never write the
  // saved allow*/exclusion values: unpinning restores them as-is.
  const pinned = !!optConfig.requiredArtSet
  const modes = [
    {
      key: '4pc',
      label: t('setMode4pc'),
      active: optConfig.allow4pc,
      toggle: () =>
        database.pandoOptConfigs.set(optConfigId, {
          allow4pc: !optConfig.allow4pc,
        }),
    },
    {
      key: '2pc2pc',
      label: t('setMode2pc2pc'),
      active: optConfig.allow2pc2pc,
      toggle: () =>
        database.pandoOptConfigs.set(optConfigId, {
          allow2pc2pc: !optConfig.allow2pc2pc,
        }),
    },
    {
      key: 'rainbow',
      label: t('setModeRainbow'),
      active: optConfig.allowRainbow,
      toggle: () =>
        database.pandoOptConfigs.set(optConfigId, {
          allowRainbow: !optConfig.allowRainbow,
        }),
    },
  ] as const
  return (
    <Stack spacing={1} data-testid="setFilterQuick">
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {modes.map(({ key, label, active, toggle }) => (
          <Tooltip key={key} title={pinned ? t('setModeOverriddenByPin') : ''}>
            <span style={{ display: 'flex', flexGrow: 1 }}>
              <Button
                data-testid={`setMode-${key}`}
                data-overridden={pinned || undefined}
                aria-pressed={active}
                disabled={pinned}
                variant={active ? 'contained' : 'outlined'}
                color={active ? 'success' : 'secondary'}
                size="small"
                onClick={toggle}
                sx={{ flexGrow: 1, ...(pinned && { opacity: 0.55 }) }}
              >
                {label}
              </Button>
            </span>
          </Tooltip>
        ))}
      </Box>
      {pinned && (
        <Typography
          variant="caption"
          data-testid="setModePinnedNote"
          sx={{ color: 'text.secondary' }}
        >
          {t('setModeOverriddenByPin')}
        </Typography>
      )}
      {(optConfig.requiredArtSet ||
        excludedCount > 0 ||
        optConfig.setFilter2.length > 0 ||
        optConfig.setFilter4.length > 0) && (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          {optConfig.requiredArtSet && (
            <Chip
              size="small"
              color="primary"
              data-testid="setPinnedBadge"
              label={
                <>
                  {t('setPinnedBadge')}:{' '}
                  <ArtifactSetName setKey={optConfig.requiredArtSet} />
                </>
              }
            />
          )}
          {excludedCount > 0 && (
            <Chip
              size="small"
              color="error"
              sx={pinned ? { opacity: 0.55 } : undefined}
              data-testid="setExcludedBadge"
              label={t('setExcludedBadge', { count: excludedCount })}
            />
          )}
          {optConfig.setFilter2.length > 0 && (
            <Chip
              size="small"
              sx={pinned ? { opacity: 0.55 } : undefined}
              data-testid="setOnly2Badge"
              label={t('setOnly2Badge', { count: optConfig.setFilter2.length })}
            />
          )}
          {optConfig.setFilter4.length > 0 && (
            <Chip
              size="small"
              sx={pinned ? { opacity: 0.55 } : undefined}
              data-testid="setOnly4Badge"
              label={t('setOnly4Badge', { count: optConfig.setFilter4.length })}
            />
          )}
        </Box>
      )}
      {empty && (
        <Alert severity="warning" data-testid="setFilterEmpty">
          {t('setFilterEmpty')}
        </Alert>
      )}
    </Stack>
  )
}

export function ArtSetFilter({
  artsBySlot,
  disabled,
}: {
  artsBySlot: ArtsBySlot
  disabled?: boolean
}) {
  const { t, i18n } = useTranslation([
    'page_optimize',
    'artifactNames_gen',
    'artifact',
  ])
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  const [search, setSearch] = useState('')
  const [showAllSets, setShowAllSets] = useState(false)
  // Search matches the set name in vi/en/chs at once (plus the internal
  // key), diacritic-folded, whatever the UI language is. Locale bundles
  // are the app's own local files, loaded on demand for this modal.
  const [namesLoaded, setNamesLoaded] = useState(0)
  useEffect(() => {
    let alive = true
    i18n
      .loadLanguages(['vi', 'en', 'chs'])
      .then(() => alive && setNamesLoaded((n) => n + 1))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [i18n])

  const artSetBySlot = useMemo(() => {
    const counts = new Map<ArtifactSetKey, Record<ArtifactSlotKey, number>>()
    for (const setKey of allArtifactSetKeys)
      counts.set(
        setKey,
        Object.fromEntries(
          allArtifactSlotKeys.map((slot) => [slot, 0])
        ) as Record<ArtifactSlotKey, number>
      )
    for (const arts of Object.values(artsBySlot))
      for (const { setKey, slotKey } of arts) counts.get(setKey)![slotKey]++
    return counts
  }, [artsBySlot])

  const referenced = useMemo(
    () =>
      new Set<string>([
        ...optConfig.setFilter2,
        ...optConfig.setFilter4,
        ...Object.keys(optConfig.artSetExclusion),
        ...(optConfig.requiredArtSet ? [optConfig.requiredArtSet] : []),
      ]),
    [optConfig]
  )
  const visibleSetKeys = useMemo(() => {
    void namesLoaded
    const fold = (text: string) =>
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/đ/g, 'd')
    const query = fold(search.trim())
    return allArtifactSetKeys.filter((setKey) => {
      // An explicit search looks through every set, owned or not;
      // the owned/referenced gate only shapes the unsearched list.
      if (
        !query &&
        !showAllSets &&
        !referenced.has(setKey) &&
        !Object.values(artSetBySlot.get(setKey)!).some((count) => count > 0)
      )
        return false
      if (!query) return true
      const fields = [
        setKey,
        setKey.replace(/([a-z])([A-Z])/g, '$1 $2'),
        t(`artifactNames_gen:${setKey}`),
      ]
      for (const lng of ['vi', 'en', 'chs'] as const) {
        const name = i18n.getResource(lng, 'artifactNames_gen', setKey)
        if (typeof name === 'string') fields.push(name)
      }
      return fields.some((field) => fold(field).includes(query))
    })
  }, [artSetBySlot, i18n, namesLoaded, referenced, search, showAllSets, t])

  const set = (patch: Parameters<typeof database.pandoOptConfigs.set>[1]) =>
    database.pandoOptConfigs.set(optConfigId, patch)

  // Ban/pin are mutually exclusive per piece count in the UI (the solver
  // would merge them, but a set that is both "only these" and banned is
  // never what the click meant): turning one on clears the other.
  const toggleBan = (setKey: ArtifactSetKey, num: 2 | 4) => {
    const key = setKey as ArtSetExclusionKey
    const entry = optConfig.artSetExclusion[key] ?? []
    const artSetExclusion: ArtSetExclusion = { ...optConfig.artSetExclusion }
    if (entry.includes(num)) {
      const next = entry.filter((n) => n !== num)
      if (next.length) artSetExclusion[key] = next
      else delete artSetExclusion[key]
      set({ artSetExclusion })
    } else {
      artSetExclusion[key] = [...entry, num].sort() as (2 | 4)[]
      set({
        artSetExclusion,
        ...(num === 2
          ? { setFilter2: optConfig.setFilter2.filter((k) => k !== setKey) }
          : { setFilter4: optConfig.setFilter4.filter((k) => k !== setKey) }),
      })
    }
  }
  const toggleOnly = (setKey: ArtifactSetKey, num: 2 | 4) => {
    const list = num === 2 ? optConfig.setFilter2 : optConfig.setFilter4
    const next = toggleInArr([...list], setKey)
    if (!next.includes(setKey)) {
      set(num === 2 ? { setFilter2: next } : { setFilter4: next })
      return
    }
    const key = setKey as ArtSetExclusionKey
    const entry = (optConfig.artSetExclusion[key] ?? []).filter(
      (n) => n !== num
    )
    const artSetExclusion: ArtSetExclusion = { ...optConfig.artSetExclusion }
    if (entry.length) artSetExclusion[key] = entry
    else delete artSetExclusion[key]
    set({
      artSetExclusion,
      ...(num === 2 ? { setFilter2: next } : { setFilter4: next }),
    })
  }
  const reset = () =>
    set({
      allow4pc: true,
      allow2pc2pc: false,
      allowRainbow: false,
      artSetExclusion: {},
      setFilter2: [],
      setFilter4: [],
      requiredArtSet: undefined,
    })

  return (
    <Stack spacing={1} data-testid="setFilterDetail">
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <Typography variant="h6" sx={{ flexGrow: 1 }}>
          {t('page_optimize:artSetConfig')}
        </Typography>
        <Button
          data-testid="setFilterReset"
          disabled={disabled}
          onClick={reset}
        >
          {t('page_optimize:setFilterReset')}
        </Button>
        <Button onClick={() => setShowAllSets((v) => !v)}>
          {showAllSets
            ? t('page_optimize:showRelevantSets')
            : t('page_optimize:showAllSets')}
        </Button>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('page_optimize:setFilterLegend')}
      </Typography>
      <TextField
        size="small"
        fullWidth
        data-testid="setFilterSearch"
        label={t('page_optimize:setFilterSearch')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!visibleSetKeys.length && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('page_optimize:setFilterNoResults')}
        </Typography>
      )}
      {visibleSetKeys.map((setKey) => {
        const entry =
          optConfig.artSetExclusion[setKey as ArtSetExclusionKey] ?? []
        // The 1-piece Prayers sets have no exclusion key (legacy
        // semantics): ban chips disable, pin/only still apply.
        const bannable = allArtifactSetExclusionKeys.includes(
          setKey as ArtSetExclusionKey
        )
        const pinned = optConfig.requiredArtSet === setKey
        const pinActive = !!optConfig.requiredArtSet
        const chips = [
          {
            id: 'ban2',
            label: t('page_optimize:setBan2'),
            active: entry.includes(2),
            color: 'error' as const,
            disabled: disabled || !bannable || pinActive,
            onClick: () => toggleBan(setKey, 2),
          },
          {
            id: 'ban4',
            label: t('page_optimize:setBan4'),
            active: entry.includes(4),
            color: 'error' as const,
            disabled: disabled || !bannable || pinActive,
            onClick: () => toggleBan(setKey, 4),
          },
          {
            id: 'only2',
            label: t('page_optimize:setOnly2'),
            active: optConfig.setFilter2.includes(setKey),
            color: 'success' as const,
            disabled: disabled || pinActive,
            onClick: () => toggleOnly(setKey, 2),
          },
          {
            id: 'only4',
            label: t('page_optimize:setOnly4'),
            active: optConfig.setFilter4.includes(setKey),
            color: 'success' as const,
            disabled: disabled || pinActive,
            onClick: () => toggleOnly(setKey, 4),
          },
          {
            id: 'pin4',
            label: t('page_optimize:setPin4'),
            active: pinned,
            color: 'primary' as const,
            disabled,
            onClick: () => set({ requiredArtSet: pinned ? undefined : setKey }),
          },
        ]
        return (
          <Box
            key={setKey}
            data-testid={`setRow-${setKey}`}
            sx={{
              display: 'flex',
              gap: 1,
              alignItems: 'center',
              flexWrap: 'wrap',
            }}
          >
            <ImgIcon src={artifactDefIcon(setKey)} size={2} />
            <Box sx={{ flexGrow: 1, minWidth: 140 }}>
              <Typography variant="body2">
                <ArtifactSetName setKey={setKey} />
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                {allArtifactSlotKeys.map((slotKey) => (
                  <SqBadge
                    key={slotKey}
                    title={t(`artifact:slotName.${slotKey}`)}
                    aria-label={`${t(`artifact:slotName.${slotKey}`)}: ${
                      artSetBySlot.get(setKey)![slotKey]
                    }`}
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.25,
                    }}
                    color={
                      artSetBySlot.get(setKey)![slotKey]
                        ? 'primary'
                        : 'secondary'
                    }
                  >
                    <SlotIcon
                      slotKey={slotKey}
                      iconProps={{ sx: { fontSize: 14 } }}
                    />
                    {artSetBySlot.get(setKey)![slotKey]}
                  </SqBadge>
                ))}
              </Box>
            </Box>
            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
              {chips.map(
                ({ id, label, active, color, disabled: d, onClick }) => (
                  <Chip
                    key={id}
                    data-testid={`${id}-${setKey}`}
                    aria-pressed={active}
                    label={label}
                    size="small"
                    color={active ? color : 'default'}
                    variant={active ? 'filled' : 'outlined'}
                    disabled={d}
                    onClick={onClick}
                  />
                )
              )}
            </Box>
          </Box>
        )
      })}
    </Stack>
  )
}
