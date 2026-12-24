import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CardThemed } from '@genshin-optimizer/common/ui'
import { filterFunction } from '@genshin-optimizer/common/util'
import type { SubstatKey } from '@genshin-optimizer/gi/consts'
import { useDatabase, useDisplayArtifact } from '@genshin-optimizer/gi/db-ui'
import type { FilterOption } from '@genshin-optimizer/gi/schema'
import {
  ArtifactCard,
  ArtifactFilterDisplay,
  QuickCreateArtifactSet,
  ArtifactEditorSlim,
} from '@genshin-optimizer/gi/ui'
import { artifactFilterConfigs } from '@genshin-optimizer/gi/util'
import AddIcon from '@mui/icons-material/Add'
import ReplayIcon from '@mui/icons-material/Replay'
import {
  Alert,
  Box,
  Button,
  CardContent,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  Skeleton,
  Typography,
} from '@mui/material'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PandoArtifactSortKey } from './logic'
import { pandoArtifactSortKeys, sortArtifacts } from './logic'

/**
 * M3b /artifacts (Pando). Reuses the sheets-free shared pieces —
 * `ArtifactFilterDisplay` (set/slot/main/sub/rarity/level/lock/
 * equipped-inventory-location/RV/lines/exclusion), `ArtifactCard`
 * (local assets; beta-set icons are the pre-existing gen remote URLs),
 * `QuickCreateArtifactSet` — with the legacy OCR editor replaced by
 * `ArtifactEditorSlim`, a port of that same add/edit dialog minus
 * OCR (see its header). Filter state is the db `displayArtifact` Zod
 * entry, so it persists and old saves keep working. Rendering is
 * paginated (24/page) so 500-2000 artifact inventories stay light.
 * Every mutation goes through `gi/db`, so /optimize sees it at once
 * and its build signature marks generated builds stale.
 */
const perPage = 24
const columns = { xs: 1, sm: 2, md: 3, lg: 3, xl: 4 }

export default function PageArtifacts() {
  const { t } = useTranslation(['artifact', 'ui'])
  const database = useDatabase()
  const { filterOption, effFilter } = useDisplayArtifact()
  const allArts = useDataManagerValues(database.arts)
  const optConfigs = useDataManagerValues(database.pandoOptConfigs)
  const [sortKey, setSortKey] = useState<PandoArtifactSortKey>('rarity')
  const [ascending, setAscending] = useState(false)
  const [page, setPage] = useState(1)
  const [editId, setEditId] = useState<string | undefined>()
  const [quick, setQuick] = useState(false)

  const excludedIds = useMemo(
    () => [...new Set(optConfigs.flatMap((c) => c.artExclusion))],
    [optConfigs]
  )
  const effFilterSet = useMemo(
    () => new Set(effFilter) as Set<SubstatKey>,
    [effFilter]
  )
  const filtered = useMemo(() => {
    const configs = artifactFilterConfigs({ effFilterSet, excludedIds })
    return sortArtifacts(
      allArts.filter(filterFunction(filterOption, configs)),
      sortKey,
      ascending
    )
  }, [allArts, filterOption, effFilterSet, excludedIds, sortKey, ascending])

  const filterJson = JSON.stringify(filterOption)
  useEffect(() => setPage(1), [filterJson, sortKey, ascending])
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage))
  const shown = filtered.slice((page - 1) * perPage, page * perPage)

  const dispatch = useCallback(
    (option: Partial<FilterOption>) =>
      database.displayArtifact.set({
        filterOption: { ...filterOption, ...option },
      }),
    [database, filterOption]
  )
  const remove = (id: string) => {
    const art = database.arts.get(id)
    if (!art) return
    if (art.lock) return alert(t('artifact:cantDeleteLock'))
    if (
      window.confirm(
        t(
          art.location
            ? 'artifact:pando.confirmDeleteEquipped'
            : 'artifact:pando.confirmDelete'
        )
      )
    )
      database.arts.remove(id)
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, my: 1 }}>
      <ArtifactEditorSlim
        artifactId={editId}
        onClose={() => setEditId(undefined)}
        allowEmpty
      />
      <QuickCreateArtifactSet open={quick} onClose={() => setQuick(false)} />
      {/* Same order/emphasis as the legacy page: add-single first
          (grow), then quick-create-set. */}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button
          color="info"
          variant="contained"
          size="large"
          startIcon={<AddIcon />}
          onClick={() => setEditId('new')}
          sx={{ flexGrow: 1 }}
        >
          {t('artifact:addNew')}
        </Button>
        <Button
          color="success"
          variant="contained"
          size="large"
          startIcon={<AddIcon />}
          onClick={() => setQuick(true)}
          sx={{ flexGrow: 1 }}
        >
          {t('artifact:quickCreate.button')}
        </Button>
      </Box>
      <CardThemed>
        <CardContent>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="h6">{t('artifact:artifactFilter')}</Typography>
            <Typography>
              <strong>{filtered.length}</strong> / {allArts.length}
            </Typography>
            <Button
              size="small"
              color="error"
              startIcon={<ReplayIcon />}
              onClick={() => database.displayArtifact.set({ action: 'reset' })}
              sx={{ ml: 'auto' }}
            >
              {t('ui:reset')}
            </Button>
          </Box>
          <Typography variant="caption">
            {t('artifact:pando.excludedNote')}
          </Typography>
          <Suspense fallback={<Skeleton variant="rectangular" height={300} />}>
            <ArtifactFilterDisplay
              filterOption={filterOption}
              filterOptionDispatch={dispatch}
              filteredIds={filtered.map((a) => a.id)}
              enableExclusionFilter
              excludedIds={excludedIds}
            />
          </Suspense>
        </CardContent>
      </CardThemed>
      <Box
        sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel>{t('ui:sortBy')}</InputLabel>
          <Select
            label={t('ui:sortBy')}
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as PandoArtifactSortKey)}
          >
            {pandoArtifactSortKeys.map((k) => (
              <MenuItem key={k} value={k}>
                {t(`artifact:pando.sort.${k}`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button color="secondary" onClick={() => setAscending((a) => !a)}>
          {t(ascending ? 'ui:ascending' : 'ui:descending')}
        </Button>
        <Typography variant="body2">
          {t('artifact:pando.perPage', { n: perPage })}
        </Typography>
        <Pagination
          count={pageCount}
          page={Math.min(page, pageCount)}
          onChange={(_, p) => setPage(p)}
          sx={{ ml: 'auto' }}
        />
      </Box>
      {!filtered.length && (
        <Alert severity="info">{t('artifact:pando.empty')}</Alert>
      )}
      <Suspense fallback={<Skeleton variant="rectangular" height={600} />}>
        <Grid container spacing={1} columns={columns}>
          {shown.map((art) => (
            <Grid key={art.id} size={1}>
              <ArtifactCard
                artifactId={art.id}
                effFilter={effFilterSet}
                excluded={excludedIds.includes(art.id)}
                onDelete={() => remove(art.id)}
                onEdit={() => setEditId(art.id)}
                setLocation={(location) =>
                  database.arts.set(art.id, { location })
                }
                onLockToggle={() =>
                  database.arts.set(art.id, ({ lock }) => ({ lock: !lock }))
                }
              />
            </Grid>
          ))}
        </Grid>
      </Suspense>
      <Pagination
        count={pageCount}
        page={Math.min(page, pageCount)}
        onChange={(_, p) => setPage(p)}
        sx={{ alignSelf: 'center' }}
      />
    </Box>
  )
}
