import { valueString } from '@genshin-optimizer/common/util'
import {
  CharacterContext,
  useDatabase,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import {
  pandoTeamAlreadyOnField,
  useEquippedOptTargetValue,
} from '@genshin-optimizer/gi/formula-ui'
import { Box, ToggleButton, Tooltip, Typography } from '@mui/material'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

export function ForceOnFieldToggleView({
  on,
  alreadyOnField,
  value,
  onToggle,
}: {
  on: boolean
  alreadyOnField: boolean
  /** Equipped-build target value in the current context, if there is one. */
  value: number | undefined
  onToggle: (on: boolean) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    // Inline flex: the row stretches every child (`flex: 1 1 auto`), this
    // chip plus its preview must keep their natural width.
    <Box
      style={{ flex: '0 1 auto' }}
      sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
    >
      <Tooltip
        title={t(
          alreadyOnField ? 'forceOnFieldAlready' : 'forceOnFieldTooltip'
        )}
      >
        {/* span so the tooltip still shows while the button is disabled */}
        <span>
          <ToggleButton
            value="forceOnField"
            // Effective state: already on-field reads as on, whatever the
            // stored flag says (forcing is a no-op then).
            selected={alreadyOnField || on}
            disabled={alreadyOnField}
            onChange={() => onToggle(!on)}
            sx={{ textWrap: 'nowrap', height: '100%' }}
          >
            {t('forceOnField')}
          </ToggleButton>
        </span>
      </Tooltip>
      {value !== undefined && Number.isFinite(value) ? (
        <Typography
          variant="body2"
          data-testid="forceOnFieldPreview"
          sx={{ textWrap: 'nowrap' }}
        >
          {t('forceOnFieldPreview', { value: valueString(value, '') })}
        </Typography>
      ) : null}
    </Box>
  )
}

/**
 * Per-target `forceOnField`: the optimization target and the stat filters
 * are evaluated as if the optimized character were on-field, so they
 * receive on-field-only buffs while the saved team and stats table keep
 * the team context. The preview is the equipped build's target value in
 * the same context the solver objective uses, so toggling moves it immediately.
 */
export function ForceOnFieldToggle() {
  const database = useDatabase()
  const pandoTeam = useRequiredPandoTeam()
  const { character } = useContext(CharacterContext)
  const value = useEquippedOptTargetValue()
  return (
    <ForceOnFieldToggleView
      on={pandoTeam.forceOnField}
      alreadyOnField={pandoTeamAlreadyOnField(pandoTeam)}
      value={value}
      onToggle={(forceOnField) =>
        database.pandoTeams.set(character.key, { forceOnField })
      }
    />
  )
}
