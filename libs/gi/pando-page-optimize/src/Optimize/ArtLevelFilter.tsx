import { CardThemed } from '@genshin-optimizer/common/ui'
import { PandoOptConfigContext, useDatabase } from '@genshin-optimizer/gi/db-ui'
import { ArtifactLevelSlider } from '@genshin-optimizer/gi/ui'
import {
  CardContent,
  Divider,
  MenuItem,
  Select,
  Typography,
} from '@mui/material'
import { memo, useContext } from 'react'
import { useTranslation } from 'react-i18next'

export const ArtLevelFilter = memo(function ArtLevelFilter({
  disabled = false,
}: {
  disabled?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { optConfigId, optConfig } = useContext(PandoOptConfigContext)
  return (
    <CardThemed bgt="light">
      <CardContent sx={{ display: 'flex', gap: 1 }}>
        <Typography sx={{ fontWeight: 'bold' }}>
          {t('artLevelFilter')}
        </Typography>
      </CardContent>
      <Divider />
      <ArtifactLevelSlider
        levelLow={optConfig.levelLow}
        levelHigh={optConfig.levelHigh}
        setLow={(levelLow) =>
          database.pandoOptConfigs.set(optConfigId, { levelLow })
        }
        setHigh={(levelHigh) =>
          database.pandoOptConfigs.set(optConfigId, { levelHigh })
        }
        setBoth={(levelLow, levelHigh) =>
          database.pandoOptConfigs.set(optConfigId, {
            levelLow,
            levelHigh,
          })
        }
        disabled={disabled}
      />
      <Divider />
      <CardContent
        sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Typography variant="body2" sx={{ flex: 1, minWidth: 140 }}>
          {t('assumeMainStatLevel')}
        </Typography>
        <Select
          size="small"
          disabled={disabled}
          value={optConfig.mainStatAssumptionLevel}
          data-testid="assumeMainStatLevel"
          onChange={(e) =>
            database.pandoOptConfigs.set(optConfigId, {
              mainStatAssumptionLevel: e.target.value as never,
            })
          }
        >
          {[0, 4, 8, 12, 16, 20].map((lvl) => (
            <MenuItem key={lvl} value={lvl}>
              {lvl ? `+${lvl}` : t('assumeMainStatOff')}
            </MenuItem>
          ))}
        </Select>
      </CardContent>
    </CardThemed>
  )
})
