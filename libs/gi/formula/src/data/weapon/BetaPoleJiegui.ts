import type { WeaponKey } from '@genshin-optimizer/gi/consts'
import {
  cmpGE,
  cmpNE,
  min,
  prod,
  subscript,
  sum,
} from '@genshin-optimizer/pando/engine'
import { destIsActive } from '../common/conds'
import {
  allBoolConditionals,
  notOwnBuff,
  own,
  ownBuff,
  percent,
  register,
} from '../util'
import { entriesForWeapon } from './util'

// Beta polearm 13519 (Lunaris Unreleased 7.3.50, icon Pole_Jiegui), raw CHS:
// 「生命值提升16%。装备者创造护盾后将获得岩之契效果，持续20秒：基于装备者
// 生命值上限，每1000点生命值上限都会使装备者和队伍中自己的当前场上角色造成
// 的伤害提高0.7%，至多提升28%。若装备者为璃月角色，则上述增伤效果进一步
// 提高50%。」(R1; R2-R5 in the arrays below, params verified.)
// Pure-beta entity: NOT gated on `static.beta7350` (does not exist official).
// HP% (16/20/24/28/32%) is ALREADY auto-loaded once by entriesForWeapon from
// stats refinementBonus { hp_: [-1, 0.16, 0.2, 0.24, 0.28, 0.32]} into
// weaponRefinement (folded into premod in common/index.ts); it must NOT be
// added again here (the WR sheet adds it itself only because WR has no such
// auto-load for this weapon). final.hp below therefore already includes it.
// 造成的伤害提高X% = DMG Bonus% in the bare premod.dmg_ bucket (all DMG, as
// StarcallersWatch), not flat/base DMG and not an independent multiplier
// (the text never says X% of original DMG). Recipients: the wielder plus
// your current on-field character (当前场上角色), so the share is
// notOwnBuff gated on destIsActive (Aino C1 precedent); plain .add, the
// text has no same-name non-stacking clause, so no addOnce.
// Liyue check is the WIELDER (装备者为璃月角色), automatic from the char
// region counter (own.common.count.liyue), never a manual tick.
// BETA ASSUMPTION: geoContract is a manual tick for "after creating a
// Shield" (创造护盾后, 20s; same name as the WR sheet), NOT hasShield.
// BETA ASSUMPTION: per-1000-HP scaling is continuous (no floor), following
// KeyOfKhajNisut/PeakPatrolSong HP/DEF scaling; cap is reached at exactly
// 40,000 Max HP at every refinement.
// BETA ASSUMPTION: 进一步提高50% (further increased by 50%) is x1.5 applied
// AFTER the 至多 cap, matching the WR sheet, so a capped Liyue wielder gets
// 42% (R1) / 84% (R5), not the bare cap.
// BETA ASSUMPTION: when the wielder is the on-field character they receive
// the bonus once, not twice (ownBuff + notOwnBuff share).
const key: WeaponKey = 'BetaPoleJiegui'
const per1000HpArr = [-1, 0.007, 0.00875, 0.0105, 0.01225, 0.014]
const capArr = [-1, 0.28, 0.35, 0.42, 0.49, 0.56]

const {
  final,
  weapon: { refinement },
} = own
const { geoContract } = allBoolConditionals(key)

/** 1 when the wielder is from Liyue, otherwise 0. */
const wielderIsLiyue = cmpGE(own.common.count.liyue, 1, 1)
const contractBase = min(
  prod(percent(subscript(refinement, per1000HpArr)), final.hp, 1 / 1000),
  percent(subscript(refinement, capArr))
)
const contractDmg_ = geoContract.ifOn(
  prod(contractBase, sum(1, prod(0.5, wielderIsLiyue)))
)

export default register(
  key,
  entriesForWeapon(key),
  ownBuff.premod.dmg_.add(contractDmg_),
  // Current on-field character, when that is someone other than the wielder.
  notOwnBuff.premod.dmg_.add(cmpNE(destIsActive, 0, contractDmg_))
)
