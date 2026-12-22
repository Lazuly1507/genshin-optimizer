import { allElementKeys } from '@genshin-optimizer/gi/consts'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import { cmpGE, sum } from '@genshin-optimizer/pando/engine'
import {
  allBoolConditionals,
  enemyDebuff,
  register,
  team,
  teamBuff,
} from '../util'
import {
  enemyFrozen,
  geoResShred,
  hasShield,
  isActive,
  oppInsidePole,
  superconduct,
} from './conds'

const count = team.common.count
/** Party size = sum of element tallies (empty slots tally nothing). */
const teamSize = sum(...allElementKeys.map((ele) => count[ele]))

export const {
  nearbyDendro1, // Burning, Quicken, Bloom
  nearbyDendro2, // Aggravate, Spread, Hyperbloom, Burgeon
} = allBoolConditionals('reso', 'both')

/**
 * Elemental Resonance, numbers/scopes cross-checked against WR
 * `libs/gi/sheets/src/Resonance.tsx` (read-only reference, not imported):
 * every node needs a 4-member party AND >=2 of the element (WR
 * `greaterEq(teamSize, 4, greaterEq(tally.<ele>, 2, ...))`). WR wraps the
 * nodes in `activeCharBuff(input.charKey, ...)` inside `teamBuff`, which
 * only deduplicates the source — the buff reaches every member. The one
 * exception is Enduring Rock's DMG bonus, additionally wrapped in
 * `activeCharBuff(target.charKey, ...)`: only the on-field (shielded)
 * character gets it, hence `isActive` here (the `reso` reread in
 * `teamData` keeps `src` = recipient). Shattering Ice CRIT Rate is WR
 * `teamBuff.total` (on-hit), so `final`, not `premod`. Signs keep WR:
 * staminaDec_ -15%, cdRed_ -5%, enemy Geo RES -20% (Pando
 * `enemy preRes.geo`, same sign convention as Zhongli/VV shreds).
 * Out of scope: High Voltage / Protective Canopy (utility only).
 */
const reso = (ele: (typeof allElementKeys)[number], node: NumNode | number) =>
  cmpGE(teamSize, 4, cmpGE(count[ele], 2, node))

export default register(
  'reso',
  // Fervent Flames / Soothing Water
  teamBuff.premod.atk_.add(reso('pyro', 0.25)),
  teamBuff.premod.hp_.add(reso('hydro', 0.25)),
  // Shattering Ice: +15% CRIT Rate vs Frozen/Cryo-affected enemies
  teamBuff.final.critRate_.add(reso('cryo', enemyFrozen.ifOn(0.15))),
  // Enduring Rock: shield strength always; +15% DMG (WR all_dmg_, was a
  // wrong +20% here) for the on-field character while shielded; -20% enemy
  // Geo RES for 15s after dealing DMG while shielded — its own tick, since
  // the debuff outlives the shield.
  teamBuff.premod.shield_.add(reso('geo', 0.15)),
  teamBuff.premod.dmg_.add(reso('geo', hasShield.ifOn(isActive.ifOn(0.15)))),
  enemyDebuff.common.preRes.geo.add(reso('geo', geoResShred.ifOn(-0.2))),
  // Sprawling Greenery: +50 EM always, +30 / +20 EM reaction ticks (6s)
  teamBuff.premod.eleMas.add(reso('dendro', 50)),
  teamBuff.premod.eleMas.add(reso('dendro', nearbyDendro1.ifOn(30))),
  teamBuff.premod.eleMas.add(reso('dendro', nearbyDendro2.ifOn(20))),
  // Impetuous Winds
  teamBuff.premod.staminaDec_.add(reso('anemo', -0.15)),
  teamBuff.premod.moveSPD_.add(reso('anemo', 0.1)),
  teamBuff.premod.cdRed_.add(reso('anemo', -0.05)),
  // Superconduct / oppInsidePole (WR Reaction.tsx): -40% Physical RES,
  // OR logic (both on still -40%, never -80%), gate cryo+electro >= 1
  // with NO party-size requirement. In the `reso` register so the
  // enemyDebuff emits exactly once for the whole party.
  enemyDebuff.common.preRes.physical.add(
    cmpGE(
      sum(count.cryo, count.electro),
      1,
      cmpGE(sum(superconduct.ifOn(1), oppInsidePole.ifOn(1)), 1, -0.4)
    )
  )
)
