import { useRequiredPandoTeam } from '@genshin-optimizer/gi/db-ui'
import { pandoTeamForceOnFieldPreset } from '@genshin-optimizer/gi/formula-ui'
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
 * Context label shown only while `forceOnField` is effective. Effectiveness
 * comes from `pandoTeamForceOnFieldPreset`, the same derivation the solver
 * caller, the equipped-value preview and the toggle use: it is defined
 * exactly when the flag is on and the optimized character is off-field in
 * the saved team, so the label can never disagree with the context the
 * stat filters and the optimization target are actually evaluated in. The
 * stats table itself always stays in the team context.
 */
export function ForceOnFieldContextNote({
  variant,
}: {
  variant: keyof typeof notes
}) {
  const { t } = useTranslation('page_optimize')
  const pandoTeam = useRequiredPandoTeam()
  if (!pandoTeamForceOnFieldPreset(pandoTeam)) return null
  const { key, testId } = notes[variant]
  return (
    <Chip
      size="small"
      color="info"
      variant="outlined"
      data-testid={testId}
      label={t(key)}
      sx={{
        height: 'auto',
        alignSelf: 'flex-start',
        '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 },
      }}
    />
  )
}
