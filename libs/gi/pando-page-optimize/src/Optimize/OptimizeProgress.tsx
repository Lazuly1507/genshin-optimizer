import type { Progress } from '@genshin-optimizer/game-opt/solver'
import { Box, LinearProgress, Typography } from '@mui/material'
import { useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Solver progress, kept out of the Optimize component's state.
 *
 * The solver reports progress every ~50ms while it runs. As state of the
 * component that also renders the filter grid, every report re-rendered
 * the whole grid and its cards, although only the bar and the counters
 * change. Only `OptimizeProgress` subscribes here, so a report re-renders
 * that alone; the filter grid still re-renders from its own inputs, since
 * nothing about it is memoized away.
 */
export interface ProgressStore {
  set: (progress: Progress | undefined) => void
  subscribe: (listener: () => void) => () => void
  get: () => Progress | undefined
}

export function createProgressStore(): ProgressStore {
  let progress: Progress | undefined
  const listeners = new Set<() => void>()
  return {
    set: (next) => {
      progress = next
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => progress,
  }
}

export function OptimizeProgress({ store }: { store: ProgressStore }) {
  const progress = useSyncExternalStore(store.subscribe, store.get, store.get)
  return progress ? <ProgressIndicator progress={progress} /> : null
}

function Monospace({ value }: { value: number }): JSX.Element {
  const { i18n } = useTranslation('page_optimize')
  const str = value.toLocaleString(i18n.language)
  return (
    <Box component="span" sx={{ fontFamily: 'Monospace', display: 'inline' }}>
      {str}
    </Box>
  )
}

function ProgressIndicator(props: { progress: Progress }) {
  const { t } = useTranslation('page_optimize')
  const { computed, remaining, skipped, total } = props.progress
  const unskipped = computed + remaining

  const unskippedRatio = Math.log1p(unskipped) / Math.log1p(total)
  const remRatio = (remaining / unskipped) * unskippedRatio
  return (
    <Box>
      <Typography>
        {t('computed')}: <Monospace value={computed} /> /{' '}
        <Monospace value={unskipped} />{' '}
      </Typography>
      <Typography>
        {t('computedSkipped')}: <Monospace value={computed + skipped} /> /{' '}
        <Monospace value={total} />
      </Typography>
      <LinearProgress
        variant="determinate"
        value={(1 - remRatio) * 100}
        sx={{ height: 10, borderRadius: 5 }}
      />
    </Box>
  )
}
