import { CardThemed, NumberInputLazy } from '@genshin-optimizer/common/ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import {
  allAmplifyingReactionKeys,
  allCatalyzeReactionKeys,
  allElementWithPhyKeys,
} from '@genshin-optimizer/gi/consts'
import type { PandoTeam } from '@genshin-optimizer/gi/db'
import {
  pandoEnemyResDefault,
  pandoEnemyResImmunity,
} from '@genshin-optimizer/gi/db'
import { usePandoTeamWriter } from '@genshin-optimizer/gi/db-ui'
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

/** Stored fraction (0.1) -> displayed percent (10), like the legacy
 * `EnemyEditor`. Rounded so 0.29 does not render as 28.999999999999996. */
const toPercent = (fraction: number) => Math.round(fraction * 10000) / 100

/** The two writes this section makes; the team setup tab passes a
 * team-level writer, a character tab uses its projection writer. */
export type EnemyStatsWriter = Pick<
  ReturnType<typeof usePandoTeamWriter>,
  'set' | 'setEnemyRes'
>

export function EnemyStatsSection({
  characterKey,
  pandoTeam,
  writer: writerProp,
  showReactions = true,
}: {
  characterKey: CharacterKey
  pandoTeam: PandoTeam
  writer?: EnemyStatsWriter
  /** Amp/catalyze belong to one member's config, not the team, so the
   * team setup tab hides them (they stay on every character tab). */
  showReactions?: boolean
}) {
  const { t } = useTranslation('page_optimize')
  const ownWriter = usePandoTeamWriter(characterKey)
  const writer = writerProp ?? ownWriter
  const set = (patch: Partial<PandoTeam>) => writer.set(patch)

  return (
    <CardThemed bgt="light" sx={pandoCardSx}>
      <CardContent>
        <Stack spacing={1}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <NumberInputLazy
              label={t('enemyLevel')}
              value={pandoTeam.enemyLvl}
              slotProps={{
                htmlInput: { min: 1, max: 200, sx: { width: '5em' } },
              }}
              onChange={(v) => set({ enemyLvl: v })}
            />
            {/* 10em, not 6em: the MUI floating label is clipped to the
                input width ("Giảm Phòng Ng…" in vi, M1.5a). */}
            <NumberInputLazy
              label={t('enemyDefRed')}
              float
              value={toPercent(pandoTeam.enemyDefRed_)}
              slotProps={{
                htmlInput: { min: 0, max: 100, step: 5, sx: { width: '10em' } },
              }}
              onChange={(v) => set({ enemyDefRed_: v / 100 })}
            />
            <NumberInputLazy
              label={t('enemyDefIgn')}
              float
              value={toPercent(pandoTeam.enemyDefIgn)}
              slotProps={{
                htmlInput: { min: 0, max: 100, step: 5, sx: { width: '10em' } },
              }}
              onChange={(v) => set({ enemyDefIgn: v / 100 })}
            />
          </Box>
          {/* Base RES per element + Physical (M1b), same list, 10% default
              and immunity toggle as the legacy EnemyEditor. */}
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {allElementWithPhyKeys.map((ele) => {
              const value = pandoTeam.enemyRes[ele]
              const immune = value === pandoEnemyResImmunity
              const label = t('enemyResEle', { element: t(`element_${ele}`) })
              return (
                <Box
                  key={ele}
                  sx={{ display: 'flex', flexDirection: 'column' }}
                >
                  {immune ? (
                    <TextField
                      label={label}
                      value="∞"
                      disabled
                      slotProps={{ htmlInput: { sx: { width: '6em' } } }}
                    />
                  ) : (
                    <NumberInputLazy
                      label={label}
                      float
                      value={toPercent(value)}
                      slotProps={{
                        htmlInput: {
                          min: -200,
                          max: 1000,
                          step: 5,
                          sx: { width: '6em' },
                        },
                      }}
                      onChange={(v) => writer.setEnemyRes(ele, v / 100)}
                    />
                  )}
                  <Button
                    size="small"
                    variant={immune ? 'contained' : 'text'}
                    aria-pressed={immune}
                    onClick={() =>
                      writer.setEnemyRes(
                        ele,
                        immune ? pandoEnemyResDefault : pandoEnemyResImmunity
                      )
                    }
                  >
                    {t('enemyResImmunity')}
                  </Button>
                </Box>
              )
            })}
          </Box>
          <Typography variant="caption">{t('enemyResNote')}</Typography>
          {/* 14em: 10em clipped the vi floating label to
              "Phản ứng khuếc..." (M1.6b). */}
          {showReactions && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <TextField
                select
                size="small"
                label={t('enemyAmp')}
                value={pandoTeam.amp}
                onChange={(e) =>
                  set({ amp: e.target.value as PandoTeam['amp'] })
                }
                sx={{ flex: '1 1 14em', minWidth: '14em' }}
              >
                <MenuItem value="">{t('enemyReactionNone')}</MenuItem>
                {allAmplifyingReactionKeys.map((k) => (
                  <MenuItem key={k} value={k}>
                    {t(`reaction_${k}`)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label={t('enemyCatalyze')}
                value={pandoTeam.cata}
                onChange={(e) =>
                  set({ cata: e.target.value as PandoTeam['cata'] })
                }
                sx={{ flex: '1 1 14em', minWidth: '14em' }}
              >
                <MenuItem value="">{t('enemyReactionNone')}</MenuItem>
                {allCatalyzeReactionKeys.map((k) => (
                  <MenuItem key={k} value={k}>
                    {t(`reaction_${k}`)}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          )}
        </Stack>
      </CardContent>
    </CardThemed>
  )
}
