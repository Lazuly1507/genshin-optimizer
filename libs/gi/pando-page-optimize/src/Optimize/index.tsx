import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { objKeyMap } from '@genshin-optimizer/common/util'
import type { BuildResult } from '@genshin-optimizer/game-opt/solver'
import { Solver } from '@genshin-optimizer/game-opt/solver'
import {
  allArtifactSlotKeys,
  charKeyToLocCharKey,
} from '@genshin-optimizer/gi/consts'
import { setFilterConfigOf } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigContext,
  useDatabase,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import {
  useGiCalcContext,
  useOptTargetDerivation,
} from '@genshin-optimizer/gi/formula-ui'
import { createOptimizeConfig } from '@genshin-optimizer/gi/pando-solver'
import { getCharStat, getWeaponStat } from '@genshin-optimizer/gi/stats'
import { useNumWorkers } from '@genshin-optimizer/gi/ui'
import CloseIcon from '@mui/icons-material/Close'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import {
  Alert,
  Box,
  Button,
  Drawer,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import {
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type React from 'react'
import { useTranslation } from 'react-i18next'
import { useOptimizePage } from '../context/OptimizePageContext'
import { useResolvedMemberGear } from '../hooks/useResolvedMemberGear'
import { OPT_SECTION_IDS } from '../nav/optimizeSections'
import { ArtFilter } from './ArtFilter'
import { filterArtsBySlot } from './artSearchSet'
import { BuildsSelector, WorkerSelector } from './BuildsWorkerSelectors'
import { createProgressStore, OptimizeProgress } from './OptimizeProgress'
import { StatFilterCard } from './StatFilterCard'
import { useOptSignature } from './useOptSignature'
import { WeaponFilter } from './WeaponFilter'

// Upgrade Opt (Đợt C): panel + scoring math load only on first open,
// keeping the /optimize initial chunk delta to this trigger.
const UpgradeOptPanel = lazy(
  () =>
    import('./UpgradeOpt/UpgradeOptPanel.js') as unknown as Promise<{
      default: React.ComponentType
    }>
)

export default function Optimize() {
  return <OptimizeWrapper />
}

function OptimizeWrapper() {
  const { t } = useTranslation('page_optimize')
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const { setOptimizeActions, filtersOpen, setFiltersOpen, scrollToSection } =
    useOptimizePage()
  const database = useDatabase()
  const calc = useGiCalcContext()
  useRequiredPandoTeam()
  // One derivation for solver, preview and warnings (M2b): disabled
  // Multi-Opt is the old single frame bit for bit; several rows are
  // several frames in this one config (one detach, one objective node),
  // each read in its own field context. Stat filters follow a single
  // forced frame and otherwise stay in the team context
  // (`statFilterPreset`); the stats table always stays in the team context.
  const { frames: optFrames, error: optError } = useOptTargetDerivation()
  const { character } = useContext(CharacterContext)
  const characterKey = character.key
  const locKey = charKeyToLocCharKey(characterKey)
  const [numWorkers, , setNumWorkers] = useNumWorkers()
  // Not component state: progress reports must not re-render the filter
  // grid (see OptimizeProgress). `setProgress` is stable for the lifetime
  // of this component, like a state setter.
  const [progressStore] = useState(createProgressStore)
  const setProgress = progressStore.set
  const { optConfig, optConfigId } = useContext(PandoOptConfigContext)
  // Signature of the config this Generate runs under, stored with the
  // list so the builds section can flag later config changes (M2.5d).
  const configSignature = useOptSignature()
  const arts = useDataManagerValues(database.arts)
  const artsBySlot = useMemo(
    () => filterArtsBySlot(arts, optConfig, locKey),
    [arts, optConfig, locKey]
  )
  const weapons = useDataManagerValues(database.weapons)
  // M5 loadout: the member's weapon for solver purposes is the
  // resolved one (loadout, else equipped fallback) — the calc and the
  // opt signature already score with it, so the fixed weapon when
  // weapon optimization is off, and `equippedWeaponKey` below, must
  // name the same weapon. Candidate-pool location filtering is
  // unchanged.
  const mainGear = useResolvedMemberGear(characterKey)
  const resolvedWeaponId = mainGear
    ? mainGear.weaponId
    : character.equippedWeapon
  const charWeaponType = getCharStat(characterKey).weaponType
  const filteredWeapons = useMemo(() => {
    return weapons.filter(({ id, key, level, location }) => {
      if (!optConfig.optWeapon) return id === resolvedWeaponId

      if (level < optConfig.wlevelLow || level > optConfig.wlevelHigh)
        return false
      if (location && !optConfig.useEquippedWeapon && location !== locKey)
        return false

      if (getWeaponStat(key).weaponType !== charWeaponType) return false
      return true
    })
  }, [
    resolvedWeaponId,
    locKey,
    weapons,
    optConfig.wlevelLow,
    optConfig.wlevelHigh,
    optConfig.optWeapon,
    optConfig.useEquippedWeapon,
    charWeaponType,
  ])

  const [optimizing, setOptimizing] = useState(false)
  const [upgradeOptOpen, setUpgradeOptOpen] = useState(false)
  // A worker/solver failure must surface, not freeze progress at 0: the
  // last Generate error (message + stack) shown under the progress bar.
  const [solverError, setSolverError] = useState<string | null>(null)
  const [noBuildsDiag, setNoBuildsDiag] = useState<string | null>(null)

  const cancelToken = useRef(() => {})
  useEffect(() => () => cancelToken.current(), [])

  const currentSolver = useRef<Solver<string> | null>(null)
  const cfg = useMemo(() => {
    // A controlled derivation error (no target / no valid row / zero total
    // weight) means no config at all: Generate stays disabled and the
    // Multi-Opt panel says why, instead of optimizing a silent fall-back.
    if (!calc || optError || !optFrames.length) return
    return createOptimizeConfig({
      calc,
      frames: optFrames,
      statFilters: (optConfig.statFilters ?? []).filter((s) => !s.disabled),
      mainStatAssumptionLevel: optConfig.mainStatAssumptionLevel,
      setFilter2: optConfig.setFilter2,
      setFilter4: optConfig.setFilter4,
      allowRainbow: optConfig.allowRainbow,
      // M4b: modes + artSetExclusion + required set, one derivation
      // (`setFilterConfigOf`) shared with the UI summary/warning. When
      // present the solver ignores the three legacy fields above; a
      // filter that bans every build yields 0 groups and `cfg` is null,
      // so Generate disables instead of hanging a worker.
      setFilter: setFilterConfigOf(optConfig),
      weapons: filteredWeapons,
      equippedWeaponKey: weapons.find((w) => w.id === resolvedWeaponId)?.key,
      excludedWeaponIds: optConfig.optWeapon ? optConfig.weaponExclusion : [],
      artsBySlot,
      numWorkers,
      numOfBuilds: optConfig.maxBuildsToShow,
      setProgress,
    })
  }, [
    calc,
    optFrames,
    optError,
    optConfig.statFilters,
    optConfig.setFilter2,
    optConfig.setFilter4,
    optConfig.allowRainbow,
    optConfig.allow4pc,
    optConfig.allow2pc2pc,
    optConfig.artSetExclusion,
    optConfig.requiredArtSet,
    optConfig,
    optConfig.maxBuildsToShow,
    filteredWeapons,
    resolvedWeaponId,
    artsBySlot,
    numWorkers,
    setProgress,
  ])

  const onOptimize = useCallback(async () => {
    const cancelled = new Promise<void>((r) => (cancelToken.current = r))
    setProgress(undefined)
    setSolverError(null)
    setNoBuildsDiag(null)
    setOptimizing(true)
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve, 0))
    })

    cancelled.then(() => currentSolver.current?.terminate('user cancelled'))
    let optimizer: Solver<string> | undefined
    let results: BuildResult<string>[]
    try {
      if (!cfg) return
      currentSolver.current = optimizer = new Solver(cfg)
      results = await optimizer.results
      if (currentSolver.current !== optimizer) return
    } catch (error) {
      // User cancel and a superseded run reject too; those stay silent.
      // Anything else (worker `{ty:'err'}`, solver throw) is shown with
      // its stack instead of leaving progress frozen with no build.
      if ((optimizer && currentSolver.current !== optimizer) || error === 'user cancelled')
        return
      console.error('Optimize failed', error)
      setSolverError(
        error instanceof Error ? (error.stack ?? error.message) : String(error)
      )
      return
    } finally {
      if (!optimizer || currentSolver.current === optimizer) {
        currentSolver.current = null
        cancelToken.current = () => {}
        setOptimizing(false)
      }
    }
    if (!results.length)
      setNoBuildsDiag(
        JSON.stringify(
          {
            character: characterKey,
            optConfig,
            weapons: filteredWeapons.length,
            artsBySlot: objKeyMap(
              allArtifactSlotKeys,
              (slot) => artsBySlot[slot].length
            ),
            frames: optFrames,
          },
          null,
          1
        )
      )
    database.pandoOptConfigs.newOrSetGeneratedBuildList(optConfigId, {
      builds: results.map(({ ids, value }) => ({
        weaponId: ids[0],
        artIds: objKeyMap(
          allArtifactSlotKeys,
          (_slot, index) => ids[index + 1]
        ),
        value,
      })),
      buildDate: Date.now(),
      configSignature,
      mainStatAssumptionLevel: optConfig.mainStatAssumptionLevel || undefined,
    })
    scrollToSection(OPT_SECTION_IDS.builds)
  }, [
    cfg,
    configSignature,
    optConfig.mainStatAssumptionLevel,
    database.pandoOptConfigs,
    optConfigId,
    scrollToSection,
    setProgress,
    characterKey,
    optConfig,
    filteredWeapons,
    artsBySlot,
    optFrames,
  ])

  const onCancel = useCallback(() => {
    cancelToken.current()
    setOptimizing(false)
    setProgress(undefined)
  }, [setProgress])

  useEffect(() => {
    setOptimizeActions({
      disabled: !cfg,
      optimizing,
      onRun: onOptimize,
      onCancel,
    })
    return () => setOptimizeActions(null)
  }, [cfg, optimizing, onOptimize, onCancel, setOptimizeActions])

  const filterGrid = (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        flexWrap: 'wrap',
        '& .MuiPaper-root': { flexGrow: 1 },
      }}
    >
      <StatFilterCard />
      <WeaponFilter weapons={filteredWeapons} />
      <ArtFilter artsBySlot={artsBySlot} />
    </Box>
  )

  return (
    <Stack spacing={1}>
      {!isMobile && filterGrid}
      <Drawer
        anchor="bottom"
        open={isMobile && filtersOpen}
        onClose={() => setFiltersOpen(false)}
        slotProps={{
          paper: { sx: { maxHeight: '85vh', p: 2 } },
        }}
      >
        <Typography variant="h6" sx={{ mb: 1 }}>
          {t('filters')}
        </Typography>
        {filterGrid}
        <Button sx={{ mt: 2 }} onClick={() => setFiltersOpen(false)}>
          {t('filtersDone')}
        </Button>
      </Drawer>

      <OptimizeProgress store={progressStore} />
      <Box>
        <Button
          variant="outlined"
          onClick={() => setUpgradeOptOpen((v) => !v)}
          data-testid="upgradeOptToggle"
        >
          {t('upgradeOptOpen')}
        </Button>
      </Box>
      {upgradeOptOpen && (
        <Suspense fallback={false}>
          <UpgradeOptPanel />
        </Suspense>
      )}
      {solverError && (
        <Alert severity="error" data-testid="solverError">
          {t('solverError')}
          <Box
            component="pre"
            sx={{
              m: 0,
              mt: 0.5,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontSize: '0.75rem',
            }}
          >
            {solverError}
          </Box>
        </Alert>
      )}
      {noBuildsDiag && (
        <Alert severity="warning" data-testid="noBuildsDiag">
          {t('noBuildsDiag')}
          <Box
            component="pre"
            sx={{
              m: 0,
              mt: 0.5,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontSize: '0.75rem',
              maxHeight: 240,
              overflow: 'auto',
            }}
          >
            {noBuildsDiag}
          </Box>
        </Alert>
      )}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          justifyContent: 'flex-end',
          gap: 1,
        }}
      >
        <BuildsSelector
          maxBuildsToShow={optConfig.maxBuildsToShow}
          optConfigId={optConfigId}
        />
        <WorkerSelector numWorkers={numWorkers} setNumWorkers={setNumWorkers} />
        <Button
          disabled={!cfg}
          title={!cfg ? t('generateDisabledHint') : undefined}
          onClick={optimizing ? onCancel : onOptimize}
          color={optimizing ? 'error' : 'primary'}
          startIcon={optimizing ? <CloseIcon /> : <TrendingUpIcon />}
        >
          {optimizing ? t('cancel') : t('optimize')}
        </Button>
      </Box>
    </Stack>
  )
}
