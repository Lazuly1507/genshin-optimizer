import { CardThemed } from '@genshin-optimizer/common/ui'
import { valueString } from '@genshin-optimizer/common/util'
import { weaponAsset } from '@genshin-optimizer/gi/assets'
import { getLevelString as getWeaponLevelString } from '@genshin-optimizer/gi/consts'
import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { useWeapon } from '@genshin-optimizer/gi/db-ui'
import { getWeaponStat, weaponHasRefinement } from '@genshin-optimizer/gi/stats'
import { Box, Typography } from '@mui/material'
import { resolveInfo } from '../../util/resolveInfo'
import { WeaponNameTooltip } from './WeaponNameTooltip'
import type { WeaponMainSubStat } from './weaponMainSubStats'
import { getWeaponMainSubStats } from './weaponMainSubStats'

export function WeaponCardPico({ weaponId }: { weaponId: string }) {
  const weapon = useWeapon(weaponId)
  if (!weapon) return null
  return <WeaponCardPicoObj weapon={weapon} />
}

export function WeaponCardPicoObj({ weapon }: { weapon: ICachedWeapon }) {
  if (!weapon) return null

  const tooltipAddl = (
    <Box>
      {getWeaponMainSubStats(weapon).map((stat) => (
        <WeaponStatPico key={stat.path} stat={stat} />
      ))}
    </Box>
  )

  return (
    <CardThemed
      sx={{
        height: '100%',
        maxWidth: 128,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        className={`grad-${getWeaponStat(weapon.key).rarity}star`}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignContent: 'flex-end',
        }}
      >
        <WeaponNameTooltip weaponKey={weapon.key} addlText={tooltipAddl}>
          <Box
            component="img"
            src={weaponAsset(weapon.key, weapon.ascension >= 2)}
            sx={{
              maxWidth: '100%',
              maxHeight: '100%',
              mt: 'auto',
            }}
          />
        </WeaponNameTooltip>
      </Box>
      <Typography
        sx={{
          position: 'absolute',
          fontSize: '0.75rem',
          lineHeight: 1,
          opacity: 0.85,
          pointerEvents: 'none',
          p: 0.25,
        }}
      >
        <strong>{getWeaponLevelString(weapon.level, weapon.ascension)}</strong>
      </Typography>
      {weaponHasRefinement(weapon.key) && (
        <Typography
          sx={{
            position: 'absolute',
            fontSize: '0.75rem',
            lineHeight: 1,
            opacity: 0.85,
            pointerEvents: 'none',
            bottom: 0,
            right: 0,
            p: 0.25,
          }}
        >
          <strong>R{weapon.refinement}</strong>
        </Typography>
      )}
    </CardThemed>
  )
}
function WeaponStatPico({ stat }: { stat: WeaponMainSubStat }) {
  const { icon, unit, fixed } = resolveInfo({ path: stat.path })
  return (
    <Typography>
      {icon} {valueString(stat.value, unit, fixed)}
    </Typography>
  )
}
