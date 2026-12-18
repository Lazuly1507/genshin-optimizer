import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, max, min, prod, sum } from '@genshin-optimizer/pando/engine'
import { infusionPrio } from '../common/dmg'
import {
  allBoolConditionals,
  allNumConditionals,
  customHeal,
  customParam,
  notOwnBuff,
  own,
  ownBuff,
  percent,
  register,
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
  SanguineRouge,
  GardenOfEternalRest,
  ButterflysEmbrace,
} = allBoolConditionals(info.key)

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
const a4_pyro_dmg_ = SanguineRouge.ifOn(
  cmpGE(ascension, 4, percent(dm.passive2.pyroDmgInc))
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
// fatal-hit heal, and the Burst single-target Accord heal (CHS states only
// an unspecified ratio, 一定比例, so no heal node is invented from EN).
// BETA ASSUMPTION: Umbra stacks consumed, the enemy being under Blood
// Blossom, and Grand Accord being active are manual conditionals because
// the sheet has no combat timeline.
const { bloodBlossomHit, grandAccordActive } = allBoolConditionals(info.key)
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
  // WR A1/C4 dest ≠ Hu Tao
  notOwnBuff.premod.critRate_.add(a1_critRate_),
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
    prod(percent(talentSubscript(burst, dm.burst.regen)), final.hp)
  ),
  customHeal(
    'burst_lowHpRegen',
    prod(percent(talentSubscript(burst, dm.burst.lowHpRegen)), final.hp)
  )
)
