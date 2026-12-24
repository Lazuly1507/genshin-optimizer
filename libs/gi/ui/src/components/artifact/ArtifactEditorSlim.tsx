import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import {
  CardThemed,
  DropdownButton,
  ImgIcon,
  ModalWrapper,
} from '@genshin-optimizer/common/ui'
import { clamp, deepClone } from '@genshin-optimizer/common/util'
import { artifactAsset } from '@genshin-optimizer/gi/assets'
import type {
  ArtifactRarity,
  ArtifactSetKey,
  ArtifactSlotKey,
} from '@genshin-optimizer/gi/consts'
import {
  allElementWithPhyKeys,
  allSubstatKeys,
  artSlotMainKeys,
} from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact } from '@genshin-optimizer/gi/db'
import { cachedArtifact } from '@genshin-optimizer/gi/db'
import { useDatabase } from '@genshin-optimizer/gi/db-ui'
import type { IArtifact, ISubstat } from '@genshin-optimizer/gi/good'
import { getArtSetStat } from '@genshin-optimizer/gi/stats'
import { StatIcon } from '@genshin-optimizer/gi/svgicons'
import {
  getArtifactEfficiency,
  getMainStatDisplayStr,
} from '@genshin-optimizer/gi/util'
import { Add, ChevronRight, Replay, Update } from '@mui/icons-material'
import CloseIcon from '@mui/icons-material/Close'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
import LockIcon from '@mui/icons-material/Lock'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import {
  Alert,
  Box,
  Button,
  ButtonGroup,
  CardContent,
  CardHeader,
  Checkbox,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Skeleton,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import type { ReactNode } from 'react'
import { Suspense, useCallback, useMemo, useReducer } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { CustomNumberTextField } from '../CustomNumberTextField'
import { LocationAutocomplete } from '../character/LocationAutocomplete'
import { ArtifactCardObj } from './ArtifactCard'
import { ArtifactRarityDropdown } from './ArtifactRarityDropdown'
import { ArtifactSetAutocomplete } from './ArtifactSetAutocomplete'
import { ArtifactSlotDropdown } from './ArtifactSlotDropdown'
import {
  ArtifactColoredIconStatWithUnit,
  ArtifactStatWithUnit,
} from './ArtifactStatKeyDisplay'
import { ArtifactSetSlotName } from './ArtifactTrans'
import { artifactReducer } from './editor/ArtifactReducer'
import { SubstatEfficiencyDisplayCard } from './editor/SubstatEfficiencyDisplayCard'
import { SubstatInput } from './editor/SubstatInput'

const allSubstatFilter = new Set(allSubstatKeys)

function getDefaultSlotKey(
  artifactSet?: ArtifactSetKey
): Extract<ArtifactSlotKey, 'flower' | 'circlet'> {
  if (artifactSet?.startsWith('Prayers')) {
    return 'circlet'
  } else {
    return 'flower'
  }
}

/**
 * Pando artifact editor: a faithful port of the legacy
 * `ArtifactEditor` (`editor/index.tsx`, the apps/frontend add/edit
 * dialog) minus the OCR upload path — `gi/art-scanner` + tesseract
 * were removed from Pando in M3.5a (/scanner links external tools),
 * and importing the legacy file would drag them back into the
 * /optimize first load. Everything else is the original: same
 * two-column layout, same shared controls (`ArtifactSetAutocomplete`,
 * `ArtifactRarityDropdown`, `ArtifactSlotDropdown`, `SubstatInput`
 * with roll slider / initial roll / unactivated line,
 * `LocationAutocomplete`, efficiency cards, duplicate/upgrade
 * detection with before/preview cards), same `artifactReducer`
 * (substat swap on duplicate pick, totalRolls tracking) and same
 * `cachedArtifact` roll validation gating Add/Save. The only
 * additions are Astral Mark / Elixir-crafted toggles (the legacy
 * dialog has no control for those GOOD flags; Pando preserves and
 * can now edit them) and the `onSaved` callback the swap modal
 * needs. All writes go through `gi/db` (`arts.new/set/remove`), so
 * location equip-swap, persistence and /optimize see them at once.
 */
export function ArtifactEditorSlim({
  artifactId,
  onClose,
  fixedSlotKey,
  onSaved,
  allowEmpty = false,
}: {
  /** undefined = closed, 'new' = create, otherwise edit that id */
  artifactId?: string
  onClose: () => void
  /** Create-only: preset and lock the slot (swap modal). */
  fixedSlotKey?: ArtifactSlotKey
  onSaved?: (id: string) => void
  /** Show the legacy Clear button (artifacts page). */
  allowEmpty?: boolean
}) {
  const database = useDatabase()
  if (!artifactId) return null
  const existing =
    artifactId === 'new' ? undefined : database.arts.get(artifactId)
  return (
    <EditorForm
      key={artifactId}
      artifactId={artifactId}
      initial={existing ? deepClone(existing) : undefined}
      fixedSlotKey={existing ? undefined : fixedSlotKey}
      allowEmpty={allowEmpty}
      onSaved={onSaved}
      onClose={onClose}
    />
  )
}

function EditorForm({
  artifactId,
  initial,
  onClose,
  fixedSlotKey,
  onSaved,
  allowEmpty,
}: {
  artifactId: string
  initial?: IArtifact
  onClose: () => void
  fixedSlotKey?: ArtifactSlotKey
  onSaved?: (id: string) => void
  allowEmpty: boolean
}) {
  const { t } = useTranslation('artifact')
  const database = useDatabase()
  const [artifact, artifactDispatch] = useReducer(artifactReducer, initial)

  const disableEditSlot =
    (!['new', ''].includes(artifactId) && !!artifact?.location) || // Disable slot for equipped artifact
    !!fixedSlotKey || // Disable slot if its fixed
    // Disable editing slot of existing artifacts
    (!!artifactId && artifactId !== 'new')

  const artValuesDirty = useDataManagerValues(database.arts)
  const {
    old,
    oldType,
  }: {
    old: ICachedArtifact | undefined
    oldType: 'edit' | 'duplicate' | 'upgrade' | ''
  } = useMemo(() => {
    const databaseArtifact =
      artValuesDirty && artifactId && database.arts.get(artifactId)
    if (databaseArtifact) return { old: databaseArtifact, oldType: 'edit' }
    if (artifact === undefined) return { old: undefined, oldType: '' }
    const { duplicated, upgraded } =
      artValuesDirty && database.arts.findDups(artifact)
    return {
      old: duplicated[0] ?? upgraded[0],
      oldType: duplicated.length !== 0 ? 'duplicate' : 'upgrade',
    }
  }, [artifact, artifactId, database, artValuesDirty])

  const { artifact: cArtifact, errors } = useMemo(() => {
    if (!artifact) return { artifact: undefined, errors: [] as ReactNode[] }
    const validated = cachedArtifact(artifact, artifactId)
    return validated
  }, [artifact, artifactId])

  const artStat = artifact && getArtSetStat(artifact.setKey)
  const reset = useCallback(() => {
    artifactDispatch({ type: 'reset' })
  }, [artifactDispatch])
  const close = useCallback(() => {
    reset()
    onClose()
  }, [reset, onClose])
  const update = useCallback(
    (newValue: Partial<IArtifact>) => {
      const newStat =
        (newValue.setKey && getArtSetStat(newValue.setKey)) ?? artStat

      function pick<T>(
        value: T | undefined,
        available: readonly T[],
        prefer?: T
      ): T {
        return value && available.includes(value)
          ? value
          : (prefer ?? available[0])
      }

      if (newValue.setKey && newStat) {
        newValue.rarity = pick(
          artifact?.rarity,
          newStat.rarities,
          Math.max(...newStat.rarities)
        ) as ArtifactRarity
        // If we're updating an existing artifact, then slotKey should immediately be set to the artifact's slot.
        // Otherwise, if slot selection is disabled but a key has been provided in fixedSlotKey, we assign that
        // value (e.g. when creating a new artifact from the artifact swap UI). If neither, then we default to
        // 'flower' for all sets and 'circlet' for Prayers Set (Which only have circlets).
        newValue.slotKey =
          artifact?.slotKey ??
          fixedSlotKey ??
          getDefaultSlotKey(newValue.setKey)
      }
      if (newValue.rarity) newValue.level = artifact?.level ?? 0
      if (newValue.level !== undefined)
        newValue.level = clamp(
          newValue.level,
          0,
          4 * (newValue.rarity ?? artifact!.rarity)
        )
      if (newValue.slotKey)
        newValue.mainStatKey = pick(
          artifact?.mainStatKey,
          artSlotMainKeys[newValue.slotKey]
        )

      if (newValue.mainStatKey) {
        newValue.substats = [0, 1, 2, 3].map((i) =>
          artifact && artifact.substats[i].key !== newValue.mainStatKey
            ? artifact!.substats[i]
            : { key: '', value: 0 }
        )
      }
      artifactDispatch({ type: 'update', artifact: newValue })
    },
    [artifact, artStat, artifactDispatch, fixedSlotKey]
  )
  const setSubstat = useCallback(
    (index: number, substat: ISubstat, isUnactivatedSubstat: boolean) => {
      const type = isUnactivatedSubstat ? 'unactivatedSubstat' : 'substat'
      artifactDispatch({ type: type, index, substat })
    },
    [artifactDispatch]
  )
  const setInitialSubstatValue = useCallback(
    (index: number, value?: number) => {
      artifactDispatch({ type: 'initialValue', index, value })
    },
    [artifactDispatch]
  )
  const isValid = !errors.length
  const canClearArtifact = (): boolean =>
    window.confirm(t('editor.clearPrompt') as string)
  const { rarity = 5, level = 0 } = artifact ?? {}
  // Same as above when assigning newValue.slotKey in update.
  const slotKey = useMemo(() => {
    return artifact?.slotKey ?? fixedSlotKey ?? 'flower'
  }, [fixedSlotKey, artifact])
  const { currentEfficiency = 0, maxEfficiency = 0 } = cArtifact
    ? getArtifactEfficiency(cArtifact, allSubstatFilter)
    : {}
  const handleClose = useCallback(() => {
    if (
      artifactId === 'new' &&
      artifact &&
      !window.confirm(t('editor.clearPrompt') as string)
    )
      return
    close()
  }, [t, artifactId, artifact, close])

  const theme = useTheme()
  const grmd = useMediaQuery(theme.breakpoints.up('md'))

  const element = artifact
    ? allElementWithPhyKeys.find((ele) => artifact.mainStatKey.includes(ele))
    : undefined
  const color = artifact ? (element ?? 'success') : 'primary'

  const updateSetKey = useCallback(
    (setKey: ArtifactSetKey | '') =>
      update({ setKey: setKey as ArtifactSetKey }),
    [update]
  )
  const setACDisable = useCallback(
    (key: ArtifactSetKey | '') => {
      if (key === '') return true
      //Disable being able to select any of the prayer set unless the current slotkey is circlet
      if (
        disableEditSlot &&
        slotKey !== 'circlet' &&
        (key === 'PrayersForDestiny' ||
          key === 'PrayersForIllumination' ||
          key === 'PrayersForWisdom' ||
          key === 'PrayersToSpringtime')
      )
        return true
      return false
    },
    [disableEditSlot, slotKey]
  )

  const handleChange = (
    index: number,
    substat: ISubstat,
    isChecked: boolean
  ) => {
    setSubstat(index, substat, isChecked)
  }

  const removeId = (artifactId !== 'new' && artifactId) || old?.id
  return (
    <ModalWrapper open onClose={handleClose} data-testid="artifact-editor">
      <CardThemed>
        <CardHeader
          title={
            <Trans t={t} i18nKey="editor.title">
              Artifact Editor
            </Trans>
          }
          action={
            <IconButton onClick={handleClose}>
              <CloseIcon />
            </IconButton>
          }
        />
        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Grid container spacing={1} columns={{ xs: 1, md: 2 }}>
            {/* Left column */}
            <Grid
              size={1}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
              }}
            >
              {/* set & rarity */}
              <Box sx={{ display: 'flex', gap: 1 }}>
                {/* Artifact Set */}
                <ArtifactSetAutocomplete
                  size="small"
                  artSetKey={artifact?.setKey ?? ''}
                  setArtSetKey={updateSetKey}
                  sx={{ flexGrow: 1 }}
                  label={artifact?.setKey ? '' : t('editor.unknownSetName')}
                  getOptionDisabled={({ key }) => setACDisable(key)}
                />
                {/* rarity dropdown */}
                <ArtifactRarityDropdown
                  rarity={artifact ? rarity : undefined}
                  onChange={(r) => update({ rarity: r })}
                  filter={(r) => !!artStat?.rarities?.includes?.(r)}
                  disabled={!artStat}
                />
              </Box>

              {/* level */}
              <Box
                component="div"
                sx={{
                  display: 'flex',
                  // 390px: let the level field wrap above the button
                  // group instead of being squeezed to zero width
                  flexWrap: 'wrap',
                  rowGap: 1,
                }}
              >
                <CustomNumberTextField
                  id="filled-basic"
                  label={t('editor.level')}
                  variant="filled"
                  sx={{
                    flexShrink: 1,
                    flexGrow: 1,
                    flexBasis: 90,
                    mr: 1,
                    my: 0,
                  }}
                  margin="dense"
                  size="small"
                  value={level}
                  disabled={!artStat}
                  placeholder={`0~${rarity * 4}`}
                  onChange={(l) => update({ level: l })}
                />
                <ButtonGroup>
                  <Button
                    onClick={() => update({ level: level - 1 })}
                    disabled={!artStat || level === 0}
                  >
                    -
                  </Button>
                  {rarity
                    ? [...Array(rarity + 1).keys()]
                        .map((i) => 4 * i)
                        .map((i) => (
                          <Button
                            key={i}
                            onClick={() => update({ level: i })}
                            disabled={!artStat || level === i}
                          >
                            {i}
                          </Button>
                        ))
                    : null}
                  <Button
                    onClick={() => update({ level: level + 1 })}
                    disabled={!artStat || level === rarity * 4}
                  >
                    +
                  </Button>
                </ButtonGroup>
              </Box>

              {/* slot */}
              <Box
                component="div"
                sx={{
                  display: 'flex',
                }}
              >
                <ArtifactSlotDropdown
                  disabled={
                    disableEditSlot ||
                    !artStat ||
                    artifact?.setKey?.startsWith('Prayer')
                  }
                  slotKey={slotKey}
                  onChange={(slotKey) =>
                    update({ slotKey: slotKey ? slotKey : undefined })
                  }
                />
                <CardThemed bgt="light" sx={{ p: 1, ml: 1, flexGrow: 1 }}>
                  <Suspense fallback={<Skeleton width="60%" />}>
                    <Typography
                      sx={{
                        color: 'text.secondary',
                      }}
                    >
                      {artifact ? (
                        <span>
                          <ImgIcon
                            size={2}
                            src={artifactAsset(
                              artifact.setKey,
                              artifact.slotKey
                            )}
                          />
                          <ArtifactSetSlotName
                            setKey={artifact.setKey}
                            slotKey={artifact.slotKey}
                          />
                        </span>
                      ) : (
                        t('editor.unknownPieceName')
                      )}
                    </Typography>
                  </Suspense>
                </CardThemed>
              </Box>

              {/* main stat */}
              <Box
                component="div"
                data-testid="main-stat"
                sx={{
                  display: 'flex',
                  gap: 1,
                }}
              >
                <DropdownButton
                  startIcon={
                    artifact?.mainStatKey ? (
                      <StatIcon statKey={artifact.mainStatKey} />
                    ) : undefined
                  }
                  title={
                    <b>
                      {artifact ? (
                        <ArtifactStatWithUnit statKey={artifact.mainStatKey} />
                      ) : (
                        t('mainStat')
                      )}
                    </b>
                  }
                  disabled={!artStat}
                  color={color}
                >
                  {artSlotMainKeys[slotKey].map((mainStatK) => (
                    <MenuItem
                      key={mainStatK}
                      selected={artifact?.mainStatKey === mainStatK}
                      disabled={artifact?.mainStatKey === mainStatK}
                      onClick={() => update({ mainStatKey: mainStatK })}
                    >
                      <ArtifactColoredIconStatWithUnit statKey={mainStatK} />
                    </MenuItem>
                  ))}
                </DropdownButton>
                <CardThemed bgt="light" sx={{ p: 1, flexGrow: 1 }}>
                  <Typography
                    sx={{
                      color: 'text.secondary',
                    }}
                  >
                    {artifact
                      ? getMainStatDisplayStr(
                          artifact.mainStatKey,
                          rarity,
                          level
                        )
                      : t('mainStat')}
                  </Typography>
                </CardThemed>
                <Button
                  disabled={!artifact}
                  onClick={() => update({ lock: !artifact?.lock })}
                  color={artifact?.lock ? 'success' : 'primary'}
                >
                  {artifact?.lock ? <LockIcon /> : <LockOpenIcon />}
                </Button>
              </Box>
              <LocationAutocomplete
                location={artifact?.location ?? ''}
                setLocation={(location) => update({ location })}
                autoCompleteProps={{ disabled: !artifact }}
              />
              {/* GOOD flags the legacy dialog cannot edit */}
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!artifact?.astralMark}
                      disabled={!artifact}
                      onChange={(e) => update({ astralMark: e.target.checked })}
                    />
                  }
                  label={t('pando.astralMark')}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!artifact?.elixirCrafted}
                      disabled={!artifact}
                      onChange={(e) =>
                        update({ elixirCrafted: e.target.checked })
                      }
                    />
                  }
                  label={t('pando.elixirCrafted')}
                />
              </Box>

              {/* Current/Max Substats Efficiency */}
              <SubstatEfficiencyDisplayCard
                valid={isValid}
                efficiency={currentEfficiency}
                t={t}
              />
              {currentEfficiency !== maxEfficiency && (
                <SubstatEfficiencyDisplayCard
                  max
                  valid={isValid}
                  efficiency={maxEfficiency}
                  t={t}
                />
              )}
            </Grid>
            {/* Right column */}
            <Grid
              size={1}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
              }}
            >
              {/* substat selections */}
              {[0, 1, 2, 3].map((index) => (
                <SubstatInput
                  key={index}
                  index={index}
                  artifact={cArtifact}
                  setSubstat={setSubstat}
                  setInitialSubstatValue={setInitialSubstatValue}
                  onChange={handleChange}
                />
              ))}
            </Grid>
          </Grid>

          {/* Duplicate/Updated/Edit UI */}
          {old && (
            <Grid container sx={{ justifyContent: 'space-around' }} spacing={1}>
              <Grid
                size={{
                  xs: 12,
                  md: 5.5,
                  lg: 4,
                }}
              >
                <CardThemed bgt="light">
                  <Typography
                    variant="h6"
                    sx={{
                      py: 1,
                      color: 'text.secondary',
                      textAlign: 'center',
                    }}
                  >
                    {oldType !== 'edit'
                      ? oldType === 'duplicate'
                        ? t('editor.dupArt')
                        : t('editor.upArt')
                      : t('editor.beforeEdit')}
                  </Typography>
                  <ArtifactCardObj artifact={old} />
                </CardThemed>
              </Grid>
              {grmd && (
                <Grid
                  size={{
                    md: 1,
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CardThemed bgt="light" sx={{ display: 'flex' }}>
                    <ChevronRight sx={{ fontSize: 40 }} />
                  </CardThemed>
                </Grid>
              )}
              <Grid
                size={{
                  xs: 12,
                  md: 5.5,
                  lg: 4,
                }}
              >
                <CardThemed bgt="light">
                  <Typography
                    variant="h6"
                    sx={{
                      py: 1,
                      color: 'text.secondary',
                      textAlign: 'center',
                    }}
                  >
                    {t('editor.preview')}
                  </Typography>
                  {cArtifact && <ArtifactCardObj artifact={cArtifact} />}
                </CardThemed>
              </Grid>
            </Grid>
          )}

          {/* Error alert */}
          {!isValid && (
            <Alert variant="filled" severity="error">
              {errors.map((e, i) => (
                <div key={i}>{e}</div>
              ))}
            </Alert>
          )}
          {/* Buttons */}
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            {oldType === 'edit' ? (
              <Button
                startIcon={<Add />}
                onClick={() => {
                  if (!artifact) return
                  database.arts.set(old!.id, artifact)
                  onSaved?.(old!.id)
                  close()
                }}
                disabled={!artifact || !isValid}
                color="primary"
              >
                {t('editor.btnSave')}
              </Button>
            ) : (
              <Button
                startIcon={<Add />}
                onClick={() => {
                  if (!artifact) return
                  const id = database.arts.new(artifact)
                  onSaved?.(id)
                  close()
                }}
                disabled={!artifact || !isValid}
                color={oldType === 'duplicate' ? 'warning' : 'primary'}
              >
                {t('editor.btnAdd')}
              </Button>
            )}
            {allowEmpty && (
              <Button
                startIcon={<Replay />}
                disabled={!artifact}
                onClick={() => {
                  canClearArtifact() && reset()
                }}
                color="error"
              >
                {t('editor.btnClear')}
              </Button>
            )}
            {old && oldType !== 'edit' && (
              <Button
                startIcon={<Update />}
                onClick={() => {
                  if (!artifact) return
                  database.arts.set(old.id, artifact)
                  onSaved?.(old.id)
                  close()
                }}
                disabled={!artifact || !isValid}
                color="success"
              >
                {t('editor.btnUpdate')}
              </Button>
            )}
            {!!removeId && (
              <Button
                startIcon={<DeleteForeverIcon />}
                onClick={() => {
                  if (!window.confirm(t('editor.confirmDelete'))) return
                  database.arts.remove(removeId)
                  close()
                }}
                disabled={!artifact || !isValid}
                color="error"
              >
                {t('editor.delete')}
              </Button>
            )}
          </Box>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}
