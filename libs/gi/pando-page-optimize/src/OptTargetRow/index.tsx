import {
  CharacterContext,
  useDatabase,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { useResolvedOptTarget } from '@genshin-optimizer/gi/formula-ui'
import { Box, Stack, ToggleButton, Tooltip } from '@mui/material'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Beta7350Selector } from './Beta7350Selector'
import { CritModeSelector } from './CritModeSelector'
import { DimensionSelector } from './DimensionSelector'
import { ForceOnFieldToggle } from './ForceOnFieldToggle'
import { MultiOptPanel } from './MultiOptPanel'
import { OptSelector } from './OptSelector'

export function OptTargetRow() {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const team = useRequiredPandoTeam()
  const { character } = useContext(CharacterContext)
  const { ref: singleRef } = useResolvedOptTarget()
  const { enabled, rows } = team.multiOpt
  return (
    <Stack spacing={1}>
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          flexWrap: 'wrap',
          '& > *': { flex: '1 1 auto', minWidth: 0 },
        }}
      >
        {/* Enabled: the rows ARE the target, so the single selector, its
            dimension and its field chip step aside; crit mode and the beta
            gate stay, they are global to every row. */}
        {!enabled && <OptSelector />}
        {!enabled && <DimensionSelector />}
        <CritModeSelector />
        <Beta7350Selector />
        {!enabled && <ForceOnFieldToggle />}
        <Box style={{ flex: '0 1 auto' }}>
          <Tooltip title={t('multiOptTooltip')}>
            <ToggleButton
              value="multiOpt"
              data-testid="multiOptToggle"
              selected={enabled}
              onChange={() =>
                database.pandoTeams.setMultiOpt(character.key, {
                  enabled: !enabled,
                  // First enable seeds the current single target, so the
                  // objective does not change under the user; stored rows
                  // are kept untouched across off/on.
                  rows:
                    !enabled && !rows.length && singleRef
                      ? [
                          {
                            id: 'single',
                            ref: singleRef,
                            weight: 1,
                            field: team.forceOnField ? 'onField' : 'team',
                            reaction: 'team',
                          },
                        ]
                      : rows,
                })
              }
              sx={{
                textWrap: 'nowrap',
                height: '100%',
                '&.Mui-selected': {
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  '&:hover': { bgcolor: 'primary.dark' },
                },
              }}
            >
              {t('multiOpt')}
            </ToggleButton>
          </Tooltip>
        </Box>
      </Box>
      {enabled && <MultiOptPanel />}
    </Stack>
  )
}
