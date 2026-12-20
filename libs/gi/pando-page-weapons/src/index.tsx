import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CardThemed } from '@genshin-optimizer/common/ui'
import { catTotal } from '@genshin-optimizer/common/util'
import type { RarityKey, WeaponTypeKey } from '@genshin-optimizer/gi/consts'
import { allRarityKeys, allWeaponTypeKeys } from '@genshin-optimizer/gi/consts'
import { initialWeapon } from '@genshin-optimizer/gi/db'
import { useDatabase } from '@genshin-optimizer/gi/db-ui'
import { getWeaponStat } from '@genshin-optimizer/gi/stats'
import {
  WeaponCard,
  WeaponEditorBase,
  WeaponRarityToggle,
  WeaponSelectionModal,
  WeaponToggle,
} from '@genshin-optimizer/gi/ui'
import AddIcon from '@mui/icons-material/Add'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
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
  TextField,
  Typography,
} from '@mui/material'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  PandoWeaponSortKey,
  WeaponEquipFilter,
  WeaponLockFilter,
} from './logic'
import { filterWeapons, pandoWeaponSortKeys, sortWeapons } from './logic'
import { useNameFields } from './useNameFields'

/**
 * M3c /weapons (Pando). `WeaponEditor` (legacy) imports
 * `libs/gi/sheets` for the WR passive document, so this page uses the
 * sheets-free split already in gi/ui: `WeaponCard` (local art via the
 * beta7350 overlay in gi/assets — beta polearms never hit
 * api.lunaris.moe; type/rarity/level-ascension/R1-R5/base+sub stat/
 * one-tap lock/holder), `WeaponEditorBase`, and the catalog
 * `WeaponSelectionModal` (type/rarity/name filter, beta included).
 * Holder changes go through `gi/db`, whose weapon manager only offers
 * same-type characters here and swaps the displaced weapon back to the
 * previous holder (or inventory), so no weapon is lost and a character
 * is never left weaponless. Paginated 24/page like /artifacts.
 */
const perPage = 24
const columns = { xs: 1, sm: 2, md: 3, lg: 3, xl: 4 }

export default function PageWeapons() {
  const { t } = useTranslation(['page_weapon', 'ui'])
  const database = useDatabase()
  const allWeapons = useDataManagerValues(database.weapons)
  const { nameFields, displayName } = useNameFields('weaponNames_gen')
  const [types, setTypes] = useState<WeaponTypeKey[]>([...allWeaponTypeKeys])
  const [rarities, setRarities] = useState<RarityKey[]>([...allRarityKeys])
  const [lock, setLock] = useState<WeaponLockFilter>('all')
  const [equipped, setEquipped] = useState<WeaponEquipFilter>('all')
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<PandoWeaponSortKey>('rarity')
  const [ascending, setAscending] = useState(false)
  const [page, setPage] = useState(1)
  const [editId, setEditId] = useState('')
  const [quick, setQuick] = useState(false)

  const filtered = useMemo(
    () =>
      sortWeapons(
        filterWeapons(
          allWeapons,
          { types, rarities, lock, equipped, search },
          nameFields
        ),
        sortKey,
        ascending,
        displayName
      ),
    [
      allWeapons,
      types,
      rarities,
      lock,
      equipped,
      search,
      nameFields,
      sortKey,
      ascending,
      displayName,
    ]
  )
  const filterJson = JSON.stringify([types, rarities, lock, equipped, search])
  useEffect(() => setPage(1), [filterJson, sortKey, ascending])
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage))
  const shown = filtered.slice((page - 1) * perPage, page * perPage)
  const shownIds = useMemo(() => new Set(filtered.map((w) => w.id)), [filtered])
  const typeTotals = useMemo(
    () =>
      catTotal(allWeaponTypeKeys, (ct) =>
        allWeapons.forEach((w) => {
          const k = getWeaponStat(w.key).weaponType
          ct[k].total++
          if (shownIds.has(w.id)) ct[k].current++
        })
      ),
    [allWeapons, shownIds]
  )
  const rarityTotals = useMemo(
    () =>
      catTotal(allRarityKeys, (ct) =>
        allWeapons.forEach((w) => {
          const k = getWeaponStat(w.key).rarity
          ct[k].total++
          if (shownIds.has(w.id)) ct[k].current++
        })
      ),
    [allWeapons, shownIds]
  )

  const reset = () => {
    setTypes([...allWeaponTypeKeys])
    setRarities([...allRarityKeys])
    setLock('all')
    setEquipped('all')
    setSearch('')
  }
  const remove = (id: string) => {
    const weapon = database.weapons.get(id)
    if (!weapon) return
    if (weapon.lock) return alert(t('page_weapon:cantDeleteLock'))
    // gi/db refuses to delete an equipped weapon: a character always
    // holds exactly one, so this is their only weapon until another
    // same-type weapon is equipped first. Say so instead of no-oping.
    if (weapon.location)
      return alert(
        t('page_weapon:pando.cantDeleteEquipped', {
          value: displayName(weapon.key),
        })
      )
    if (
      window.confirm(
        t('page_weapon:removeWeapon', { value: displayName(weapon.key) })
      )
    )
      database.weapons.remove(id)
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, my: 1 }}>
      <Suspense fallback={false}>
        <WeaponEditorBase
          weaponId={editId}
          footer
          onClose={() => setEditId('')}
        />
        <WeaponSelectionModal
          show={quick}
          onHide={() => setQuick(false)}
          onSelect={(key) =>
            // Defaults: max level/ascension for the rarity (db clamps
            // 1-2 star to 70/4), R1, inventory; editor opens at once
            // so level/refinement/holder can be adjusted in one place.
            setEditId(database.weapons.new(initialWeapon(key)))
          }
        />
      </Suspense>
      <Button
        color="success"
        variant="contained"
        size="large"
        startIcon={<AddIcon />}
        onClick={() => setQuick(true)}
      >
        {t('page_weapon:pando.quickCreate')}
      </Button>
      <CardThemed>
        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="h6">
              {t('page_weapon:pando.filter')}
            </Typography>
            <Typography>
              <strong>{filtered.length}</strong> / {allWeapons.length}
            </Typography>
            <Button
              size="small"
              color="error"
              startIcon={<ReplayIcon />}
              onClick={reset}
              sx={{ ml: 'auto' }}
            >
              {t('ui:reset')}
            </Button>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <WeaponToggle
              value={types}
              totals={typeTotals}
              onChange={setTypes}
              size="small"
            />
            <WeaponRarityToggle
              value={rarities}
              totals={rarityTotals}
              onChange={setRarities}
              size="small"
            />
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <TextField
              size="small"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              label={t('page_weapon:weaponName')}
              sx={{ minWidth: 220 }}
            />
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel>{t('page_weapon:pando.lockFilter')}</InputLabel>
              <Select
                label={t('page_weapon:pando.lockFilter')}
                value={lock}
                onChange={(e) => setLock(e.target.value as WeaponLockFilter)}
              >
                {(['all', 'locked', 'unlocked'] as const).map((k) => (
                  <MenuItem key={k} value={k}>
                    {t(`page_weapon:pando.lock.${k}`)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>{t('page_weapon:pando.equipFilter')}</InputLabel>
              <Select
                label={t('page_weapon:pando.equipFilter')}
                value={equipped}
                onChange={(e) =>
                  setEquipped(e.target.value as WeaponEquipFilter)
                }
              >
                {(['all', 'equipped', 'inventory'] as const).map((k) => (
                  <MenuItem key={k} value={k}>
                    {t(`page_weapon:pando.equip.${k}`)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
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
            onChange={(e) => setSortKey(e.target.value as PandoWeaponSortKey)}
          >
            {pandoWeaponSortKeys.map((k) => (
              <MenuItem key={k} value={k}>
                {t(`page_weapon:pando.sort.${k}`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button color="secondary" onClick={() => setAscending((a) => !a)}>
          {t(ascending ? 'ui:ascending' : 'ui:descending')}
        </Button>
        <Typography variant="body2">
          {t('page_weapon:pando.perPage', { n: perPage })}
        </Typography>
        <Pagination
          count={pageCount}
          page={Math.min(page, pageCount)}
          onChange={(_, p) => setPage(p)}
          sx={{ ml: 'auto' }}
        />
      </Box>
      {!filtered.length && (
        <Alert severity="info">{t('page_weapon:pando.empty')}</Alert>
      )}
      <Suspense fallback={<Skeleton variant="rectangular" height={600} />}>
        <Grid container spacing={1} columns={columns}>
          {shown.map((weapon) => (
            <Grid key={weapon.id} size={1}>
              <WeaponCard
                weaponId={weapon.id}
                canEquip
                onEdit={() => setEditId(weapon.id)}
                extraButtons={
                  <Button
                    color="error"
                    size="small"
                    aria-label={t('ui:delete')}
                    onClick={() => remove(weapon.id)}
                  >
                    <DeleteForeverIcon />
                  </Button>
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
