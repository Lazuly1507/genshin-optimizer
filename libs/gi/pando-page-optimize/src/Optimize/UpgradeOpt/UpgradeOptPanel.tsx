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
  ArtifactSetName,
  ArtifactSlotName,
} from '@genshin-optimizer/gi/ui'
import {
  Box,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
} from '@mui/material'
import { useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  loadoutGearOverride,
  useResolvedMemberGear,
} from '../../hooks/useResolvedMemberGear'
import { rollsRemaining, scoreUpgrades } from './upgradeOpt'

type SortKey = 'ev' | 'prob' | 'deltaEv' | 'max'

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
      if (rarity !== 'all' && a.rarity !== Number(rarity)) return false
      if (notMaxedOnly && a.level >= (artMaxLevel[a.rarity] ?? 20))
        return false
      if (hideEquipped && a.location) return false
      if (setKey !== 'all' && a.setKey !== setKey) return false
      if (locked === 'locked' && !a.lock) return false
      if (locked === 'unlocked' && a.lock) return false
      return rollsRemaining(a) > 0
    })
    return scoreUpgrades({
      calc,
      frames,
      weapon: weapons.find((w) => w.id === baselineWeaponId),
      equipped,
      candidates,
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
  ])

  const scores = useMemo(() => {
    if (!result) return []
    const key = (s: (typeof result.scores)[number]) =>
      sort === 'prob'
        ? s.probBeat
        : sort === 'max'
          ? s.max
          : sort === 'deltaEv'
            ? s.ev - s.current
            : s.ev
    return [...result.scores].sort((a, b) => key(b) - key(a)).slice(0, 50)
  }, [result, sort])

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
        {t('upgradeOptNote')}
      </Typography>
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ mb: 1, flexWrap: 'wrap' }}
      >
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
      </Stack>
      {!result || !scores.length ? (
        <Typography color="text.secondary">{t('upgradeOptEmpty')}</Typography>
      ) : (
        <Stack spacing={1}>
          <Typography variant="body2">
            {t('upgradeOptBaseline', { value: fmt(result.baseline) })}
          </Typography>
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
                  <Chip
                    size="small"
                    label={t('upgradeOptRollsLeft', { count: s.rolls })}
                  />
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
                      label={t('upgradeOptElixir')}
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
                  · {t('upgradeOptMax')}:{' '}
                  {fmt(s.max)} · {t('upgradeOptProb')}: {pct(s.probBeat)}
                  {sort === 'deltaEv' &&
                    ` · ΔEV: ${s.ev >= s.current ? '+' : ''}${fmt(s.ev - s.current)}`}
                </Typography>
              </Box>
            </Box>
          ))}
        </Stack>
      )}
    </Paper>
  )
}
