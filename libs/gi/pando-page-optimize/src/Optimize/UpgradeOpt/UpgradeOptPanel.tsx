import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys, artMaxLevel } from '@genshin-optimizer/gi/consts'
import { CharacterContext, useDatabase } from '@genshin-optimizer/gi/db-ui'
import {
  useGiCalcContext,
  useOptTargetDerivation,
} from '@genshin-optimizer/gi/formula-ui'
import {
  ArtifactCard,
  ArtifactCardObj,
  ArtifactSetName,
  ArtifactSlotName,
  ArtifactStatWithUnit,
} from '@genshin-optimizer/gi/ui'
import {
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
} from '@mui/material'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  loadoutGearOverride,
  useResolvedMemberGear,
} from '../../hooks/useResolvedMemberGear'
import type { UpgradeScore, UpgradeScoring } from './upgradeOpt'
import { rollsRemaining, scoreUpgradesDp } from './upgradeOpt'

type SortKey = 'ev' | 'prob' | 'deltaEv' | 'max'

type IdleDeadlineLike = { timeRemaining: () => number }

/** requestIdleCallback when available, else setTimeout(0); returns a
 * cancel function. The timeout cap keeps exact scoring progressing
 * even on a busy main thread. */
function scheduleIdle(cb: (deadline?: IdleDeadlineLike) => void): () => void {
  const g = globalThis as {
    requestIdleCallback?: (
      cb: (deadline: IdleDeadlineLike) => void,
      opts?: { timeout: number }
    ) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (typeof g.requestIdleCallback === 'function') {
    const id = g.requestIdleCallback(cb, { timeout: 100 })
    return () => g.cancelIdleCallback?.(id)
  }
  const id = setTimeout(() => cb(), 0)
  return () => clearTimeout(id)
}

/**
 * Upgrade Opt panel (Đợt C), lazy-loaded from /optimize: ranks
 * not-yet-maxed artifacts by expected objective after leveling,
 * against the member's current build — the resolved loadout gear
 * when one is set (M5), else equipped, matching the calc baseline.
 * Session state only (filters/sort); nothing is persisted.
 */
export default function UpgradeOptPanel() {
  const { t, i18n } = useTranslation('page_optimize')
  const database = useDatabase()
  const calc = useGiCalcContext()
  const { frames, error } = useOptTargetDerivation()
  const { character } = useContext(CharacterContext)
  const mainGear = useResolvedMemberGear(character.key)
  const loadout = loadoutGearOverride(mainGear)
  // Primitive baseline identity for the scoring memo below: the
  // resolved object is rebuilt per render, its ids are what matter.
  const baselineWeaponId = loadout ? loadout.weaponId : character.equippedWeapon
  const baselineArtIds = loadout?.artIds
  const baselineArtKey = baselineArtIds
    ? allArtifactSlotKeys.map((s) => baselineArtIds[s] ?? '').join('|')
    : ''
  const arts = useDataManagerValues(database.arts)
  const weapons = useDataManagerValues(database.weapons)
  const [slot, setSlot] = useState<'all' | ArtifactSlotKey>('all')
  const [rarity, setRarity] = useState<'5' | '4' | 'all'>('5')
  const [notMaxedOnly, setNotMaxedOnly] = useState(true)
  const [hideEquipped, setHideEquipped] = useState(true)
  const [setKey, setSetKey] = useState('all')
  const [locked, setLocked] = useState<'all' | 'locked' | 'unlocked'>('all')
  const [sort, setSort] = useState<SortKey>('ev')
  const [mode, setMode] = useState<'upgrade' | 'reshape'>('upgrade')
  const [mintotal, setMintotal] = useState<2 | 3 | 4>(2)
  const [expandedId, setExpandedId] = useState<string | undefined>()
  const [potentialOnly, setPotentialOnly] = useState(false)

  const setOptions = useMemo(
    () => [...new Set(arts.map((a) => a.setKey))].sort(),
    [arts]
  )
  const result = useMemo(() => {
    if (!calc || error || !frames.length) return undefined
    const byId = new Map(arts.map((a) => [a.id, a]))
    const equipped = Object.fromEntries(
      allArtifactSlotKeys.flatMap((s) => {
        const art = byId.get(
          baselineArtIds
            ? (baselineArtIds[s] ?? '')
            : character.equippedArtifacts[s]
        )
        return art ? [[s, art]] : []
      })
    )
    const candidates = arts.filter((a) => {
      if (slot !== 'all' && a.slotKey !== slot) return false
      if (setKey !== 'all' && a.setKey !== setKey) return false
      if (locked === 'locked' && !a.lock) return false
      if (locked === 'unlocked' && a.lock) return false
      if (mode === 'reshape')
        // Dust reroll: 5-star +20 only; equipped pieces included.
        return a.rarity === 5 && a.level >= 20
      if (rarity !== 'all' && a.rarity !== Number(rarity)) return false
      if (notMaxedOnly && a.level >= (artMaxLevel[a.rarity] ?? 20))
        return false
      if (hideEquipped && a.location) return false
      return rollsRemaining(a) > 0
    })
    // DP phase only: render these scores immediately (exact: false);
    // the exact top-20 re-score is deferred below.
    return scoreUpgradesDp({
      calc,
      frames,
      weapon: weapons.find((w) => w.id === baselineWeaponId),
      equipped,
      candidates,
      mode,
      mintotal,
    })
    // `baselineArtIds` is covered by its primitive `baselineArtKey`.
  }, [
    calc,
    error,
    frames,
    arts,
    weapons,
    character,
    baselineWeaponId,
    baselineArtKey,
    slot,
    rarity,
    notMaxedOnly,
    hideEquipped,
    setKey,
    locked,
    mode,
    mintotal,
  ])

  // Deferred exact top-20: 1-2 pieces per idle slice (2nd only with
  // idle time to spare), updating rows in place as each lands. The
  // token + cleanup cancel in-flight work on any input change --
  // filter / target / loadout / baseline all rebuild `result`, sort
  // re-runs this effect -- and on unmount, so a stale chunk can
  // never overwrite newer DP results. Progress is kept in a ref so
  // a sort change resumes instead of restarting; exact rows are
  // only merged while they belong to the current `result`.
  type ExactProgress = {
    forResult: UpgradeScoring
    byId: Map<string, UpgradeScore>
    done: number
  }
  const [exactState, setExactState] = useState<ExactProgress | undefined>()
  const exactProgressRef = useRef<ExactProgress | undefined>(undefined)
  const exactTokenRef = useRef(0)
  useEffect(() => {
    if (!result || !result.exactTop.length) return
    let progress: ExactProgress =
      exactProgressRef.current?.forResult === result
        ? exactProgressRef.current
        : { forResult: result, byId: new Map(), done: 0 }
    exactProgressRef.current = progress
    if (progress.done >= result.exactTop.length) return
    const token = ++exactTokenRef.current
    let cancelled = false
    let cancelScheduled: (() => void) | undefined
    const step = (deadline?: IdleDeadlineLike) => {
      if (cancelled || token !== exactTokenRef.current) return
      let n = 0
      while (progress.done < result.exactTop.length && n < 2) {
        if (n === 1 && !(deadline && deadline.timeRemaining() > 8)) break
        const exact = result.scoreExact(result.exactTop[progress.done]!)
        progress = {
          forResult: result,
          byId: new Map(progress.byId).set(exact.art.id, exact),
          done: progress.done + 1,
        }
        exactProgressRef.current = progress
        n++
      }
      if (cancelled || token !== exactTokenRef.current) return
      setExactState(progress)
      if (progress.done < result.exactTop.length)
        cancelScheduled = scheduleIdle(step)
    }
    cancelScheduled = scheduleIdle(step)
    return () => {
      cancelled = true
      exactTokenRef.current++
      cancelScheduled?.()
    }
    // `sort` is a deliberate dependency: changing it cancels the
    // in-flight chunk (resumed above from the ref), per spec.
  }, [result, sort])

  const exactTotal = result?.exactTop.length ?? 0
  const exactDone =
    result && exactState?.forResult === result ? exactState.done : 0

  const scores = useMemo(() => {
    if (!result) return []
    const byId =
      exactState?.forResult === result ? exactState.byId : undefined
    const merged = byId?.size
      ? result.scores.map((s) => byId.get(s.art.id) ?? s)
      : result.scores
    const key = (s: (typeof result.scores)[number]) =>
      sort === 'prob'
        ? s.probBeatBaseline
        : sort === 'max'
          ? s.max
          : sort === 'deltaEv'
            ? s.ev - result.baseline
            : s.ev
    return [...merged]
      .filter((s) => !potentialOnly || s.max > result.baseline)
      .sort((a, b) => key(b) - key(a))
      .slice(0, 50)
  }, [result, exactState, sort, potentialOnly])

  // Normalize rounded-to-zero so tiny negative deltas never show "-0".
  const fmt = (n: number) => {
    const r = Math.round(n)
    return (r === 0 ? 0 : r).toLocaleString(i18n.language, {
      maximumFractionDigits: 0,
    })
  }
  const pct = (n: number) => {
    const r = Math.round(n * 1000) / 10
    return `${(r === 0 ? 0 : r).toLocaleString(i18n.language, {
      maximumFractionDigits: 1,
    })}%`
  }

  return (
    <Paper sx={{ p: 1.5, pb: { xs: 10, sm: 1.5 } }} data-testid="upgradeOptPanel">
      <Typography variant="h6">{t('upgradeOptTitle')}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        {t(mode === 'reshape' ? 'upgradeOptReshapeNote' : 'upgradeOptNote')}
      </Typography>
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ mb: 1, flexWrap: 'wrap' }}
      >
        <Select
          size="small"
          value={mode}
          onChange={(e) => {
            const next = e.target.value as typeof mode
            setMode(next)
            // Reshape EV includes the piece itself; rank by gain.
            setSort(next === 'reshape' ? 'deltaEv' : 'ev')
          }}
          aria-label={t('upgradeOptMode')}
          data-testid="upgradeOptMode"
        >
          <MenuItem value="upgrade">{t('upgradeOptModeUpgrade')}</MenuItem>
          <MenuItem value="reshape">{t('upgradeOptModeReshape')}</MenuItem>
        </Select>
        {mode === 'reshape' && (
          <Select
            size="small"
            value={mintotal}
            onChange={(e) => setMintotal(Number(e.target.value) as 2 | 3 | 4)}
            aria-label={t('upgradeOptMintotal')}
            data-testid="upgradeOptMintotal"
          >
            <MenuItem value={2}>{t('upgradeOptMintotal2')}</MenuItem>
            <MenuItem value={3}>{t('upgradeOptMintotal3')}</MenuItem>
            <MenuItem value={4}>{t('upgradeOptMintotal4')}</MenuItem>
          </Select>
        )}
        <Select
          size="small"
          value={slot}
          onChange={(e) => setSlot(e.target.value as typeof slot)}
          aria-label={t('upgradeOptSlot')}
        >
          <MenuItem value="all">{t('upgradeOptAllSlots')}</MenuItem>
          {allArtifactSlotKeys.map((s) => (
            <MenuItem key={s} value={s}>
              <ArtifactSlotName slotKey={s} />
            </MenuItem>
          ))}
        </Select>
        {mode === 'upgrade' && (
        <Select
          size="small"
          value={rarity}
          onChange={(e) => setRarity(e.target.value as typeof rarity)}
          aria-label={t('upgradeOptRarity')}
        >
          <MenuItem value="5">5★</MenuItem>
          <MenuItem value="4">4★</MenuItem>
          <MenuItem value="all">{t('upgradeOptAllRarity')}</MenuItem>
        </Select>
        )}
        <Select
          size="small"
          value={setKey}
          onChange={(e) => setSetKey(e.target.value)}
          aria-label={t('upgradeOptSet')}
        >
          <MenuItem value="all">{t('upgradeOptAllSets')}</MenuItem>
          {setOptions.map((s) => (
            <MenuItem key={s} value={s}>
              <ArtifactSetName setKey={s} />
            </MenuItem>
          ))}
        </Select>
        <Select
          size="small"
          value={locked}
          onChange={(e) => setLocked(e.target.value as typeof locked)}
          aria-label={t('upgradeOptLocked')}
        >
          <MenuItem value="all">{t('upgradeOptLockedAll')}</MenuItem>
          <MenuItem value="locked">{t('upgradeOptLockedOnly')}</MenuItem>
          <MenuItem value="unlocked">{t('upgradeOptUnlockedOnly')}</MenuItem>
        </Select>
        <Select
          size="small"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label={t('upgradeOptSort')}
        >
          <MenuItem value="ev">{t('upgradeOptSortEv')}</MenuItem>
          <MenuItem value="prob">{t('upgradeOptSortProb')}</MenuItem>
          <MenuItem value="deltaEv">{t('upgradeOptSortDeltaEv')}</MenuItem>
          <MenuItem value="max">{t('upgradeOptSortMax')}</MenuItem>
        </Select>
        <FormControlLabel
          control={
            <Checkbox
              checked={potentialOnly}
              onChange={(e) => setPotentialOnly(e.target.checked)}
              data-testid="upgradeOptPotentialOnly"
            />
          }
          label={t('upgradeOptPotentialOnly')}
        />
        {mode === 'upgrade' && (
        <>
        <FormControlLabel
          control={
            <Checkbox
              checked={notMaxedOnly}
              onChange={(e) => setNotMaxedOnly(e.target.checked)}
            />
          }
          label={t('upgradeOptNotMaxed')}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={hideEquipped}
              onChange={(e) => setHideEquipped(e.target.checked)}
            />
          }
          label={t('upgradeOptHideEquipped')}
        />
        </>
        )}
      </Stack>
      {!result || !scores.length ? (
        <Typography color="text.secondary">{t('upgradeOptEmpty')}</Typography>
      ) : (
        <Stack spacing={1}>
          <Typography variant="body2">
            {t('upgradeOptBaseline', { value: fmt(result.baseline) })}
          </Typography>
          {exactTotal > 0 && exactDone < exactTotal && (
            <Typography
              variant="body2"
              color="text.secondary"
              data-testid="upgradeOptExactProgress"
            >
              {t('upgradeOptExactProgress', {
                done: exactDone,
                total: exactTotal,
              })}
            </Typography>
          )}
          {scores.map((s) => (
            <Box
              key={s.art.id}
              sx={{
                display: 'flex',
                gap: 1,
                flexWrap: 'wrap',
                alignItems: 'flex-start',
                pr: { xs: 7, sm: 0 },
              }}
              data-testid="upgradeOptRow"
            >
              <Box sx={{ width: { xs: '100%', sm: 300 }, maxWidth: '100%' }}>
                <ArtifactCard artifactId={s.art.id} />
              </Box>
              <Box sx={{ flex: 1, minWidth: 220 }}>
                <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {s.reshape ? (
                    <>
                      <Chip
                        size="small"
                        color="primary"
                        label={t('upgradeOptDustCost', {
                          count: s.reshape.dustCost,
                        })}
                        data-testid="upgradeOptDustBadge"
                      />
                      <Chip
                        size="small"
                        label={
                          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                            <span>{t('upgradeOptPair')}</span>
                            <ArtifactStatWithUnit statKey={s.reshape.pair[0]} />
                            <span>+</span>
                            <ArtifactStatWithUnit statKey={s.reshape.pair[1]} />
                          </Stack>
                        }
                        data-testid="upgradeOptPairBadge"
                      />
                      {s.reshape.estimated && (
                        <Chip
                          size="small"
                          color="warning"
                          label={t('upgradeOptReshapeEstimated')}
                          data-testid="upgradeOptEstimatedBadge"
                        />
                      )}
                    </>
                  ) : (
                    <Chip
                      size="small"
                      label={t('upgradeOptRollsLeft', { count: s.rolls })}
                    />
                  )}
                  {s.setChange.lost4 && (
                    <Chip
                      size="small"
                      color="warning"
                      label={
                        <>
                          {t('upgradeOptLose4')}{' '}
                          <ArtifactSetName setKey={s.setChange.lost4} />
                        </>
                      }
                    />
                  )}
                  {s.setChange.gained4 && (
                    <Chip
                      size="small"
                      color="success"
                      label={
                        <>
                          {t('upgradeOptGain4')}{' '}
                          <ArtifactSetName setKey={s.setChange.gained4} />
                        </>
                      }
                    />
                  )}
                  {s.setChange.lost2 && (
                    <Chip
                      size="small"
                      color="warning"
                      label={
                        <>
                          {t('upgradeOptLose2')}{' '}
                          <ArtifactSetName setKey={s.setChange.lost2} />
                        </>
                      }
                    />
                  )}
                  {s.setChange.gained2 && (
                    <Chip
                      size="small"
                      color="success"
                      label={
                        <>
                          {t('upgradeOptGain2')}{' '}
                          <ArtifactSetName setKey={s.setChange.gained2} />
                        </>
                      }
                    />
                  )}
                  {s.elixirCrafted && (
                    <Chip
                      size="small"
                      label={t(s.reshape ? 'upgradeOptReshapeElixir' : 'upgradeOptElixir')}
                      data-testid="upgradeOptElixirBadge"
                    />
                  )}
                  {s.astralMark && (
                    <Chip
                      size="small"
                      label={t('upgradeOptAstral')}
                      data-testid="upgradeOptAstralBadge"
                    />
                  )}
                  {s.ev < result.baseline && (
                    <Chip
                      size="small"
                      color="warning"
                      label={t(
                        s.max <= result.baseline
                          ? 'upgradeOptCannotBeatBaseline'
                          : 'upgradeOptBelowBaseline'
                      )}
                      data-testid="upgradeOptBelowBaselineBadge"
                    />
                  )}
                  <Chip
                    size="small"
                    variant="outlined"
                    label={t(
                      s.exact ? 'upgradeOptExact' : 'upgradeOptEstimate'
                    )}
                    data-testid="upgradeOptExactBadge"
                  />
                </Stack>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {t('upgradeOptCurrent')}: {fmt(s.current)} ·{' '}
                  {t('upgradeOptEv')}: {fmt(s.ev)}
                  {result.baseline > 0 &&
                    ` (${s.ev >= result.baseline ? '+' : ''}${pct(s.ev / result.baseline - 1)})`}{' '}
                  · {t('upgradeOptMax')}: {fmt(s.max)} ·{' '}
                  {t('upgradeOptProbBaseline')}: {pct(s.probBeatBaseline)}
                  {s.reshape &&
                    ` · ${t('upgradeOptProbSelf')}: ${pct(s.probBeat)}`}
                  {` · ${t('upgradeOptDeltaBaseline')}: ${s.ev >= result.baseline ? '+' : ''}${fmt(s.ev - result.baseline)}`}
                  {s.reshape &&
                    ` · ${t('upgradeOptDeltaSelf')}: ${s.ev >= s.current ? '+' : ''}${fmt(s.ev - s.current)}`}
                </Typography>
                {s.reshape && (
                  <Box sx={{ mt: 1, maxWidth: 300 }} data-testid="upgradeOptReshapePreview">
                    <Typography variant="caption" color="text.secondary">
                      {t('upgradeOptReshapePreview')}
                    </Typography>
                    <ArtifactCardObj
                      artifact={{
                        ...s.art,
                        location: '',
                        substats: s.reshape.expectedSubs.map((sub) => ({
                          key: sub.key,
                          value: sub.value,
                          accurateValue: sub.value,
                          rolls: [],
                          efficiency: 0,
                        })),
                      } as never}
                      hideLocation
                    />
                  </Box>
                )}
                {s.reshape && (
                  <>
                    <Button
                      size="small"
                      onClick={() =>
                        setExpandedId(
                          expandedId === s.art.id ? undefined : s.art.id
                        )
                      }
                      data-testid="upgradeOptPairsToggle"
                    >
                      {t(
                        expandedId === s.art.id
                          ? 'upgradeOptPairsHide'
                          : 'upgradeOptPairsShow'
                      )}
                    </Button>
                    {expandedId === s.art.id && (
                      <Stack spacing={0.25} data-testid="upgradeOptPairs">
                        <Typography variant="caption" color="text.secondary">
                          {t('upgradeOptPairsNote')}
                        </Typography>
                        {[...s.reshape.pairs]
                          .sort((a, b) => b.ev - a.ev)
                          .map((pair) => (
                            <Typography
                              key={pair.pair.join('+')}
                              variant="body2"
                              color="text.secondary"
                              component="div"
                            >
                              <Stack
                                direction="row"
                                spacing={0.5}
                                component="span"
                                useFlexGap
                                sx={{ flexWrap: 'wrap', alignItems: 'center' }}
                              >
                                <ArtifactStatWithUnit statKey={pair.pair[0]} />
                                <span>+</span>
                                <ArtifactStatWithUnit statKey={pair.pair[1]} />
                                <span aria-hidden>·</span>
                                <span>
                                  {`${t('upgradeOptEv')} ${fmt(pair.ev)} · ${t('upgradeOptProbBaseline')} ${pct(pair.probBeatBaseline)} · ${t('upgradeOptProbSelf')} ${pct(pair.probBeat)} · ${t('upgradeOptMax')} ${fmt(pair.max)}`}
                                </span>
                                <span data-testid="upgradeOptPairPreview">
                                  {pair.expectedSubs.map((sub) => (
                                    <span key={sub.key}>
                                      <ArtifactStatWithUnit statKey={sub.key} />{' '}
                                      {sub.value.toLocaleString(i18n.language, {
                                        maximumFractionDigits: 1,
                                      })}{' '}
                                    </span>
                                  ))}
                                </span>
                              </Stack>
                            </Typography>
                          ))}
                      </Stack>
                    )}
                  </>
                )}
              </Box>
            </Box>
          ))}
        </Stack>
      )}
    </Paper>
  )
}
