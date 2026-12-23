import { CardThemed, NumberInputLazy } from '@genshin-optimizer/common/ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import type { PandoBonusStatKey, PandoTeam } from '@genshin-optimizer/gi/db'
import {
  pandoBonusMoves,
  pandoBonusReactions,
  pandoBonusStatKeys,
} from '@genshin-optimizer/gi/db'
import { usePandoTeamWriter } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx } from '@genshin-optimizer/gi/formula-ui'
import {
  Box,
  Button,
  CardContent,
  ListSubheader,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'

/** Picker groups, in `pandoBonusStatKeys` order. */
function bonusGroup(key: PandoBonusStatKey): string {
  if (key.endsWith('_dmgInc')) return 'bonusGroupDmgInc'
  if (key.endsWith('_critRate_')) return 'bonusGroupCritRate'
  const dmg = key.endsWith('_dmg_') ? key.slice(0, -'_dmg_'.length) : ''
  return (pandoBonusReactions as readonly string[]).includes(dmg)
    ? 'bonusGroupRxnDmg'
    : 'bonusGroupCore'
}

/** M1c manual bonus stats ("Buff Khác") for the optimized character:
 * external effects the calc does not model (food, Abyss blessings).
 * Values are stored and shown in the oracle units — percent points for
 * `_` keys, flat otherwise — and injected once in `CharCalcProvider`.
 * Scoped keys (68 of the 97) are labeled by pattern from the
 * element/move/reaction vocab, not one locale key per stat. */
export function BonusStatsSection({
  characterKey,
  pandoTeam,
}: {
  characterKey: CharacterKey
  pandoTeam: PandoTeam
}) {
  const { t } = useTranslation('page_optimize')
  const writer = usePandoTeamWriter(characterKey)
  const { bonusStats } = pandoTeam
  const vocab = (tag: string) =>
    (allElementWithPhyKeys as readonly string[]).includes(tag)
      ? t(`element_${tag}`)
      : (pandoBonusMoves as readonly string[]).includes(tag)
        ? t(`move_${tag}`)
        : t(`reaction_${tag}`)
  const label = (key: PandoBonusStatKey) => {
    const ele = allElementWithPhyKeys.find((e) => key === `${e}_dmg_`)
    if (ele) return t('bonusEleDmg', { element: t(`element_${ele}`) })
    if (key.endsWith('_dmgInc'))
      return t('bonusDmgInc', { name: vocab(key.slice(0, -'_dmgInc'.length)) })
    if (key.endsWith('_critRate_'))
      return t('bonusCritRate', {
        name: vocab(key.slice(0, -'_critRate_'.length)),
      })
    const dmg = key.endsWith('_dmg_') ? key.slice(0, -'_dmg_'.length) : ''
    if ((pandoBonusReactions as readonly string[]).includes(dmg))
      return t('bonusRxnDmg', { name: t(`reaction_${dmg}`) })
    return t(`bonus_${key}`)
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
                  onChange={(v) => writer.setBonusStat(key, v)}
                />
                <Button
                  size="small"
                  aria-label={`${t('bonusRemove')} ${label(key)}`}
                  onClick={() => writer.setBonusStat(key, undefined)}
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
                writer.setBonusStat(e.target.value as PandoBonusStatKey, 0)
              }
              sx={{ minWidth: '14em', alignSelf: 'flex-start' }}
            >
              {available.flatMap((key, i) => {
                const group = bonusGroup(key)
                const header =
                  i === 0 || bonusGroup(available[i - 1]!) !== group ? (
                    <ListSubheader key={`h-${group}`}>{t(group)}</ListSubheader>
                  ) : null
                return [
                  ...(header ? [header] : []),
                  <MenuItem key={key} value={key}>
                    {label(key)}
                  </MenuItem>,
                ]
              })}
            </TextField>
          )}
        </Stack>
      </CardContent>
    </CardThemed>
  )
}
