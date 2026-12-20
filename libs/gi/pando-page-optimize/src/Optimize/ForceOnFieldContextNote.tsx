import { useOptTargetDerivation } from '@genshin-optimizer/gi/formula-ui'
import { Chip } from '@mui/material'
import { useTranslation } from 'react-i18next'

const notes = {
  statFilter: {
    key: 'forceOnFieldStatFilterNote',
    testId: 'forceOnFieldStatFilterNote',
  },
  buildDetail: {
    key: 'forceOnFieldBuildDetailNote',
    testId: 'forceOnFieldBuildDetailNote',
  },
  // The sticky stats table is a stats table in the team context too, so the
  // build-detail wording applies verbatim; only the test id differs.
  stickyStats: {
    key: 'forceOnFieldBuildDetailNote',
    testId: 'forceOnFieldStickyStatsNote',
  },
} as const

/**
 * Context label shown only while a forced on-field context is effective.
 * Effectiveness comes from the one objective derivation the solver caller
 * and the previews use, so the label can never disagree with the context
 * the stat filters and the objective are actually evaluated in:
 * - one forced frame (single target, or one weighted Multi-Opt row): the
 *   filters follow it on-field, the old wording;
 * - several frames with a forced row among them: only that row is
 *   on-field, the filters stay in the team context, and the note says so
 *   instead of claiming the filters moved.
 * The stats table itself always stays in the team context.
 */
export function ForceOnFieldContextNote({
  variant,
}: {
  variant: keyof typeof notes
}) {
  const { t } = useTranslation('page_optimize')
  const { frames, rows } = useOptTargetDerivation()
  const singleForced = frames.length === 1 && !!frames[0]?.preset
  // The one weighted row behind a single explicit-preset frame: an
  // `offField` row (nobody on-field) must not be labelled on-field.
  const singleOff =
    singleForced && rows.find((r) => r.weight > 0)?.fieldContext === 'offField'
  const mixedForced = !singleForced && rows.some((r) => r.preset)
  if (!singleForced && !mixedForced) return null
  const { key, testId } = notes[variant]
  return (
    <Chip
      size="small"
      color="info"
      variant="outlined"
      data-testid={testId}
      label={t(
        mixedForced
          ? variant === 'statFilter'
            ? 'multiOptStatFilterTeamNote'
            : 'multiOptBuildDetailNote'
          : singleOff
            ? variant === 'statFilter'
              ? 'multiOptOffFieldStatFilterNote'
              : 'multiOptOffFieldBuildDetailNote'
            : key
      )}
      sx={{
        height: 'auto',
        alignSelf: 'flex-start',
        '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 },
      }}
    />
  )
}
