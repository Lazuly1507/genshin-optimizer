import { tagVal } from '@genshin-optimizer/game-opt/engine'
import { lookup } from '@genshin-optimizer/pando/engine'
import { own } from '../util'

/** M4a: crit mode for one read. The `crit` tag dimension pins a Multi-Opt
 * row's crit mode; unset -- single-opt, stats table, every default row --
 * reads the team crit mode (`own.common.critMode`) exactly as before.
 * Both crit multipliers read this one source (`dmg.critMulti` in dmg.ts,
 * `trans.critMulti` in reaction.ts), so a row override replaces the team
 * mode wherever the team mode acted: ordinary hits, Swirl, crittable
 * transformative and direct Lunar/Stellar (`formula.special`) alike.
 * Hits with no crit multiplier at all (`formula.trans`, heal, shield,
 * param, stats) never read it, so an override there is inert, not wrong. */
export const critModeSource = lookup(
  tagVal('crit'),
  { avg: 'avg', crit: 'crit', nonCrit: 'nonCrit' },
  own.common.critMode
)
