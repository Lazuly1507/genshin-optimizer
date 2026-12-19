import { allElementKeys, type CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpEq, cmpGE, prod, subscript } from '@genshin-optimizer/pando/engine'
import { beta7350, destIsActive } from '../common/conds'
import {
  allBoolConditionals,
  allNumConditionals,
  customParam,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  register,
  target,
  team,
  teamBuff,
} from '../util'
import {
  accordActive,
  dataGenToCharInfo,
  dmg,
  entriesForChar,
  grandAccordBase,
  talentSubscript,
} from './util'

const key: CharacterKey = 'Ganyu'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

let a = 0,
  s = 0,
  b = 0,
  p1 = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4
      skillParam_gen.auto[a++], // 5
      skillParam_gen.auto[a++], // 6
    ],
  },
  charged: {
    aimed: skillParam_gen.auto[a++],
    aimedCharged: skillParam_gen.auto[a++],
    frostflake: skillParam_gen.auto[a++],
    frostflakeBloom: skillParam_gen.auto[a++],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    inheritedHp: skillParam_gen.skill[s++],
    dmg: skillParam_gen.skill[s++],
    duration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    duration: skillParam_gen.passive1[p1++][0],
    critRateInc: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    cryoDmgBonus: skillParam_gen.passive2[p2++][0],
  },
  constellation1: {
    opCryoRes: skillParam_gen.constellation1[0],
    duration: skillParam_gen.constellation1[1],
    enerRegen: skillParam_gen.constellation1[2],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own
const { A1, A4, C1 } = allBoolConditionals(info.key)
const { C4 } = allNumConditionals(info.key, true, 0, 5)

const a1_frostflake_critRate_ = A1.ifOn(
  cmpGE(ascension, 1, percent(dm.passive1.critRateInc))
)
// Beta 7.3.50 A4 (CHS decisive): 降众天华领域内的队伍中所有角色获得20%冰元素
// 伤害加成。此外，队伍中所有启玄角色获得20%元素伤害加成 — the field bonus
// drops official's 当前场上角色 (current on-field character) scope, so the
// beta branch has no destIsActive and every party member in the field,
// Ganyu and off-field members included, gets it under the existing A4
// field tick. Official 7.3.0 keeps destIsActive exactly as before.
const a4Field_cryo_dmg_ = A4.ifOn(
  cmpGE(ascension, 4, percent(dm.passive2.cryoDmgBonus))
)
const a4_cryo_dmg_ = beta7350.ifOn(
  a4Field_cryo_dmg_,
  prod(destIsActive, a4Field_cryo_dmg_)
)
// The second sentence is unscoped and unconditional (此外，队伍中所有启玄
// 角色): a permanent 20% Elemental DMG Bonus for Enlightened party
// members, Ganyu included (teamBuff covers the source). No field tick,
// no accordActive — the text states neither a field nor an Accord
// requirement. Recipient gate target.common.enlightened, as in
// EmpyreanSojourn / Keqing C4 Accord. All seven elements, not Physical.
// BETA ASSUMPTION: permanent — neither EN nor CHS states a field/AoE gate
// for this independent sentence, so none is inferred.
const a4BetaEnlightened_dmg_ = beta7350.ifOn(
  prod(
    cmpGE(ascension, 4, percent(0.2)),
    cmpGE(target.common.enlightened, 1, 1)
  )
)
const c1_cryo_enemyRes_ = C1.ifOn(
  cmpGE(constellation, 1, percent(dm.constellation1.opCryoRes))
)
// C4: official 受伤害加成初始为5%，每3秒提升5%，至多提升至25% (5% per stack,
// conditional 0-5). Beta 7.3.50: 受伤害加成初始为5%，每3秒提升15%，至多
// 提升至50%, i.e. 5/20/35/50% — stack 5 stays at the 50% cap so the
// existing 0-5 conditional is kept. Bucket and recipients unchanged:
// enemy takes increased DMG, modeled as teamBuff premod dmg_ as before.
const c4_all_dmg_ = cmpGE(
  constellation,
  4,
  beta7350.ifOn(
    percent(subscript(C4, [0, 0.05, 0.2, 0.35, 0.5, 0.5])),
    prod(C4, percent(0.05))
  )
)

// Beta 7.3.50 Accord (P4/C2/C6). Utility only, no stat nodes: Accord
// grants Trail of the Qilin 1 extra usage; Sagefrost Codex holds at most
// 2 stacks (3 at C2). One Codex stack is consumed per qualifying arrow.
// BETA ASSUMPTION: Ice Lotus proximity, Codex consumption, the C2
// Discernment window, the C6 first-arrow window, and Grand Accord being
// active are manual conditionals because the sheet has no combat timeline.
const {
  iceLotusNearby,
  codexConsumed,
  c2Discernment,
  c6FirstArrow,
  grandAccordActive,
} = allBoolConditionals(info.key)
const cryoCount = team.common.count.cryo
const singleCryoBloom = prod(
  accordActive,
  cmpEq(cryoCount, 1, 1, 0),
  iceLotusNearby.ifOn(percent(3))
)
const codexBloom = prod(
  accordActive,
  cmpGE(cryoCount, 2, 1, 0),
  codexConsumed.ifOn(percent(2))
)
const c2DiscernmentAtk_ = prod(
  accordActive,
  cmpGE(constellation, 2, 1, 0),
  c2Discernment.ifOn(percent(0.5))
)
// C6 Accord: only the first Frostflake Arrow after the Skill and the
// Bloom it triggers, so this is formula-local below, not a global buff.
const c6FirstArrowCritDMG_ = prod(
  accordActive,
  cmpGE(constellation, 6, 1, 0),
  c6FirstArrow.ifOn(percent(0.6))
)
// Grand Accord text is unscoped ("Ganyu's CRIT DMG"), so it is global.
const grandAccordCritDMG_ = prod(
  grandAccordBase,
  grandAccordActive.ifOn(percent(0.4))
)

// Beta 7.3.50 non-Accord deltas (raw CHS, 6-2). Burst: 队伍中仅编入一名
// 元素类型为冰元素的角色时，冰灵珠将会改为降下更为巨大的冰棱：降下冰凌
// 的频率降低，造成的伤害提升。改为 is a replacement, so the giant icicle
// is a parallel formula and the user reads whichever hit their team
// composition produces; the live icicle formula is never edited.
// PENDING (no coefficient): the reduced drop frequency states no number,
// so no hit count / DPS adjustment is modeled. 巨大冰棱伤害 below is the
// full CHS Lv1-15 table verbatim (421.6% -> 1001.3% ATK), not interpolated
// and not derived from the live icicle table. Not Accord-gated: the clause
// sits in the Burst text itself, outside 小合仪.
const burstGiantIcicleTable = [
  4.216, 4.5322, 4.8484, 5.27, 5.5862, 5.9024, 6.324, 6.7456, 7.1672,
  7.5888, 8.0104, 8.432, 8.959, 9.486, 10.013,
]
const burstGiantIcicleGate = prod(beta7350.ifOn(1), cmpEq(cryoCount, 1, 1, 0))
// 队伍中编入至少两名元素类型为冰元素的角色时，冰灵珠持续期间，每3秒都会
// 使冰凌造成的伤害提升, with 冰棱提升伤害 1%-15% by Burst level (CHS-only
// table). 造成的伤害提升 with no "of original DMG" is DMG Bonus, local to
// the ordinary icicle hit only -- the giant icicle is the solo-Cryo branch
// and can never coexist with this one.
// BETA ASSUMPTION: each 3s tick adds the table value cumulatively and the
// 15s duration allows at most 5 ticks, so burstRampStacks is a manual
// 0-5 conditional (default 0); the text states no cap and no first-tick
// timing, so whether the tick at 15s lands before the orb expires is the
// user's stack choice, not an invented cap below 5.
const { burstRampStacks } = allNumConditionals(info.key, true, 0, 5)
const burstRamp_dmg_ = prod(
  beta7350.ifOn(1),
  cmpGE(cryoCount, 2, 1, 0),
  burstRampStacks,
  percent(
    talentSubscript(burst, [
      0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11, 0.12,
      0.13, 0.14, 0.15,
    ])
  )
)
// C1: 霜华绽发对降众天华领域内的敌人造成的伤害提升60%. The condition is
// the ENEMY standing in the field, which is neither the A4 tick (领域内的
// 队伍中所有角色, the characters in the field) nor the C4 stacks (C4+ only,
// and 离开领域后，效果至多持续3秒 -- the C4 effect lingers up to 3s after
// the enemy leaves, when this clause no longer applies). Enemy position is
// a genuinely independent input the sheet cannot infer, so it gets its own
// bool instead of being forced onto either tick.
// BETA ASSUMPTION: c1EnemyInBurstField is manual (no combat timeline).
// 造成的伤害提升60% is DMG Bonus, formula-local to every Frostflake Bloom
// hit (live, Accord 300%, Codex 200%): the text excludes none of them.
const { c1EnemyInBurstField } = allBoolConditionals(info.key)
const c1Bloom_dmg_ = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 1, 1, 0),
  c1EnemyInBurstField.ifOn(percent(0.6))
)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Cloud-Striding (burst); C5 The Merciful (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.atk_.add(c2DiscernmentAtk_),
  ownBuff.premod.critDMG_.add(grandAccordCritDMG_),
  teamBuff.premod.dmg_.cryo.add(a4_cryo_dmg_),
  ...allElementKeys.map((ele) =>
    teamBuff.premod.dmg_[ele].add(a4BetaEnlightened_dmg_)
  ),
  teamBuff.premod.dmg_.add(c4_all_dmg_),
  // WR teamBuff.premod.cryo_enemyRes_; Pando enemy preRes. Keep WR sign.
  enemyDebuff.common.preRes.cryo.add(c1_cryo_enemyRes_),

  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged_aimed', info, 'atk', dm.charged.aimed, 'charged', {
    ele: 'physical',
  }),
  dmg('charged_aimedCharged', info, 'atk', dm.charged.aimedCharged, 'charged', {
    ele: 'cryo',
  }),
  dmg(
    'charged_frostflake',
    info,
    'atk',
    dm.charged.frostflake,
    'charged',
    {
      ele: 'cryo',
    },
    ownBuff.premod.critRate_.add(a1_frostflake_critRate_),
    ownBuff.premod.critDMG_.add(c6FirstArrowCritDMG_)
  ),
  dmg(
    'charged_frostflakeBloom',
    info,
    'atk',
    dm.charged.frostflakeBloom,
    'charged',
    // 改为: under Accord + solo Cryo + Ice Lotus nearby this Bloom IS the
    // 300% one below, so the ordinary line leaves the listing exactly
    // then (singleCryoBloom is 3 or 0); official / unmet beta keeps it.
    { ele: 'cryo', cond: cmpEq(singleCryoBloom, 0, 'infer', '') },
    ownBuff.premod.critRate_.add(a1_frostflake_critRate_),
    ownBuff.premod.critDMG_.add(c6FirstArrowCritDMG_),
    ownBuff.premod.dmg_.add(c1Bloom_dmg_)
  ),
  // "300%/200% of original DMG" (原本300%/200%的伤害) multiplies the hit
  // base through dmg()'s baseMulti; it is not folded into the DMG Bonus
  // bucket. Separate formulas keep the live Bloom untouched when the
  // condition is off: the 300% formula is that arrow's Bloom, the 200%
  // formula is the extra Codex-triggered Bloom.
  // BETA ASSUMPTION: gi-formula has no independent-multiplier bucket, so
  // baseMulti scales the talent base only; flat formula.base additions
  // from teammates are added once, not multiplied by 300%/200%.
  dmg(
    'accord_bloom_single_cryo',
    info,
    'atk',
    dm.charged.frostflakeBloom,
    'charged',
    { ele: 'cryo', baseMulti: singleCryoBloom, cond: cmpGE(singleCryoBloom, 1, 'infer', '') },
    ownBuff.premod.critRate_.add(a1_frostflake_critRate_),
    ownBuff.premod.critDMG_.add(c6FirstArrowCritDMG_),
    ownBuff.premod.dmg_.add(c1Bloom_dmg_)
  ),
  dmg(
    'accord_bloom_codex',
    info,
    'atk',
    dm.charged.frostflakeBloom,
    'charged',
    { ele: 'cryo', baseMulti: codexBloom, cond: cmpGE(codexBloom, 1, 'infer', '') },
    ownBuff.premod.critRate_.add(a1_frostflake_critRate_),
    ownBuff.premod.critDMG_.add(c6FirstArrowCritDMG_),
    ownBuff.premod.dmg_.add(c1Bloom_dmg_)
  ),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  customParam(
    'skill_inheritedHp',
    prod(talentSubscript(skill, dm.skill.inheritedHp), final.hp)
  ),
  dmg('skill', info, 'atk', dm.skill.dmg, 'skill'),
  dmg(
    'burst',
    info,
    'atk',
    dm.burst.dmg,
    'burst',
    // 改为: beta + exactly one Cryo drops the giant icicle instead, so the
    // ordinary icicle leaves the listing exactly then.
    { cond: cmpEq(burstGiantIcicleGate, 0, 'infer', '') },
    ownBuff.premod.dmg_.add(burstRamp_dmg_)
  ),
  // Solo-Cryo replacement hit (see burstGiantIcicleTable); base is 0
  // whenever beta is off or the team is not exactly one Cryo.
  dmg('burst_giant_icicle', info, 'atk', burstGiantIcicleTable, 'burst', {
    ele: 'cryo',
    baseMulti: burstGiantIcicleGate,
    cond: cmpGE(burstGiantIcicleGate, 1, 'infer', ''),
  }),

  customParam('skill_duration', dm.skill.duration),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_duration', dm.burst.duration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
