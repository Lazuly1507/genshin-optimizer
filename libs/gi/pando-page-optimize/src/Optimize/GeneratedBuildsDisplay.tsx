import { CardThemed } from '@genshin-optimizer/common/ui'
import { objKeyMap } from '@genshin-optimizer/common/util'
import type { Calculator } from '@genshin-optimizer/game-opt/engine'
import {
  CompareCalcContext,
  CompareValueDisplay,
} from '@genshin-optimizer/game-opt/sheet-ui'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { PandoGeneratedBuild } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigContext,
  useDatabase,
  usePandoGeneratedBuildList,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import {
  CharCalcProvider,
  CharStatsDisplay,
  pandoCardSx,
  useDimLabel,
  useEquippedOptTargetRows,
  useRequiredGiCalcContext,
  useResolvedOptTarget,
} from '@genshin-optimizer/gi/formula-ui'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Alert,
  Box,
  Button,
  CardContent,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import {
  type KeyboardEvent,
  memo,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { BuildEquipGrid } from '../BuildEquipGrid'
import { useOptimizePage } from '../context/OptimizePageContext'
import {
  loadoutGearOverride,
  useResolvedMemberGear,
} from '../hooks/useResolvedMemberGear'
import { OPT_SECTION_IDS } from '../nav/optimizeSections'
import { deltaString, MultiOptBuildRows } from '../OptTargetRow/MultiOptPanel'
import {
  DeleteBuildButton,
  EquipBuildButton,
  SaveBuildButton,
} from './buildActions'
import { ForceOnFieldContextNote } from './ForceOnFieldContextNote'
import { buildsAreStale } from './optSignature'
import { useOptSignature } from './useOptSignature'

const GeneratedBuildsDisplay = memo(function GeneratedBuildsDisplay() {
  const { t } = useTranslation('page_optimize')
  const { optConfig } = useContext(PandoOptConfigContext)
  const generatedBuildList = usePandoGeneratedBuildList(
    optConfig.generatedBuildListId ?? ''
  )
  // One derivation: disabled this is the single equipped value, enabled the
  // weighted total, so the table delta always compares the objective the
  // builds were actually scored with.
  const { derivation, total: baseValue } = useEquippedOptTargetRows()
  const { ref } = useResolvedOptTarget()
  const dimLabel = useDimLabel()
  const valueLabel = derivation.enabled
    ? t('multiOptTotalLabel')
    : ref?.dim
      ? dimLabel(ref.dim)
      : (ref?.name ?? '')
  const builds = useMemo(() => {
    const list = (generatedBuildList?.builds ?? []).map((build, origIndex) => ({
      build,
      origIndex,
    }))
    list.sort((a, b) => b.build.value - a.build.value)
    return list
  }, [generatedBuildList?.builds])

  const currentSignature = useOptSignature()
  if (!builds.length) return <BuildsEmpty />
  // M2.5d: warn, never delete. A pre-M2.5d list has no signature and is
  // not flagged; changing the config back, or generating again, clears it.
  const stale = buildsAreStale(
    generatedBuildList?.configSignature,
    currentSignature
  )

  return (
    <Stack spacing={1}>
      <ClearGeneratedButton listId={optConfig.generatedBuildListId ?? ''} />
      {stale && (
        <Alert severity="warning" data-testid="buildsStale">
          {t('buildsStale')}
        </Alert>
      )}
      {!!generatedBuildList?.mainStatAssumptionLevel && (
        <Alert severity="info" data-testid="assumeMainStatBadge">
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1,
              alignItems: 'center',
            }}
          >
            <Chip
              size="small"
              color="info"
              label={t('assumeMainStatBadge', {
                lvl: generatedBuildList.mainStatAssumptionLevel,
              })}
              sx={{ fontWeight: 600 }}
            />
            <span>{t('assumeMainStatNote')}</span>
          </Box>
        </Alert>
      )}
      <Table size="small" sx={{ display: { xs: 'none', md: 'table' } }}>
        <TableHead>
          <TableRow>
            <TableCell>{t('buildsColRank')}</TableCell>
            <TableCell>{valueLabel}</TableCell>
            <TableCell align="right">{t('buildsColDelta')}</TableCell>
            <TableCell align="right" />
          </TableRow>
        </TableHead>
        <TableBody>
          {builds.map(({ build, origIndex }, i) => (
            <BuildTableRow
              key={`${i}-${build.weaponId}-${Object.values(build.artIds).join('-')}`}
              build={build}
              index={i}
              origIndex={origIndex}
              listId={optConfig.generatedBuildListId ?? ''}
              baseValue={baseValue}
              valueLabel={valueLabel}
              mainStatAssumptionLevel={generatedBuildList?.mainStatAssumptionLevel}
            />
          ))}
        </TableBody>
      </Table>
      {builds.map(({ build, origIndex }, i) => (
        <GeneratedBuildDisplay
          key={`m-${i}-${build.weaponId}-${Object.values(build.artIds).join('-')}`}
          build={build}
          index={i}
          origIndex={origIndex}
          listId={optConfig.generatedBuildListId ?? ''}
          baseValue={baseValue}
          valueLabel={valueLabel}
          mainStatAssumptionLevel={generatedBuildList?.mainStatAssumptionLevel}
          sx={{ display: { xs: 'block', md: 'none' } }}
        />
      ))}
    </Stack>
  )
})
export default GeneratedBuildsDisplay

function BuildsEmpty() {
  const { t } = useTranslation('page_optimize')
  const { scrollToSection } = useOptimizePage()
  return (
    <Box>
      <Typography
        variant="body2"
        sx={{
          color: 'text.secondary',
          mb: 2,
        }}
      >
        {t('buildsEmptyBody')}
      </Typography>
      <Button
        variant="contained"
        onClick={() => scrollToSection(OPT_SECTION_IDS.opt)}
      >
        {t('buildsEmptyCta')}
      </Button>
    </Box>
  )
}

function BuildTableRow({
  build,
  index,
  origIndex,
  listId,
  baseValue,
  valueLabel,
  mainStatAssumptionLevel,
}: {
  build: PandoGeneratedBuild
  index: number
  origIndex: number
  listId: string
  baseValue: number | undefined
  valueLabel: string
  mainStatAssumptionLevel?: 0 | 4 | 8 | 12 | 16 | 20
}) {
  const { t } = useTranslation('page_optimize')
  const [expanded, setExpanded] = useState(false)
  const toggle = useCallback(() => setExpanded((v) => !v), [])
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        toggle()
      }
    },
    [toggle]
  )
  return (
    <>
      <TableRow
        hover
        onClick={toggle}
        onKeyDown={onKeyDown}
        tabIndex={0}
        role="button"
        aria-expanded={expanded}
        sx={{
          cursor: 'pointer',
          '& > *': { borderBottom: expanded ? 0 : undefined },
        }}
      >
        <TableCell>
          <Stack
            direction="row"
            spacing={0.5}
            sx={{
              alignItems: 'center',
            }}
          >
            {expanded ? (
              <ExpandLessIcon fontSize="small" aria-hidden />
            ) : (
              <ExpandMoreIcon fontSize="small" aria-hidden />
            )}
            <span>{index + 1}</span>
            {index === 0 && (
              <Chip size="small" color="success" label={t('buildBest')} />
            )}
          </Stack>
        </TableCell>
        <TableCell>
          <BuildValueCompare
            value={build.value}
            baseValue={baseValue}
            label={valueLabel}
          />
        </TableCell>
        <TableCell align="right">
          <DeltaPercent value={build.value} baseValue={baseValue} />
        </TableCell>
        <TableCell align="right" onClick={(e) => e.stopPropagation()}>
          <BuildRowActions
            build={build}
            index={index}
            origIndex={origIndex}
            listId={listId}
            valueLabel={valueLabel}
            mainStatAssumptionLevel={mainStatAssumptionLevel}
          />
        </TableCell>
      </TableRow>
      <TableRow>
        <TableCell
          colSpan={4}
          sx={{ py: 0, borderBottom: expanded ? undefined : 0 }}
        >
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <Box sx={{ py: 1 }}>
              <BuildDetail build={build} />
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  )
}

function BuildRowActions({
  build,
  index,
  origIndex,
  listId,
  valueLabel,
  mainStatAssumptionLevel,
  mobile,
}: {
  build: PandoGeneratedBuild
  index: number
  origIndex: number
  listId: string
  valueLabel: string
  mainStatAssumptionLevel?: 0 | 4 | 8 | 12 | 16 | 20
  mobile?: boolean
}) {
  const database = useDatabase()
  const suffix = mobile ? '-m' : ''
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 0.5,
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: mobile ? 'flex-start' : 'flex-end',
      }}
    >
      <EquipBuildButton build={build} testId={`equipBuild-${index}${suffix}`} />
      <SaveBuildButton
        build={build}
        score={build.value}
        targetLabel={valueLabel}
        mainStatAssumptionLevel={mainStatAssumptionLevel}
        testId={`saveBuild-${index}${suffix}`}
      />
      <DeleteBuildButton
        testId={`deleteGenerated-${index}${suffix}`}
        onDelete={() =>
          database.pandoGeneratedBuildList.removeGeneratedBuild(
            listId,
            origIndex
          )
        }
      />
    </Box>
  )
}

function ClearGeneratedButton({ listId }: { listId: string }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const [open, setOpen] = useState(false)
  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
      <Button
        size="small"
        color="error"
        data-testid="clearGenerated"
        onClick={() => setOpen(true)}
      >
        {t('deleteAllBuilds')}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>{t('confirmClearBuildsTitle')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{t('confirmClearBuildsBody')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{t('cancel')}</Button>
          <Button
            variant="contained"
            color="error"
            data-testid="clearGeneratedConfirm"
            onClick={() => {
              database.pandoGeneratedBuildList.clearGeneratedBuilds(listId)
              setOpen(false)
            }}
          >
            {t('deleteAllBuilds')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

function BuildValueCompare({
  value,
  baseValue,
  label,
}: {
  value: number
  baseValue: number | undefined
  label: string
}) {
  return (
    <>
      {label && `${label} `}
      <CompareValueDisplay
        calcValue={value}
        compareCalcValue={baseValue}
        unit=""
      />
    </>
  )
}

function DeltaPercent({
  value,
  baseValue,
}: {
  value: number
  baseValue: number | undefined
}) {
  if (baseValue === undefined) return <>—</>
  return (
    <Typography
      component="span"
      color={value >= baseValue ? 'success' : 'error'}
      data-testid="buildDelta"
      sx={{ textWrap: 'nowrap' }}
    >
      {deltaString(value, baseValue)}
    </Typography>
  )
}

function GeneratedBuildDisplay({
  build,
  index,
  origIndex,
  listId,
  baseValue,
  valueLabel,
  mainStatAssumptionLevel,
  sx,
}: {
  build: PandoGeneratedBuild
  index: number
  origIndex: number
  listId: string
  baseValue: number | undefined
  valueLabel: string
  mainStatAssumptionLevel?: 0 | 4 | 8 | 12 | 16 | 20
  sx?: object
}) {
  const { t } = useTranslation('page_optimize')
  const [expanded, setExpanded] = useState(false)
  const toggleExpanded = useCallback(() => setExpanded((v) => !v), [])
  return (
    <CardThemed sx={{ ...pandoCardSx, ...sx }}>
      <CardContent sx={{ '&:last-child': { pb: expanded ? 2 : 1 } }}>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 1,
            alignItems: 'center',
          }}
        >
          <Box
            role="button"
            tabIndex={0}
            onClick={toggleExpanded}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                toggleExpanded()
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              flex: 1,
              minWidth: 0,
              cursor: 'pointer',
            }}
          >
            {expanded ? (
              <ExpandLessIcon fontSize="small" aria-hidden />
            ) : (
              <ExpandMoreIcon fontSize="small" aria-hidden />
            )}
            <Typography component="span" sx={{ minWidth: 0 }}>
              {t('buildN', { n: index + 1 })}
              {index === 0 && (
                <Chip
                  size="small"
                  color="success"
                  label={t('buildBest')}
                  sx={{ ml: 0.5 }}
                />
              )}
              :{' '}
              <BuildValueCompare
                value={build.value}
                baseValue={baseValue}
                label={valueLabel}
              />
            </Typography>
            <Box sx={{ ml: 1, flexShrink: 0 }}>
              <DeltaPercent value={build.value} baseValue={baseValue} />
            </Box>
          </Box>
        </Box>
        <Box onClick={(e) => e.stopPropagation()} sx={{ mt: 0.5 }}>
          <BuildRowActions
            build={build}
            index={index}
            origIndex={origIndex}
            listId={listId}
            valueLabel={valueLabel}
            mainStatAssumptionLevel={mainStatAssumptionLevel}
            mobile
          />
        </Box>
        <Collapse in={expanded} timeout="auto" unmountOnExit>
          <Box sx={{ pt: 1 }}>
            <BuildDetail build={build} />
          </Box>
        </Collapse>
      </CardContent>
    </CardThemed>
  )
}

function BuildDetail({ build }: { build: PandoGeneratedBuild }) {
  const { character } = useContext(CharacterContext)
  const pandoTeam = useRequiredPandoTeam()
  const baseCalc = useRequiredGiCalcContext()
  // Equipped rows, captured outside the build's calc provider below.
  const { rows: baseRows } = useEquippedOptTargetRows()
  const equippedArtifacts = useMemo(
    () => objKeyMap(allArtifactSlotKeys, (slot) => build.artIds[slot]),
    [build.artIds]
  )
  // Teammates keep their resolved loadout gear in the build preview
  // calc (M5), same as the page calc; only the main character's gear
  // is replaced by the generated build being previewed.
  const teammate1Gear = useResolvedMemberGear(pandoTeam.teammates[0])
  const teammate2Gear = useResolvedMemberGear(pandoTeam.teammates[1])
  const teammate3Gear = useResolvedMemberGear(pandoTeam.teammates[2])
  const teammateGear = [teammate1Gear, teammate2Gear, teammate3Gear].map(
    loadoutGearOverride
  )
  return (
    <CharCalcProvider
      character={character}
      pandoTeam={pandoTeam}
      equippedWeapon={build.weaponId}
      equippedArtifacts={equippedArtifacts}
      teammateGear={teammateGear}
    >
      <CompareCalcContext.Provider value={baseCalc as Calculator}>
        <Box>
          {/* This calc is the team context; say so when the target and
              stat filters are currently forced on-field. */}
          <Box sx={{ mb: 1, '&:empty': { display: 'none' } }}>
            <ForceOnFieldContextNote variant="buildDetail" />
          </Box>
          <MultiOptBuildRows base={baseRows} />
          <Grid container spacing={1}>
            <Grid
              size={{
                xs: 12,
                md: 4,
                lg: 3,
              }}
            >
              <CharStatsDisplay characterKey={character.key} />
            </Grid>
            <Grid
              size={{
                xs: 12,
                md: 8,
                lg: 9,
              }}
            >
              <BuildEquipGrid
                artIds={build.artIds}
                weaponId={build.weaponId}
                excludable
              />
            </Grid>
          </Grid>
        </Box>
      </CompareCalcContext.Provider>
    </CharCalcProvider>
  )
}
