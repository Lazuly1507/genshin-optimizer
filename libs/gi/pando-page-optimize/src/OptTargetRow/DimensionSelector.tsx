import {
  CharacterContext,
  usePandoTeamWriter,
} from '@genshin-optimizer/gi/db-ui'
import { withDim } from '@genshin-optimizer/gi/formula'
import {
  useDimLabel,
  useResolvedOptTarget,
} from '@genshin-optimizer/gi/formula-ui'
import { ToggleButton, ToggleButtonGroup } from '@mui/material'
import { useContext } from 'react'

export function DimensionSelector() {
  const { character } = useContext(CharacterContext)
  const writer = usePandoTeamWriter(character.key)
  const { ref, entry } = useResolvedOptTarget()
  const dimLabel = useDimLabel()
  const dims = entry ? Object.keys(entry.dims) : []
  if (!ref || !entry || dims.length < 2) return null

  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={ref.dim}
      onChange={(_, dim: string | null) => {
        if (!dim || dim === ref.dim) return
        const next = withDim(ref, dim)
        if (next) writer.set({ ref: next })
      }}
      sx={{ flexShrink: 0 }}
    >
      {dims.map((dim) => (
        <ToggleButton key={dim} value={dim}>
          {dimLabel(dim)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
