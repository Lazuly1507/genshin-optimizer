import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, max, min, prod, sum } from '@genshin-optimizer/pando/engine'
import { beta7350 } from '../common/conds'
import { infusionPrio } from '../common/dmg'
import {
  allBoolConditionals,
  allListConditionals,
  allNumConditionals,
  customHeal,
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

const key: CharacterKey = 'HuTao'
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
      skillParam_gen.auto[a++], // 5.1
      skillParam_gen.auto[a++], // 5.2
      skillParam_gen.auto[a++], // 6
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[a++],
    stamina: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    activationCost: skillParam_gen.skill[s++][0],
    atkInc: skillParam_gen.skill[s++],
    dmg: skillParam_gen.skill[s++],
    bloodBlossomDuration: skillParam_gen.skill[s++][0],
    duration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
    maxAtkInc: skillParam_gen.skill[s++][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    lowHpDmg: skillParam_gen.burst[b++],
    regen: skillParam_gen.burst[b++],
    lowHpRegen: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
    minHp: skillParam_gen.burst[b++][0],
  },
  passive1: {
    critRateInc: skillParam_gen.passive1[p1++][0],
    duration: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    minHp: skillParam_gen.passive2[p2++][0],
    pyroDmgInc: skillParam_gen.passive2[p2++][0],
  },
  constellation2: {
    bloodBlossomDmgInc: skillParam_gen.constellation2[0],
  },
  constellation4: {
    critRateInc: skillParam_gen.constellation4[0],
    duration: skillParam_gen.constellation4[1],
  },
  constellation6: {
    minHp: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
    elePhysResInc: skillParam_gen.constellation6[2],
    critRateInc: skillParam_gen.constellation6[3],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own
// WR cond(key, 'GuideToAfterlifeVoyage' | 'FlutterBy' | 'SanguineRouge' | 'GardenOfEternalRest' | 'ButterflysEmbrace')
const {
  GuideToAfterlifeVoyage,
  FlutterBy,
  GardenOfEternalRest,
  ButterflysEmbrace,
} = allBoolConditionals(info.key)
// A4 Sanguine Rouge is a list, not a bool, since beta 7.3.50 (see
// a4_pyro_dmg_ below). 1 = 'low' keeps old bool saves (1 = on) meaning the
// low-HP tier, 2 = 'mid' is the beta-only tier, 0 = off.
const { SanguineRouge } = allListConditionals(info.key, ['low', 'mid'])

// Read HP at sheet:agg so this premod.atk write does not cycle through final.hp.
const skillAtkFromHp = GuideToAfterlifeVoyage.ifOn(
  min(
    prod(
      percent(talentSubscript(skill, dm.skill.atkInc)),
      own.premod.hp.sheet('agg')
    ),
    prod(percent(dm.skill.maxAtkInc), own.base.atk)
  )
)
const a1_critRate_ = FlutterBy.ifOn(
  cmpGE(ascension, 1, percent(dm.passive1.critRateInc))
)
// Beta 7.3.50 A1 addition (CHS: 元素战技蝶引来生施加的彼岸蝶舞状态结束后，
// 队伍中其他角色的暴击率提高12%，持续8秒。彼岸蝶舞持续期间，队伍中所有启玄
// 角色也会获得上述效果。): during Paramita Papilio (the existing
// GuideToAfterlifeVoyage state tick, no new conditional) every Enlightened
// party member also gains the same 12% CRIT Rate — 所有启玄角色 includes
// Hu Tao herself, unlike the after-end clause (其他角色). No Accord prefix,
// so only the beta gate applies. It is the same effect (上述效果) in two
// phases that cannot overlap in game, so other members take
// max(FlutterBy, during-Paramita): both ticks on in the sheet stay 12%,
// never 24%. C4's 12% is a different effect and still stacks on top.
// Beta off, the during node is 0 and max() returns the official node
// exactly.
const a1BetaDuring_critRate_ = prod(
  beta7350.ifOn(1),
  GuideToAfterlifeVoyage.ifOn(1),
  cmpGE(ascension, 1, percent(dm.passive1.critRateInc))
)
const a1Others_critRate_ = max(
  a1_critRate_,
  prod(a1BetaDuring_critRate_, cmpGE(target.common.enlightened, 1, 1))
)
// Beta 7.3.50 A4 (CHS: 胡桃的生命值低于50%时，获得44%火元素伤害加成；低于或等于75%时，
// 改为获得33%火元素伤害加成。胡桃的生命值低于或等于50%时，若生命值恢复至50%以上，
// 上述获得44%火元素伤害加成的效果依然会保留8秒。): below 50% HP 44% Pyro DMG
// Bonus, at or below 75% 33% instead (EN drops the "or equal" on 75%; CHS
// decides), and the 44% is kept for 8s after healing back above 50%.
// Official 7.3.0 is a single 33% tier at or below 50% (低于或等于50%), so
// 'mid' is 0 there and disables itself. The tiers replace each other
// (改为), never stack.
// BETA ASSUMPTION: CHS contradicts itself at exactly 50% HP — the first
// clause grants 44% only below 50% (低于50%), leaving exactly 50% in the
// 33% tier, while the retention clause speaks of keeping the 44% from at
// or below 50% (低于或等于50%). The tier is a manual tick with no combat
// timeline, so the user picks 'low'/'mid' (including the 8s retention
// window, whose duration never enters the numbers) and no HP threshold is
// guessed here.
const a4_pyro_dmg_ = cmpGE(
  ascension,
  4,
  percent(
    beta7350.ifOn(
      SanguineRouge.map({ low: 0.44, mid: dm.passive2.pyroDmgInc }),
      SanguineRouge.map({ low: dm.passive2.pyroDmgInc, mid: 0 })
    )
  )
)
const c2_skill_dmgInc = cmpGE(
  constellation,
  2,
  prod(
    percent(dm.constellation2.bloodBlossomDmgInc),
    own.premod.hp.sheet('agg')
  )
)
const c4_critRate_ = GardenOfEternalRest.ifOn(
  cmpGE(constellation, 4, percent(dm.constellation4.critRateInc))
)
const c6_critRate_ = ButterflysEmbrace.ifOn(
  cmpGE(constellation, 6, percent(dm.constellation6.critRateInc))
)
const c6_res_ = ButterflysEmbrace.ifOn(
  cmpGE(constellation, 6, percent(dm.constellation6.elePhysResInc))
)

// Beta 7.3.50 Accord (P4/C1/C2/C6/Grand). Utility only, no stat nodes:
// Normal Attacks applying Blood Blossom in Paramita Papilio (C2), no new
// Umbra Papilionis stacks after 3 Charged Attacks in one Papilio, the C6
// enhanced activation threshold (HP at or below 50%, 30s ICD; the live
// ButterflysEmbrace conditional is the state tick) and its 40% Max HP
// fatal-hit heal. The Burst single-target Accord heal is modeled below:
// the CHS description alone says 一定比例, but the CHS talent table gives
// the number (命中单目标时技能额外治疗量 100%).
// BETA ASSUMPTION: Umbra stacks consumed, the enemy being under Blood
// Blossom, and Grand Accord being active are manual conditionals because
// the sheet has no combat timeline.
const { bloodBlossomHit, grandAccordActive, burstSingleTarget } =
  allBoolConditionals(info.key)
// Beta 7.3.50 C4 addition (CHS: 此外，元素爆发安神秘法造成的伤害提升，提升值
// 相当于胡桃攻击力的450%。): flat Base DMG on the Burst, unconditional
// besides C4 — no Accord prefix, no kill/HP condition (that condition
// belongs to the separate 12% CRIT Rate sentence above it). CHS wins over
// EN "deals an additional 450% of ATK as AoE Pyro DMG", which would be a
// separate hit; 造成的伤害提升，提升值相当于 is the flat-increase template,
// so formula.base.burst (both burst and burst_lowHp), reading current
// final ATK (Paramita ATK included when its tick is on).
const c4Beta_burst_dmgInc = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 4, 1, 0),
  percent(4.5),
  final.atk
)
// Accord Burst heal (CHS: 小合仪：只命中一名敌人时，造成原本一定比例的治疗量。
// Talent table: 命中单目标时技能额外治疗量 100% at every level, param 1.0;
// EN "heals for 200% of the original amount when it hits only 1 target"
// agrees: +100% additional = 200% total, not 100% total). Single target
// only; the existing regen formulas are the per-enemy amount, so with
// exactly one enemy hit the total is twice that amount. accordActive
// already includes the beta gate.
// BETA ASSUMPTION: `burstSingleTarget` = the Burst hit exactly one enemy;
// the sheet has no enemy count, so this is a manual conditional. Leave it
// off for multi-target (per-enemy regen unchanged).
const burstHealMulti = sum(
  1,
  prod(accordActive, burstSingleTarget.ifOn(1))
)
const { umbraStacks } = allNumConditionals(info.key, true, 0, 4)
const papilio = GuideToAfterlifeVoyage.ifOn(1)
// P4 Accord is 造成原本175%/110%的伤害 ("of their original DMG") during
// Paramita Papilio, so it multiplies the hit base through baseMulti, not
// the DMG Bonus bucket.
// BETA ASSUMPTION: gi-formula has no independent-multiplier bucket, so
// baseMulti scales the talent base only; flat formula.base additions
// (C1 Umbra, C2 Blood Blossom, teammates) are added once, not multiplied.
const p4NormalMulti = sum(
  1,
  prod(accordActive, papilio, percent(0.75))
)
const p4ChargedMulti = sum(
  1,
  prod(accordActive, papilio, percent(0.1))
)
// Grand Accord text is unscoped ("Hu Tao's CRIT DMG"), so it is global.
const grandAccordCritDMG_ = prod(
  grandAccordBase,
  grandAccordActive.ifOn(percent(0.4))
)
// C1 Accord: Normal/Charged DMG +33% in Papilio is 造成的伤害提升33%
// with no "of original DMG", so it is DMG Bonus. Umbra Papilionis is flat
// Base DMG on the consuming Charged Attack, not a separate hit: 30% ATK
// per stack, and consuming at least 4 stacks further adds 380% ATK
// (进一步), so 4 stacks total 500% ATK, not a 380% replacement.
const c1AccordNormalChargedDmg_ = prod(
  accordActive,
  cmpGE(constellation, 1, 1, 0),
  papilio,
  percent(0.33)
)
const c1Umbra_charged_dmgInc = prod(
  accordActive,
  cmpGE(constellation, 1, 1, 0),
  papilio,
  sum(
    prod(umbraStacks, percent(0.3)),
    cmpGE(umbraStacks, 4, percent(3.8), 0)
  ),
  final.atk
)
// C2 Accord: CHS canonical values are Normal +3% / Charged +3.33% of
// current Max HP on Blood Blossom opponents (EN reverses the order and
// snapshots HP at application). Flat Base DMG, separate from the live C2
// Blood Blossom skill dmgInc above. The clause states no Papilio gate.
const c2AccordGate = prod(
  accordActive,
  cmpGE(constellation, 2, 1, 0),
  bloodBlossomHit.ifOn(1)
)
const c2Accord_normal_dmgInc = prod(c2AccordGate, percent(0.03), final.hp)
const c2Accord_charged_dmgInc = prod(
  c2AccordGate,
  percent(0.0333),
  final.hp
)
// C6 Accord: during the enhanced window, each 1% CRIT Rate over 100%
// grants 1.5% CRIT DMG, capped at 150% (CHS; EN "grant her 150% CRIT DMG"
// per 1% is a typo). Reads total CRIT Rate, live C6 +100% included; the
// live +100% CRIT Rate / +200% RES nodes above are untouched.
const c6AccordOverflowCritDMG_ = prod(
  accordActive,
  cmpGE(constellation, 6, 1, 0),
  ButterflysEmbrace.ifOn(1),
  min(
    percent(1.5),
    prod(percent(1.5), max(sum(own.premod.critRate_, -1), 0))
  )
)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Guide to Afterlife (skill); C5 Spirit Soother (burst)
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.atk.add(skillAtkFromHp),
  ownBuff.reaction.infusionIndex.add(
    GuideToAfterlifeVoyage.ifOn(infusionPrio.nonOverridable.pyro)
  ),
  // WR A1/C4 dest ≠ Hu Tao; beta A1 during-Paramita also reaches Hu Tao
  // herself (所有启玄角色), hence the separate ownBuff node. She is in the
  // Enlightened list, so no recipient gate is needed on her own node.
  notOwnBuff.premod.critRate_.add(a1Others_critRate_),
  ownBuff.premod.critRate_.add(a1BetaDuring_critRate_),
  ownBuff.formula.base.burst.add(c4Beta_burst_dmgInc),
  ownBuff.premod.dmg_.pyro.add(a4_pyro_dmg_),
  ownBuff.formula.base.skill.add(c2_skill_dmgInc),
  notOwnBuff.premod.critRate_.add(c4_critRate_),
  ownBuff.premod.critRate_.add(c6_critRate_),
  ownBuff.premod.critDMG_.add(grandAccordCritDMG_),
  ownBuff.premod.critDMG_.add(c6AccordOverflowCritDMG_),
  ownBuff.premod.dmg_.normal.add(c1AccordNormalChargedDmg_),
  ownBuff.premod.dmg_.charged.add(c1AccordNormalChargedDmg_),
  ownBuff.formula.base.charged.add(c1Umbra_charged_dmgInc),
  ownBuff.formula.base.normal.add(c2Accord_normal_dmgInc),
  ownBuff.formula.base.charged.add(c2Accord_charged_dmgInc),
  allElementWithPhyKeys.map((ele) => ownBuff.premod.res_[ele].add(c6_res_)),

  // Formulas
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal', {
      baseMulti: p4NormalMulti,
    })
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged', {
    baseMulti: p4ChargedMulti,
  }),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  // WR blood blossom sets hit.reaction to ''; Pando has no no-react overlay.
  dmg('skill', info, 'atk', dm.skill.dmg, 'skill'),
  customParam('skill_atk', skillAtkFromHp),
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),
  dmg('burst_lowHp', info, 'atk', dm.burst.lowHpDmg, 'burst'),
  customHeal(
    'burst_regen',
    prod(
      percent(talentSubscript(burst, dm.burst.regen)),
      final.hp,
      burstHealMulti
    )
  ),
  customHeal(
    'burst_lowHpRegen',
    prod(
      percent(talentSubscript(burst, dm.burst.lowHpRegen)),
      final.hp,
      burstHealMulti
    )
  )
)
