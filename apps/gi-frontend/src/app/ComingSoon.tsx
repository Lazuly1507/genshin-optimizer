import { CardThemed } from '@genshin-optimizer/common/ui'
import { Button, CardContent, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'

/**
 * M3a lazy placeholder for routes whose page lands in a later M3 step
 * (M3b artifacts, M3c weapons/characters, M3d tools/scanner). One tiny
 * shared chunk; each step replaces its route with the real lazy page.
 */
export default function ComingSoon({ tab }: { tab: string }) {
  const { t } = useTranslation('ui')
  return (
    <CardThemed sx={{ my: 1 }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6">{t(`tabs.${tab}`)}</Typography>
        <Typography>
          {t(tab === 'scanner' ? 'scannerHint' : 'comingSoon')}
        </Typography>
        <Button
          component={RouterLink}
          nativeButton={false}
          to="/optimize"
          color="info"
          sx={{ alignSelf: 'flex-start' }}
        >
          {t('tabs.optimize')}
        </Button>
      </CardContent>
    </CardThemed>
  )
}
