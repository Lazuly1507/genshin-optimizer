import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Shared dim labels for opt chrome. GI dims are listing `q`
 * (`dmg`/`special`/`heal`/`shield`/`param`/`final`/`common`, the whole
 * `CATALOG_DIM_ORDER`). Localized in `sheet.dimLabel` (vi/en/chs) —
 * the old hard-coded English map left "DMG"/"Heal"/"Param" in the
 * stat table, dimension selector and builds header (M1.6b).
 */
export const DIM_LABEL_KEYS = [
  'dmg',
  'special',
  'heal',
  'shield',
  'param',
  'final',
  'common',
] as const

export function useDimLabel(): (dim: string) => string {
  const { t, i18n } = useTranslation('sheet')
  return useCallback(
    (dim: string) =>
      i18n.exists(`dimLabel.${dim}`, { ns: 'sheet' })
        ? t(`dimLabel.${dim}`)
        : dim,
    [t, i18n]
  )
}
