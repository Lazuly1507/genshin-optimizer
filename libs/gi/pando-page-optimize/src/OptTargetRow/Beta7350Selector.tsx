import { SolidToggleButtonGroup } from '@genshin-optimizer/common/ui'
import {
  CharacterContext,
  usePandoTeamWriter,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { Box, ToggleButton, Tooltip } from '@mui/material'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

type Beta7350Mode = 'beta' | 'official'

/** The toggle itself, shared by a character tab and the team setup tab
 * (the gate is team-level, so both edit the same stored field). */
export function Beta7350SelectorView({
  beta7350,
  onChange,
}: {
  beta7350: boolean
  onChange: (beta7350: boolean) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <Tooltip title={t('beta7350Tooltip')}>
      <Box sx={{ display: 'flex' }}>
        <SolidToggleButtonGroup
          exclusive
          fullWidth
          aria-label={t('beta7350Label')}
          value={beta7350 ? 'beta' : 'official'}
          onChange={(_, mode: Beta7350Mode | null) => {
            if (mode) onChange(mode === 'beta')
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

/**
 * Team beta 7.3.50 gate, stored on the Pando team (default on, including
 * old saves) and injected into every calc by CharCalcProvider. Both states
 * stay visible so the active dataset is never ambiguous.
 */
export function Beta7350Selector() {
  const pandoTeam = useRequiredPandoTeam()
  const { character } = useContext(CharacterContext)
  const writer = usePandoTeamWriter(character.key)
  return (
    <Beta7350SelectorView
      beta7350={pandoTeam.beta7350}
      onChange={(beta7350) => writer.set({ beta7350 })}
    />
  )
}
