import type { CharacterKey, ElementKey } from '@genshin-optimizer/gi/consts'
import {
  CharacterContext,
  useDatabase,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { ResonanceTicks } from '@genshin-optimizer/gi/formula'
import { getCharEle } from '@genshin-optimizer/gi/stats'
import { Checkbox, FormControlLabel, Stack, Typography } from '@mui/material'
import { useContext } from 'react'
import { useTranslation } from 'react-i18next'

type TickKey = keyof ResonanceTicks
/** Resonance rows in display order; ticks only where the game has a state. */
const rows: Array<{
  ele: ElementKey
  label: string
  ticks: Array<{ key: TickKey; label: string }>
}> = [
  { ele: 'pyro', label: 'resoPyro', ticks: [] },
  { ele: 'hydro', label: 'resoHydro', ticks: [] },
  {
    ele: 'cryo',
    label: 'resoCryo',
    ticks: [{ key: 'enemyFrozen', label: 'resoEnemyFrozen' }],
  },
  {
    ele: 'geo',
    label: 'resoGeo',
    ticks: [
      { key: 'hasShield', label: 'resoHasShield' },
      { key: 'geoResShred', label: 'resoGeoResShred' },
    ],
  },
  {
    ele: 'dendro',
    label: 'resoDendro',
    ticks: [
      { key: 'nearbyDendro1', label: 'resoDendro1' },
      { key: 'nearbyDendro2', label: 'resoDendro2' },
    ],
  },
  { ele: 'anemo', label: 'resoAnemo', ticks: [] },
]

/** Elements whose resonance is active: 4-member party and >=2 of the element. */
export function activeResonanceElements(
  party: readonly (CharacterKey | '')[]
): ElementKey[] {
  const keys = party.filter((k): k is CharacterKey => !!k)
  if (keys.length < 4) return []
  const count = new Map<ElementKey, number>()
  for (const k of keys) {
    const ele = getCharEle(k)
    count.set(ele, (count.get(ele) ?? 0) + 1)
  }
  return rows.map((r) => r.ele).filter((ele) => (count.get(ele) ?? 0) >= 2)
}

export function ResonanceTicksView({
  party,
  ticks,
  onToggle,
}: {
  party: readonly (CharacterKey | '')[]
  ticks: ResonanceTicks
  onToggle: (key: TickKey, on: boolean) => void
}) {
  const { t } = useTranslation('page_optimize')
  const active = activeResonanceElements(party)
  // M1.6b: ticks were never missing -- Pyro/Hydro/Anemo resonance has no
  // game state to tick (the 5 ticks are Cryo 1 + Geo 2 + Dendro 2), and
  // under 4 members the section vanished silently. Say both out loud.
  if (!active.length)
    return party.filter(Boolean).length < 4 ? (
      <Stack sx={{ gap: 0.5 }}>
        <Typography variant="subtitle2">{t('resonanceTitle')}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('resoNeedFour')}
        </Typography>
      </Stack>
    ) : null
  return (
    <Stack sx={{ gap: 0.5 }}>
      <Typography variant="subtitle2">{t('resonanceTitle')}</Typography>
      {rows
        .filter((r) => active.includes(r.ele))
        .map((r) => (
          <Stack key={r.ele} sx={{ gap: 0 }}>
            <Typography variant="body2">
              {t(r.label)}
              {!r.ticks.length && (
                <Typography
                  component="span"
                  variant="body2"
                  sx={{ color: 'text.secondary' }}
                >
                  {' '}
                  ({t('resoAuto')})
                </Typography>
              )}
            </Typography>
            {r.ticks.map(({ key, label }) => (
              <FormControlLabel
                key={key}
                sx={{ ml: 1 }}
                control={
                  <Checkbox
                    size="small"
                    checked={ticks[key]}
                    onChange={(_, on) => onToggle(key, on)}
                    slotProps={{ input: { 'aria-label': t(label) } }}
                  />
                }
                label={<Typography variant="body2">{t(label)}</Typography>}
              />
            ))}
          </Stack>
        ))}
    </Stack>
  )
}

/**
 * Resonance ticks for the saved Pando team. Stored as dedicated team fields
 * (default off) and injected by CharCalcProvider into the one calc that
 * both the stat display and the optimizer consume.
 */
export function ResonanceTicksSection() {
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const pandoTeam = useRequiredPandoTeam()
  return (
    <ResonanceTicksView
      party={[character.key, ...pandoTeam.teammates]}
      ticks={pandoTeam}
      onToggle={(key, on) =>
        database.pandoTeams.set(character.key, { [key]: on })
      }
    />
  )
}
