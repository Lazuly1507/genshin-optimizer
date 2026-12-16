import { CardThemed } from '@genshin-optimizer/common/ui'
import {
  getStoredThemeMode,
  themeModeStorageKey,
} from '@genshin-optimizer/gi/theme'
import type { ThemeMode } from '@genshin-optimizer/gi/theme'
import {
  Box,
  Button,
  CardContent,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export default function ThemeCard() {
  const { t } = useTranslation(['settings'])
  const [mode, setMode] = useState<ThemeMode>(getStoredThemeMode)
  const choose = (next: ThemeMode) => {
    setMode(next)
    try {
      localStorage.setItem(themeModeStorageKey, next)
    } catch {
      // storage unavailable; still apply for this session via event below
    }
    window.dispatchEvent(new Event('go-theme-mode-change'))
  }
  return (
    <CardThemed>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="subtitle1">{t('themeCard.title')}</Typography>
        <Typography variant="body2" color="text.secondary">
          {t('themeCard.desc')}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant={mode === 'glass' ? 'contained' : 'outlined'}
            onClick={() => choose('glass')}
            aria-pressed={mode === 'glass'}
          >
            {t('themeCard.glass')}
          </Button>
          <Button
            variant={mode === 'classic' ? 'contained' : 'outlined'}
            onClick={() => choose('classic')}
            aria-pressed={mode === 'classic'}
          >
            {t('themeCard.classic')}
          </Button>
        </Box>
      </CardContent>
    </CardThemed>
  )
}
