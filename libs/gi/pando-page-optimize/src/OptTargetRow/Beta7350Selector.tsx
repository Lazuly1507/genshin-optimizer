import { SolidToggleButtonGroup } from '@genshin-optimizer/common/ui'
import {
  CharacterContext,
  useDatabase,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { Box, ToggleButton, Tooltip } from '@mui/material'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

type Beta7350Mode = 'beta' | 'official'

/**
 * Per-character beta 7.3.50 gate, stored on the Pando team (default on,
 * including old saves) and injected into every calc by CharCalcProvider.
 * Both states stay visible so the active dataset is never ambiguous.
 */
export function Beta7350Selector() {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const pandoTeam = useRequiredPandoTeam()
  const { character } = useContext(CharacterContext)
  return (
    <Tooltip title={t('beta7350Tooltip')}>
      <Box sx={{ display: 'flex' }}>
        <SolidToggleButtonGroup
          exclusive
          fullWidth
          aria-label={t('beta7350Label')}
          value={pandoTeam.beta7350 ? 'beta' : 'official'}
          onChange={(_, mode: Beta7350Mode | null) => {
            if (!mode) return
            database.pandoTeams.set(character.key, {
              beta7350: mode === 'beta',
            })
          }}
          sx={{ height: '100%' }}
        >
          <ToggleButton value="beta" sx={{ textWrap: 'nowrap' }}>
            {t('beta7350_beta')}
          </ToggleButton>
          <ToggleButton value="official" sx={{ textWrap: 'nowrap' }}>
            {t('beta7350_official')}
          </ToggleButton>
        </SolidToggleButtonGroup>
      </Box>
    </Tooltip>
  )
}
