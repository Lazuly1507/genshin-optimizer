import type { CardProps, Palette, PaletteColor } from '@mui/material'
import { Card, styled } from '@mui/material'

export type CardBackgroundColor = 'light' | 'dark' | 'normal'
const bgMap = {
  light: 'contentLight',
  dark: 'contentDark',
  normal: 'contentNormal',
} as const

interface StyledCardProps extends CardProps {
  bgt?: CardBackgroundColor | string
}
/**
 * A colored Card that is by default `contentNormal` colored.
 *
 * Use bgt=["light", "dark"] to use [`contentLight`, `contentDark`]
 */
export const CardThemed = styled(Card, {
  shouldForwardProp: (prop) => prop !== 'bgt',
})<StyledCardProps>(({ theme, bgt }) => {
  const palette = (
    bgt && bgt in bgMap
      ? bgMap[bgt as CardBackgroundColor]
      : (bgt ?? 'contentNormal')
  ) as keyof Palette
  const paletteColor = theme.palette[palette] as PaletteColor
  const glass = theme.palette.mode === 'light'
  return {
    backgroundColor: paletteColor?.main,
    ...(glass
      ? {
          borderRadius: 24,
          border: '1px solid rgba(11,60,110,0.14)',
          boxShadow: '0 8px 28px rgba(31,90,160,0.10)',
          color: theme.palette.text.primary,
        }
      : {}),
  }
})
