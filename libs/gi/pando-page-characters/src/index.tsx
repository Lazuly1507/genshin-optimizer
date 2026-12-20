import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import {
  CardThemed,
  ImgIcon,
  ModalWrapper,
  StarsDisplay,
} from '@genshin-optimizer/common/ui'
import { catTotal } from '@genshin-optimizer/common/util'
import { characterAsset, imgAssets } from '@genshin-optimizer/gi/assets'
import type {
  CharacterKey,
  CharacterRarityKey,
  ElementKey,
  WeaponTypeKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSlotKeys,
  allCharacterRarityKeys,
  allElementKeys,
  allWeaponTypeKeys,
  charKeyToLocGenderedCharKey,
  getCharMaxLevel,
} from '@genshin-optimizer/gi/consts'
import type { ICachedCharacter } from '@genshin-optimizer/gi/db'
import {
  useArtifacts,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import { getCharEle, getCharStat } from '@genshin-optimizer/gi/stats'
import { ElementIcon } from '@genshin-optimizer/gi/svgicons'
import {
  ArtifactCardPico,
  CharacterName,
  CharacterRarityToggle,
  ElementToggle,
  WeaponCardPico,
  WeaponToggle,
} from '@genshin-optimizer/gi/ui'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
import EditIcon from '@mui/icons-material/Edit'
import ReplayIcon from '@mui/icons-material/Replay'
import {
  Alert,
  Box,
  Button,
  CardActionArea,
  CardContent,
  Chip,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  Skeleton,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { CharacterEditorSlim } from './CharacterEditorSlim'
import type { PandoCharacterFilter, PandoCharacterSortKey } from './logic'
import {
  beta7350CharacterKeys,
  betaDefaultOn,
  characterMatches,
  deleteCharacterSafely,
  pandoCharacterSortKeys,
  quickCreateCandidates,
  setSummary,
  sortCharacters,
} from './logic'
import { displayedTalent } from './talentBoosts'
import { useNameFields } from './useNameFields'

/**
 * M3d /characters (Pando), 0 sheets: metadata is gi/stats, art is
 * gi/assets (Pingmo/Qingping local via the beta7350 overlay, never
 * api.lunaris.moe), names are localization. gi/ui's character editor
 * and CharacterProfilePieces import `libs/gi/sheets`, and the
 * formula-ui editor needs a calc context, so quick edits use
 * `CharacterEditorSlim`. Every mutation goes through `gi/db`, so
 * /optimize sees it at once. Paginated 24/page like /artifacts.
 */
const perPage = 24
const columns = { xs: 1, sm: 2, md: 3, lg: 3, xl: 4 }
const initialFilter = (): PandoCharacterFilter => ({
  elements: [...allElementKeys],
  types: [...allWeaponTypeKeys],
  rarities: [...allCharacterRarityKeys],
  search: '',
})

export default function PageCharacters() {
  const { t } = useTranslation(['page_character', 'ui'])
  const database = useDatabase()
  const { gender } = useDBMeta()
  const navigate = useNavigate()
  const allChars = useDataManagerValues(database.chars)
  const teams = useDataManagerValues(database.pandoTeams)
  const { nameFields: rawFields, displayName: rawName } =
    useNameFields('charNames_gen')
  const nameFields = useCallback(
    (key: CharacterKey) =>
      rawFields(key, charKeyToLocGenderedCharKey(key, gender)),
    [rawFields, gender]
  )
  const displayName = useCallback(
    (key: CharacterKey) => rawName(charKeyToLocGenderedCharKey(key, gender)),
    [rawName, gender]
  )
  const [filter, setFilter] = useState<PandoCharacterFilter>(initialFilter)
  const [sortKey, setSortKey] = useState<PandoCharacterSortKey>('level')
  const [ascending, setAscending] = useState(false)
  const [page, setPage] = useState(1)
  const [editKey, setEditKey] = useState<CharacterKey | undefined>()
  const [quick, setQuick] = useState(false)

  const filtered = useMemo(
    () =>
      sortCharacters(
        allChars.filter((c) => characterMatches(c.key, filter, nameFields)),
        sortKey,
        ascending,
        displayName
      ),
    [allChars, filter, nameFields, sortKey, ascending, displayName]
  )
  const filterJson = JSON.stringify(filter)
  useEffect(() => setPage(1), [filterJson, sortKey, ascending])
  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage))
  const shown = filtered.slice((page - 1) * perPage, page * perPage)

  const existing = useMemo(
    () => new Set(allChars.map((c) => c.key)),
    [allChars]
  )
  const remove = (key: CharacterKey) => {
    if (
      window.confirm(
        t('page_character:pando.confirmDelete', { value: displayName(key) })
      )
    )
      deleteCharacterSafely(database, key)
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, my: 1 }}>
      <CharacterEditorSlim
        characterKey={editKey}
        onClose={() => setEditKey(undefined)}
      />
      <QuickCreate
        open={quick}
        onClose={() => setQuick(false)}
        existing={existing}
        betaDefault={betaDefaultOn(teams)}
        nameFields={nameFields}
        onCreate={(key) => {
          // Valid record + default weapon of the right type, from gi/db.
          database.chars.getWithInitWeapon(key)
          setQuick(false)
          setEditKey(key)
        }}
      />
      <Button
        color="success"
        variant="contained"
        size="large"
        startIcon={<AddIcon />}
        onClick={() => setQuick(true)}
      >
        {t('page_character:pando.quickCreate')}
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
              {t('page_character:pando.filter')}
            </Typography>
            <Typography>
              <strong>{filtered.length}</strong> / {allChars.length}
            </Typography>
            <Button
              size="small"
              color="error"
              startIcon={<ReplayIcon />}
              onClick={() => setFilter(initialFilter())}
              sx={{ ml: 'auto' }}
            >
              {t('ui:reset')}
            </Button>
          </Box>
          <FilterControls
            filter={filter}
            setFilter={setFilter}
            keys={allChars.map((c) => c.key)}
            matched={filtered.map((c) => c.key)}
          />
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
            onChange={(e) =>
              setSortKey(e.target.value as PandoCharacterSortKey)
            }
          >
            {pandoCharacterSortKeys.map((k) => (
              <MenuItem key={k} value={k}>
                {t(`page_character:pando.sort.${k}`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button color="secondary" onClick={() => setAscending((a) => !a)}>
          {t(ascending ? 'ui:ascending' : 'ui:descending')}
        </Button>
        <Typography variant="body2">
          {t('page_character:pando.perPage', { n: perPage })}
        </Typography>
        <Pagination
          count={pageCount}
          page={Math.min(page, pageCount)}
          onChange={(_, p) => setPage(p)}
          sx={{ ml: 'auto' }}
        />
      </Box>
      {!filtered.length && (
        <Alert severity="info">{t('page_character:pando.empty')}</Alert>
      )}
      <Suspense fallback={<Skeleton variant="rectangular" height={600} />}>
        <Grid container spacing={1} columns={columns}>
          {shown.map((character) => (
            <Grid key={character.key} size={1}>
              <CharacterCardPando
                character={character}
                onOptimize={() => navigate(`/optimize/${character.key}`)}
                onEdit={() => setEditKey(character.key)}
                onDelete={() => remove(character.key)}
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

function FilterControls({
  filter,
  setFilter,
  keys,
  matched,
}: {
  filter: PandoCharacterFilter
  setFilter: (f: PandoCharacterFilter) => void
  keys: CharacterKey[]
  matched: CharacterKey[]
}) {
  const { t } = useTranslation('page_character')
  const matchedSet = useMemo(() => new Set(matched), [matched])
  const totals = <K extends string | number>(
    all: readonly K[],
    of: (key: CharacterKey) => K
  ) =>
    catTotal(all, (ct) =>
      keys.forEach((key) => {
        ct[of(key)].total++
        if (matchedSet.has(key)) ct[of(key)].current++
      })
    )
  return (
    <>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <ElementToggle
          value={filter.elements}
          totals={totals(allElementKeys, getCharEle)}
          onChange={(elements: ElementKey[]) =>
            setFilter({ ...filter, elements })
          }
          size="small"
        />
        <WeaponToggle
          value={filter.types}
          totals={totals(allWeaponTypeKeys, (k) => getCharStat(k).weaponType)}
          onChange={(types: WeaponTypeKey[]) => setFilter({ ...filter, types })}
          size="small"
        />
        <CharacterRarityToggle
          value={filter.rarities}
          totals={totals(
            allCharacterRarityKeys,
            (k) => getCharStat(k).rarity as CharacterRarityKey
          )}
          onChange={(rarities: CharacterRarityKey[]) =>
            setFilter({ ...filter, rarities })
          }
          size="small"
        />
      </Box>
      <TextField
        size="small"
        value={filter.search}
        onChange={(e) => setFilter({ ...filter, search: e.target.value })}
        label={t('characterName')}
        sx={{ maxWidth: 320 }}
      />
    </>
  )
}

function CharacterCardPando({
  character,
  onOptimize,
  onEdit,
  onDelete,
}: {
  character: ICachedCharacter
  onOptimize: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation(['page_character', 'artifactNames_gen', 'ui'])
  const { gender } = useDBMeta()
  const arts = useArtifacts(character.equippedArtifacts)
  const { key, level, ascension, constellation, talent } = character
  const stat = getCharStat(key)
  const sets = setSummary(allArtifactSlotKeys.map((slot) => arts[slot]))
  return (
    <CardThemed
      bgt="light"
      sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}
    >
      <CardContent
        sx={{ display: 'flex', flexDirection: 'column', gap: 1, flexGrow: 1 }}
      >
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Box
            component="img"
            src={characterAsset(key, 'icon', gender)}
            alt={key}
            loading="lazy"
            className={`grad-${stat.rarity}star`}
            sx={{ width: 80, height: 80, borderRadius: 1 }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ overflowWrap: 'anywhere' }}>
              <strong>
                <CharacterName characterKey={key} gender={gender} />
              </strong>{' '}
              {beta7350CharacterKeys.includes(key) && (
                <Chip size="small" color="warning" label="BETA" />
              )}
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
              <ElementIcon ele={getCharEle(key)} />
              <ImgIcon
                size={1.5}
                src={imgAssets.weaponTypes[stat.weaponType]}
              />
              <StarsDisplay stars={stat.rarity} colored inline />
            </Box>
            <Typography variant="h6">
              Lv. {level}
              <Typography component="span" sx={{ color: 'text.secondary' }}>
                /{getCharMaxLevel(level, ascension)}
              </Typography>{' '}
              <Chip size="small" color="primary" label={`C${constellation}`} />
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              {(['auto', 'skill', 'burst'] as const).map((talentKey) => {
                const shown = displayedTalent(
                  key,
                  constellation,
                  talentKey,
                  talent[talentKey]
                )
                return (
                  <Chip
                    key={talentKey}
                    size="small"
                    color={shown.boost ? 'info' : 'secondary'}
                    data-talent={talentKey}
                    data-boost={shown.boost || undefined}
                    title={
                      shown.boost
                        ? t('page_character:pando.talentBoosted', {
                            base: shown.base,
                            c: shown.from,
                          })
                        : undefined
                    }
                    label={
                      shown.boost ? (
                        <strong>
                          {t(`page_character:pando.talent.${talentKey}`)}{' '}
                          {shown.total}
                        </strong>
                      ) : (
                        `${t(`page_character:pando.talent.${talentKey}`)} ${shown.total}`
                      )
                    }
                  />
                )
              })}
            </Box>
          </Box>
        </Box>
        <Grid container columns={6} spacing={0.5}>
          <Grid size={1}>
            <WeaponCardPico weaponId={character.equippedWeapon} />
          </Grid>
          {allArtifactSlotKeys.map((slot) => (
            <Grid key={slot} size={1}>
              <ArtifactCardPico artifactObj={arts[slot]} slotKey={slot} />
            </Grid>
          ))}
        </Grid>
        <Typography variant="body2">
          {sets.length
            ? sets
                .map(
                  ({ setKey, count }) =>
                    `${t(`artifactNames_gen:${setKey}`)} ×${count}`
                )
                .join(' · ')
            : t('page_character:pando.noArtifacts')}
        </Typography>
      </CardContent>
      <Box sx={{ p: 1, display: 'flex', gap: 1 }}>
        <Button
          color="success"
          variant="contained"
          size="small"
          onClick={onOptimize}
          sx={{ flexGrow: 1 }}
        >
          {t('page_character:pando.openOptimize')}
        </Button>
        <Button
          color="info"
          size="small"
          aria-label={t('page_character:pando.edit')}
          onClick={onEdit}
        >
          <EditIcon />
        </Button>
        <Button
          color="error"
          size="small"
          aria-label={t('ui:delete')}
          onClick={onDelete}
        >
          <DeleteForeverIcon />
        </Button>
      </Box>
    </CardThemed>
  )
}

function QuickCreate({
  open,
  onClose,
  existing,
  betaDefault,
  nameFields,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  existing: ReadonlySet<CharacterKey>
  betaDefault: boolean
  nameFields: (key: CharacterKey) => readonly string[]
  onCreate: (key: CharacterKey) => void
}) {
  const { t } = useTranslation('page_character')
  const { gender } = useDBMeta()
  const [filter, setFilter] = useState<PandoCharacterFilter>(initialFilter)
  // Local override only; undefined = follow the per-team default.
  const [betaOverride, setBetaOverride] = useState<boolean | undefined>()
  const betaOn = betaOverride ?? betaDefault
  const candidates = useMemo(
    () => quickCreateCandidates(existing, betaOn),
    [existing, betaOn]
  )
  const matched = useMemo(
    () => candidates.filter((key) => characterMatches(key, filter, nameFields)),
    [candidates, filter, nameFields]
  )
  return (
    <ModalWrapper open={open} onClose={onClose}>
      <CardThemed>
        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="h6">{t('pando.quickCreate')}</Typography>
            <Typography>
              <strong>{matched.length}</strong> / {candidates.length}
            </Typography>
            <FormControlLabel
              control={
                <Switch
                  checked={betaOn}
                  onChange={(e) => setBetaOverride(e.target.checked)}
                />
              }
              label={t('pando.showBeta')}
            />
            <IconButton onClick={onClose} sx={{ ml: 'auto' }}>
              <CloseIcon />
            </IconButton>
          </Box>
          <Typography variant="caption">{t('pando.betaNote')}</Typography>
          <FilterControls
            filter={filter}
            setFilter={setFilter}
            keys={candidates}
            matched={matched}
          />
          {!matched.length && (
            <Alert severity="info">{t('pando.emptyQuick')}</Alert>
          )}
          <Grid container spacing={1} columns={{ xs: 3, sm: 4, md: 6 }}>
            {matched.map((key) => (
              <Grid key={key} size={1}>
                <CardThemed bgt="light" sx={{ height: '100%' }}>
                  <CardActionArea
                    onClick={() => onCreate(key)}
                    sx={{ height: '100%', p: 0.5 }}
                  >
                    <Box
                      component="img"
                      src={characterAsset(key, 'icon', gender)}
                      alt={key}
                      loading="lazy"
                      className={`grad-${getCharStat(key).rarity}star`}
                      sx={{ width: '100%', height: 'auto', borderRadius: 1 }}
                    />
                    <Typography
                      variant="body2"
                      sx={{ textAlign: 'center', overflowWrap: 'anywhere' }}
                    >
                      <CharacterName characterKey={key} gender={gender} />
                      {beta7350CharacterKeys.includes(key) && (
                        <Chip
                          size="small"
                          color="warning"
                          label="BETA"
                          sx={{ ml: 0.5 }}
                        />
                      )}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'center',
                        gap: 0.5,
                      }}
                    >
                      <ElementIcon ele={getCharEle(key)} />
                      <ImgIcon
                        size={1.5}
                        src={imgAssets.weaponTypes[getCharStat(key).weaponType]}
                      />
                    </Box>
                  </CardActionArea>
                </CardThemed>
              </Grid>
            ))}
          </Grid>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}
