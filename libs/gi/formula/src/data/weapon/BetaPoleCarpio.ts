import { allElementKeys, type WeaponKey } from '@genshin-optimizer/gi/consts'
import { cmpGE, prod, subscript } from '@genshin-optimizer/pando/engine'
import {
  allBoolConditionals,
  notOwnBuff,
  own,
  ownBuff,
  percent,
  register,
} from '../util'
import { entriesForWeapon } from './util'

// Beta polearm 13518 (Lunaris Unreleased 7.3.50, icon Pole_Carpio), raw CHS:
// 「施放元素战技或元素爆发时，装备者获得“仙音”效果，使装备者攻击力提升20%，
// 持续20秒；队伍中角色普攻/重击/下落攻击命中敌人时，使装备者回复2点元素
// 能量并获得“仙律”效果，使装备者获得20%元素伤害加成，持续4秒，该效果每2秒
// 只能触发一次。此外，若装备者是璃月角色，仙音和仙律还会使队伍中附近角色
// 也获得100%的效果。」(R1; R2-R5 in the arrays below, params verified.)
// Pure-beta entity: NOT gated on `static.beta7350` (does not exist official).
// refinementBonus in stats is {} for this weapon, so nothing is auto-loaded
// besides base ATK / CRIT Rate; both effects are modeled here in full.
// 仙律 元素伤害加成 = Elemental DMG Bonus% in each element's dmg_ bucket
// (7 elements, Physical excluded), not flat DMG, not an independent
// multiplier. The 2 Energy regeneration is utility, not modeled.
// Liyue check is the WIELDER (装备者是璃月角色), automatic from the char
// region counter (`ownBuff.common.count[region]` in char/util.ts, read here
// as own.common.count.liyue, like own.common.hexerei in artifacts), never a
// manual tick. Nearby party members then also receive 100% of both effects:
// notOwnBuff, since the wielder is already covered by ownBuff.
// BETA ASSUMPTION: 仙音/仙律 are manual on/off ticks (adeptalMelody /
// adeptalCadence, same names as the WR sheet); the text states no on/off-
// field limit and no same-name non-stacking clause, so neither is inferred
// (plain .add, no destIsActive, no addOnce).
const key: WeaponKey = 'BetaPoleCarpio'
const melodyAtkArr = [-1, 0.2, 0.25, 0.3, 0.35, 0.4]
const cadenceEleDmgArr = [-1, 0.2, 0.27, 0.34, 0.41, 0.48]

const {
  weapon: { refinement },
} = own
const { adeptalMelody, adeptalCadence } = allBoolConditionals(key)

/** 1 when the wielder is from Liyue, otherwise 0. */
const wielderIsLiyue = cmpGE(own.common.count.liyue, 1, 1)
const melodyAtk_ = adeptalMelody.ifOn(
  percent(subscript(refinement, melodyAtkArr))
)
const cadenceEleDmg_ = adeptalCadence.ifOn(
  percent(subscript(refinement, cadenceEleDmgArr))
)

export default register(
  key,
  entriesForWeapon(key),
  ownBuff.premod.atk_.add(melodyAtk_),
  allElementKeys.map((ele) => ownBuff.premod.dmg_[ele].add(cadenceEleDmg_)),
  // Liyue wielder: nearby party members also gain 100% of both effects.
  notOwnBuff.premod.atk_.add(prod(melodyAtk_, wielderIsLiyue)),
  allElementKeys.map((ele) =>
    notOwnBuff.premod.dmg_[ele].add(prod(cadenceEleDmg_, wielderIsLiyue))
  )
)
