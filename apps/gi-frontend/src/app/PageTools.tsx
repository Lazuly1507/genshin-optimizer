import { CardThemed } from '@genshin-optimizer/common/ui'
import { Box, Button, CardContent, Grid, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'

/**
 * M3e Tools & data-entry guide. Deliberately a light index, not a port
 * of the legacy tools page (recharts/sheets): every card points at the
 * real Pando page that does the work, so nothing here can drift from
 * the actual import/edit flows.
 */
const cards = [
  { key: 'good', to: '/settings' },
  { key: 'scanner', to: '/scanner' },
  { key: 'manual', to: '/artifacts' },
  { key: 'backup', to: '/settings' },
  { key: 'beta', to: '/settings' },
  { key: 'optimize', to: '/optimize' },
] as const

export default function PageTools() {
  const { t } = useTranslation('ui')
  return (
    <Box sx={{ my: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <CardThemed>
        <CardContent>
          <Typography variant="h6">{t('tabs.tools')}</Typography>
          <Typography>{t('pandoTools.intro')}</Typography>
        </CardContent>
      </CardThemed>
      <Grid container spacing={1}>
        {cards.map(({ key, to }) => (
          <Grid key={key} size={{ xs: 12, sm: 6, lg: 4 }}>
            <CardThemed sx={{ height: '100%' }}>
              <CardContent
                sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
              >
                <Typography variant="subtitle1">
                  {t(`pandoTools.${key}.title`)}
                </Typography>
                <Typography variant="body2">
                  {t(`pandoTools.${key}.body`)}
                </Typography>
                <Button
                  component={RouterLink}
                  to={to}
                  size="small"
                  variant="outlined"
                  sx={{ alignSelf: 'flex-start', mt: 'auto' }}
                >
                  {t(`pandoTools.${key}.action`)}
                </Button>
              </CardContent>
            </CardThemed>
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
