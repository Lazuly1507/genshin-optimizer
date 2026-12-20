import { getUnitStr } from '@genshin-optimizer/common/util'
import type { ArtifactSetKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSetKeys } from '@genshin-optimizer/gi/consts'
import { Translate } from '@genshin-optimizer/gi/i18n'
import { KeyMap } from '@genshin-optimizer/gi/keymap'
import { StatIcon } from '@genshin-optimizer/gi/svgicons'
import type { Info, InfoExtra } from '@genshin-optimizer/gi/wr'
import { infoManager } from '@genshin-optimizer/gi/wr'

// Stat paths with a localized name in statKey_gen (vi/en/chs/...).
// KeyMap only has English names, so prefer statKey_gen for these paths;
// other paths keep the KeyMap fallback.
export const localizedStatPaths = new Set([
  'hp',
  'hp_',
  'atk',
  'atk_',
  'def',
  'def_',
  'eleMas',
  'enerRech_',
  'critRate_',
  'critDMG_',
  'heal_',
  'physical_dmg_',
  'anemo_dmg_',
  'geo_dmg_',
  'electro_dmg_',
  'hydro_dmg_',
  'pyro_dmg_',
  'cryo_dmg_',
  'dendro_dmg_',
  'all_dmg_',
  'enemyDefRed_',
  'enemyDefIgn_',
  'shield_',
  'dmg_',
  'pyro_res_',
  'pyro_enemyRes_',
  'pyro_critRate_',
  'pyro_critDMG_',
  'hydro_res_',
  'hydro_enemyRes_',
  'hydro_critRate_',
  'hydro_critDMG_',
  'electro_res_',
  'electro_enemyRes_',
  'electro_critRate_',
  'electro_critDMG_',
  'cryo_res_',
  'cryo_enemyRes_',
  'cryo_critRate_',
  'cryo_critDMG_',
  'anemo_res_',
  'anemo_enemyRes_',
  'anemo_critRate_',
  'anemo_critDMG_',
  'geo_res_',
  'geo_enemyRes_',
  'geo_critRate_',
  'geo_critDMG_',
  'dendro_res_',
  'dendro_enemyRes_',
  'dendro_critRate_',
  'dendro_critDMG_',
  'physical_res_',
  'physical_enemyRes_',
  'physical_critRate_',
  'physical_critDMG_',
  'normal_dmg_',
  'normal_dmgInc',
  'normal_critRate_',
  'normal_critDMG_',
  'charged_dmg_',
  'charged_dmgInc',
  'charged_critRate_',
  'charged_critDMG_',
  'plunging_dmg_',
  'plunging_dmgInc',
  'plunging_critRate_',
  'plunging_critDMG_',
  'skill_dmg_',
  'skill_dmgInc',
  'skill_critRate_',
  'skill_critDMG_',
  'burst_dmg_',
  'burst_dmgInc',
  'burst_critRate_',
  'burst_critDMG_',
  'physical_dmgInc',
  'anemo_dmgInc',
  'geo_dmgInc',
  'electro_dmgInc',
  'hydro_dmgInc',
  'pyro_dmgInc',
  'cryo_dmgInc',
  'dendro_dmgInc',
  'skillBoost',
  'burstBoost',
  'plunging_impact_dmgInc',
  // Formula/tooltip paths that previously fell back to the English KeyMap
  // name; labels are in statKey_gen (vi/en/chs).
  'dmgInc',
  'all_dmgInc',
  'base',
  'enemyDef_multi_',
  'vaporize_multi_',
  'melt_multi_',
  'base_amplifying_multi_',
  'overloaded_dmg_',
  'burning_dmg_',
  'burgeon_dmg_',
  'vaporize_dmg_',
  'melt_dmg_',
  'spread_dmgInc',
  'aggravate_dmgInc',
  'independentMulti',
])

export function resolveInfo(info: Info): Info & InfoExtra {
  // Make sure not to override any `Info` (those should be calculated
  // in `UIData`) so we only write to `extra` and combine later
  let extra: InfoExtra = {}
  const { path, variant } = info
  if (path) {
    if (allArtifactSetKeys.includes(path as ArtifactSetKey))
      extra.name = <Translate ns="artifactNames_gen" key18={path} />

    if (KeyMap.getStr(path)) {
      extra.name = localizedStatPaths.has(path) ? (
        <Translate ns="statKey_gen" key18={path} />
      ) : (
        KeyMap.get(path)
      )
      extra.icon = (
        <StatIcon
          statKey={path}
          iconProps={{ fontSize: 'inherit', color: variant as any }}
        />
      )
      if (!info.variant || !info.unit)
        info = {
          variant: KeyMap.getVariant(path),
          unit: getUnitStr(path),
          ...info,
        }
    }

    extra = { ...extra, ...infoManager[path] }
  }

  return Object.keys(extra).length ? { ...info, ...extra } : info
}
