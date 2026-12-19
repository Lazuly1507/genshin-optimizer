import { Box } from '@mui/material'
import { Beta7350Selector } from './Beta7350Selector'
import { CritModeSelector } from './CritModeSelector'
import { DimensionSelector } from './DimensionSelector'
import { ForceOnFieldToggle } from './ForceOnFieldToggle'
import { OptSelector } from './OptSelector'

export function OptTargetRow() {
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1,
        flexWrap: 'wrap',
        '& > *': { flex: '1 1 auto', minWidth: 0 },
      }}
    >
      <OptSelector />
      <DimensionSelector />
      <CritModeSelector />
      <Beta7350Selector />
      <ForceOnFieldToggle />
    </Box>
  )
}
