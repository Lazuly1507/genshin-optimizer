import { CardThemed, NumberInputLazy } from '@genshin-optimizer/common/ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import type { PandoBonusStatKey, PandoTeam } from '@genshin-optimizer/gi/db'
import { pandoBonusStatKeys } from '@genshin-optimizer/gi/db'
import { useDatabase } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx } from '@genshin-optimizer/gi/formula-ui'
import {
  Box,
  Button,
  CardContent,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'

/** M1c manual bonus stats ("Buff Khác") for the optimized character:
 * external effects the calc does not model (food, Abyss blessings).
 * Values are stored and shown in the oracle units — percent points for
 * `_` keys, flat otherwise — and injected once in `CharCalcProvider`. */
export function BonusStatsSection({
  characterKey,
  pandoTeam,
}: {
  characterKey: CharacterKey
  pandoTeam: PandoTeam
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { bonusStats } = pandoTeam
  const label = (key: PandoBonusStatKey) => {
    const ele = allElementWithPhyKeys.find((e) => key === `${e}_dmg_`)
    return ele
      ? t('bonusEleDmg', { element: t(`element_${ele}`) })
      : t(`bonus_${key}`)
  }
  const active = pandoBonusStatKeys.filter((k) => k in bonusStats)
  const available = pandoBonusStatKeys.filter((k) => !(k in bonusStats))

  return (
    <CardThemed bgt="light" sx={pandoCardSx}>
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="subtitle1">{t('bonusStats')}</Typography>
          <Typography variant="caption">{t('bonusStatsNote')}</Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {active.map((key) => (
              <Box key={key} sx={{ display: 'flex', flexDirection: 'column' }}>
                <NumberInputLazy
                  label={label(key)}
                  float
                  value={bonusStats[key] ?? 0}
                  slotProps={{
                    htmlInput: { step: 1, sx: { width: '8em' } },
                  }}
                  onChange={(v) =>
                    database.pandoTeams.setBonusStat(characterKey, key, v)
                  }
                />
                <Button
                  size="small"
                  aria-label={`${t('bonusRemove')} ${label(key)}`}
                  onClick={() =>
                    database.pandoTeams.setBonusStat(
                      characterKey,
                      key,
                      undefined
                    )
                  }
                >
                  {t('bonusRemove')}
                </Button>
              </Box>
            ))}
          </Box>
          {!!available.length && (
            <TextField
              select
              size="small"
              label={t('bonusAdd')}
              value=""
              onChange={(e) =>
                database.pandoTeams.setBonusStat(
                  characterKey,
                  e.target.value as PandoBonusStatKey,
                  0
                )
              }
              sx={{ minWidth: '14em', alignSelf: 'flex-start' }}
            >
              {available.map((key) => (
                <MenuItem key={key} value={key}>
                  {label(key)}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Stack>
      </CardContent>
    </CardThemed>
  )
}
