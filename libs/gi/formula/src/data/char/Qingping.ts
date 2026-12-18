import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, min, prod, sum } from '@genshin-optimizer/pando/engine'
import {
  allBoolConditionals,
  allNumConditionals,
  customDmg,
  customParam,
  notOwnBuff,
  own,
  ownBuff,
  percent,
  register,
  target,
} from '../util'
import {
  accordActive,
  dataGenToCharInfo,
  dmg,
  entriesForChar,
  grandAccordBase,
  talentSubscript,
} from './util'

const key: CharacterKey = 'Qingping'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

// Beta 7.3.50 (Lunaris 10000144: Cryo catalyst, 4-star, Profound Yin only),
// verified against the raw CHS text. Passive/constellation params are empty
// in stats, so those numbers are hardcoded below with their CHS source noted.
// No heal, shield, or RES shred anywhere in the kit. Catalyst, so every hit
// is Cryo via `inferHitEle`.
let s = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[0], // 1, one hit
      skillParam_gen.auto[1], // 2, one hit
      skillParam_gen.auto[2], // 3, one hit
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[3],
    stamina: skillParam_gen.auto[4][0], // 50
  },
  plunging: {
    dmg: skillParam_gen.auto[5],
    low: skillParam_gen.auto[6],
    high: skillParam_gen.auto[7],
  },
  skill: {
    dmg: skillParam_gen.skill[s++], // cast, Cryo AoE
    capture: skillParam_gen.skill[s++],
    blackStone: skillParam_gen.skill[s++],
    whiteIcdOnField: skillParam_gen.skill[s++][0], // 1.5s
    whiteIcdOffField: skillParam_gen.skill[s++][0], // 1s
    boardDuration: skillParam_gen.skill[s++][0], // 15s
    cd: skillParam_gen.skill[s++][0], // 15s
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    whiteStones: skillParam_gen.burst[b++], // 1/1/1/2/2/2/3/3/3/4...
    cd: skillParam_gen.burst[b++][0], // 18s
    enerCost: skillParam_gen.burst[b++][0], // 60
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own

/**
 * The sheet has no combat timeline, so every event window below is a manual
 * conditional:
 * BETA ASSUMPTION: `blackStone` = the enemy hit by Capture carries a Black
 * Stone. The debuff is binary, once per enemy per Board, with no stacking
 * and no cap on the number of stones, so a bool is the whole state.
 * BETA ASSUMPTION: `a4Capture` = this Capture is the next one after Burst,
 * the single Capture A4 raises.
 * BETA ASSUMPTION: `a1DmgStacks` / `a1CritStacks` / `a1ErStacks` = live A1
 * stacks of each type. Each White Stone grants one of the three types at
 * random, so the three counts are independent and each is capped on its own;
 * they last until the Board ends.
 * BETA ASSUMPTION: `c2Stacks` = live C2 stacks from Captures already landed
 * this Board.
 * BETA ASSUMPTION: `grandAccordActive` = Grand Accord triggered (another
 * opposite-faction character used Skill/Burst within the prior 8s; 30s
 * duration, 18s ICD).
 */
const { blackStone, a4Capture, grandAccordActive } =
  allBoolConditionals(info.key)
const { a1DmgStacks, a1CritStacks, a1ErStacks } = allNumConditionals(
  info.key,
  true,
  0,
  6
)
const { c2Stacks } = allNumConditionals(info.key, true, 0, 3)

// Utility only, no stat nodes:
// - White Stones: own generation mechanic, 1.5s ICD on-field / 1s off-field;
//   spending 4 White Stones triggers Capture, repeatable while the Board is
//   up. Burst drops White Stones only if a Board already exists.
// - Burst 扑杀黑子 (capturing Black Stones on Burst) is not modeled: the raw
//   text does not settle its damage, so it stays pending rather than guessed.
// - C1: Board +6s (in the duration param below) and 1 White Stone every 3s.
// - C4: +5 Energy, 6s ICD.
// - P3 utility passive; Grand Accord timing 8s trigger / 30s / 18s ICD.
// - No energy-particle data in the raw text.

// Capture MV. A4 raises the next Capture after Burst TO 444% ATK (CHS 提升至,
// raised to, not by), replacing the Capture line outright; the table itself
// never reaches 444% (285% at Lv15), so the replacement is always a raise.
// BETA ASSUMPTION: A4 replaces the Capture line and the Black Stone amount is
// added afterwards. Reading 444% as a cap on the total contradicts 提升: at
// Lv10 a Black Stone Capture is already 619.2% without A4.
// BETA ASSUMPTION: the Black Stone line is %ATK added into the Capture MV /
// base of that one hit (Beidou/Heizou precedent); the raw text is missing
// the 攻击力 wording. Never a `dmg_.skill` bonus.
const captureMulti = sum(
  cmpGE(
    prod(cmpGE(ascension, 4, 1, 0), a4Capture.ifOn(1)),
    1,
    4.44,
    talentSubscript(skill, dm.skill.capture)
  ),
  blackStone.ifOn(talentSubscript(skill, dm.skill.blackStone))
)

// A1: each White Stone randomly grants Qingping one of +4% DMG Bonus (all
// DMG, untagged), +4% CRIT Rate, or +4% Energy Recharge per stack, max 4
// stacks of each type until the Board ends. Accord only raises that cap
// 4 -> 6; it grants nothing else. C6 makes A1 150% of its original value
// (6% per stack), as a factor on the A1 nodes themselves, so it still
// requires A1. Num conditionals do not clamp themselves; the sheet does.
const a1Cap = sum(4, prod(2, accordActive))
const c6Factor = cmpGE(constellation, 6, 1.5, 1)
const a1Node = (stacks: typeof a1DmgStacks) =>
  prod(
    cmpGE(ascension, 1, 1, 0),
    min(stacks, a1Cap),
    percent(0.04),
    c6Factor
  )
const a1Dmg_ = a1Node(a1DmgStacks)
const a1CritRate_ = a1Node(a1CritStacks)
const a1EnerRech_ = a1Node(a1ErStacks)

// Grand Accord: every OTHER Enlightened character gains 75% of Qingping's
// current A1 nodes themselves — all three types, after the stack cap and
// the C6 factor. `notOwnBuff`, so Qingping keeps 100%, never 175%.
// `grandAccordBase` already implies Accord.
const grandShare = (node: typeof a1Dmg_) =>
  prod(
    grandAccordBase,
    grandAccordActive.ifOn(1),
    cmpGE(target.common.enlightened, 1, 1),
    percent(0.75),
    node
  )

// C2: on Capture, +25% DMG Bonus per stack, max 3, until the Board ends.
// BETA ASSUMPTION: the CHS scope is ambiguous. Reading A (chosen) is
// Capture-only, modeled as a formula-local `dmg_` extra on the Capture hit;
// reading B would be all-DMG for Qingping. No constellation is Accord-gated.
const c2CaptureDmg_ = prod(
  cmpGE(constellation, 2, 1, 0),
  min(c2Stacks, 3),
  percent(0.25)
)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 boosts Skill; C5 boosts Burst
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.dmg_.add(a1Dmg_),
  ownBuff.premod.critRate_.add(a1CritRate_),
  ownBuff.premod.enerRech_.add(a1EnerRech_),
  notOwnBuff.premod.dmg_.add(grandShare(a1Dmg_)),
  notOwnBuff.premod.critRate_.add(grandShare(a1CritRate_)),
  notOwnBuff.premod.enerRech_.add(grandShare(a1EnerRech_)),

  // Formulas. Catalyst: every hit is Cryo.
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged'),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  dmg('skill', info, 'atk', dm.skill.dmg, 'skill'),
  // BETA ASSUMPTION: Capture carries the Skill tag; the raw text has no
  // explicit 视为 (counts-as) sentence. Its MV moves with the A4/Black Stone
  // ticks, so it is a customDmg on the MV node, with C2 name-scoped to it.
  customDmg(
    'skill_capture',
    info.ele,
    'skill',
    prod(final.atk, percent(captureMulti)),
    {},
    ownBuff.premod.dmg_.add(c2CaptureDmg_)
  ),
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),

  customParam('charged_stamina', dm.charged.stamina),
  customParam('skill_whiteIcdOnField', dm.skill.whiteIcdOnField),
  customParam('skill_whiteIcdOffField', dm.skill.whiteIcdOffField),
  // C1: Board +6s.
  customParam(
    'skill_boardDuration',
    sum(dm.skill.boardDuration, cmpGE(constellation, 1, 6, 0))
  ),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_whiteStones', talentSubscript(burst, dm.burst.whiteStones)),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
