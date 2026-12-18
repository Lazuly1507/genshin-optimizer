import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, prod, sum } from '@genshin-optimizer/pando/engine'
import {
  allBoolConditionals,
  allListConditionals,
  allNumConditionals,
  customDmg,
  customParam,
  own,
  ownBuff,
  percent,
  register,
  target,
  teamBuff,
} from '../util'
import {
  accordActive,
  dataGenToCharInfo,
  dmg,
  entriesForChar,
  grandAccordBase,
} from './util'

const key: CharacterKey = 'Keqing'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

let a = 0,
  s = 0,
  b = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4.1
      skillParam_gen.auto[a++], // 4.2
      skillParam_gen.auto[a++], // 5
    ],
  },
  charged: {
    dmg1: skillParam_gen.auto[a++], // 1
    dmg2: skillParam_gen.auto[a++], // 2
    stamina: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    stiletto: skillParam_gen.skill[s++],
    slash: skillParam_gen.skill[s++],
    thunderclap: skillParam_gen.skill[s++],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    initial: skillParam_gen.burst[b++],
    slash: skillParam_gen.burst[b++],
    final: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    cost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    duration: skillParam_gen.passive1[0][0],
  },
  passive2: {
    critInc_: skillParam_gen.passive2[p2++][0],
    enerRechInc_: skillParam_gen.passive2[p2++][0],
    duration: skillParam_gen.passive2[p2++][0],
  },
  constellation1: {
    dmg: skillParam_gen.constellation1[0],
  },
  constellation4: {
    duration: skillParam_gen.constellation4[0],
    atkInc: skillParam_gen.constellation4[1],
  },
  constellation6: {
    electroInc: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { ascension, constellation },
} = own
const { afterRecast } = allListConditionals(info.key, ['afterRecast'])
const { afterBurst } = allListConditionals(info.key, ['afterBurst'])
const { afterReact } = allListConditionals(info.key, ['afterReact'])
const { c6Stack } = allNumConditionals(info.key, true, 0, 4)

const recastOn = afterRecast.map({ afterRecast: 1 })
const burstOn = afterBurst.map({ afterBurst: 1 })
const reactOn = afterReact.map({ afterReact: 1 })
const infusionOn = cmpGE(prod(cmpGE(ascension, 1, 1), recastOn), 1, 'infer', '')
// WR copies the critRate node onto enerRech_ (`{ ...afterBurstCritRate_ }`).
const afterBurst_critRate_ = cmpGE(
  ascension,
  4,
  prod(burstOn, percent(dm.passive2.critInc_))
)
const afterBurst_enerRech_ = afterBurst_critRate_
const afterReact_atk_ = cmpGE(
  constellation,
  4,
  prod(reactOn, percent(dm.constellation4.atkInc))
)
const c6_electro_dmg_ = cmpGE(
  constellation,
  6,
  prod(c6Stack, percent(dm.constellation6.electroInc))
)

// Beta 7.3.50 Accord (charged/P4/C4/Grand). Utility only, no stat nodes:
// the stiletto applies Thunderbrand for 10s, and a Burst final hit on an
// unmarked opponent applies it instead of firing the Starslash. The
// Charged Attack Accord Starslash (in the normal-attack text, not C1) and
// the C2 first-strike Starslash state no coefficient; 280% is specific to
// the P4 final-hit clause, so no hit node is invented for either.
// BETA ASSUMPTION: the enemy being Thunderbranded, the C4 marked-hit
// window, and Grand Accord being active are manual conditionals because
// the sheet has no combat timeline.
const { thunderbranded, c4MarkedHit, grandAccordActive } =
  allBoolConditionals(info.key)
// C4 Accord: during the marked-hit window, all Enlightened party members
// (Keqing included, 所有启玄角色) gain 20% Skill and Burst DMG.
const c4AccordSkillBurstDmg_ = prod(
  accordActive,
  cmpGE(constellation, 4, 1, 0),
  c4MarkedHit.ifOn(percent(0.2)),
  cmpGE(target.common.enlightened, 1, 1)
)
// Grand Accord is 造成原本115%/125%的伤害 ("of original DMG"), so it
// multiplies the hit base through baseMulti, not the DMG Bonus bucket.
// BETA ASSUMPTION: gi-formula has no independent-multiplier bucket, so
// baseMulti scales the talent base only; flat formula.base additions
// from teammates are added once, not multiplied.
const grandNormalChargedMulti = sum(
  1,
  prod(grandAccordBase, grandAccordActive.ifOn(percent(0.15)))
)
const grandSkillBurstMulti = sum(
  1,
  prod(grandAccordBase, grandAccordActive.ifOn(percent(0.25)))
)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Foreseen Reformation (burst); C5 Beckoning Stars (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.critRate_.add(afterBurst_critRate_),
  ownBuff.premod.enerRech_.add(afterBurst_enerRech_),
  ownBuff.premod.atk_.add(afterReact_atk_),
  ownBuff.premod.dmg_.electro.add(c6_electro_dmg_),
  teamBuff.premod.dmg_.skill.add(c4AccordSkillBurstDmg_),
  teamBuff.premod.dmg_.burst.add(c4AccordSkillBurstDmg_),

  dm.normal.hitArr.flatMap((arr, i) => [
    ...dmg(`normal_${i}`, info, 'atk', arr, 'normal', {
      baseMulti: grandNormalChargedMulti,
    }),
    ...dmg(`normal_${i}_electro`, info, 'atk', arr, 'normal', {
      ele: 'electro',
      cond: infusionOn,
      baseMulti: grandNormalChargedMulti,
    }),
  ]),
  dmg('charged_1', info, 'atk', dm.charged.dmg1, 'charged', {
    baseMulti: grandNormalChargedMulti,
  }),
  dmg('charged_2', info, 'atk', dm.charged.dmg2, 'charged', {
    baseMulti: grandNormalChargedMulti,
  }),
  dmg('charged_1_electro', info, 'atk', dm.charged.dmg1, 'charged', {
    ele: 'electro',
    cond: infusionOn,
    baseMulti: grandNormalChargedMulti,
  }),
  dmg('charged_2_electro', info, 'atk', dm.charged.dmg2, 'charged', {
    ele: 'electro',
    cond: infusionOn,
    baseMulti: grandNormalChargedMulti,
  }),
  Object.entries(dm.plunging).flatMap(([k, v]) => [
    ...dmg(`plunging_${k}`, info, 'atk', v, 'plunging'),
    ...dmg(`plunging_${k}_electro`, info, 'atk', v, 'plunging', {
      ele: 'electro',
      cond: infusionOn,
    }),
  ]),
  dmg('skill_stiletto', info, 'atk', dm.skill.stiletto, 'skill', {
    baseMulti: grandSkillBurstMulti,
  }),
  dmg('skill_slash', info, 'atk', dm.skill.slash, 'skill', {
    baseMulti: grandSkillBurstMulti,
  }),
  dmg('skill_thunderclap', info, 'atk', dm.skill.thunderclap, 'skill', {
    baseMulti: grandSkillBurstMulti,
  }),
  dmg('burst_initial', info, 'atk', dm.burst.initial, 'burst', {
    baseMulti: grandSkillBurstMulti,
  }),
  dmg('burst_slash', info, 'atk', dm.burst.slash, 'burst', {
    baseMulti: grandSkillBurstMulti,
  }),
  dmg('burst_final', info, 'atk', dm.burst.final, 'burst', {
    baseMulti: grandSkillBurstMulti,
  }),
  customDmg(
    'c1',
    info.ele,
    'elemental',
    prod(percent(dm.constellation1.dmg), final.atk),
    { cond: cmpGE(constellation, 1, 'infer', '') }
  ),

  // P4 Accord: Burst final hit on a Thunderbranded opponent fires a
  // Sublime Starslash, 280% ATK Electro, considered Elemental Skill DMG,
  // so Grand Accord's Skill multiplier applies to it as well.
  customDmg(
    'accord_sublime_starslash',
    'electro',
    'skill',
    prod(
      accordActive,
      thunderbranded.ifOn(percent(2.8)),
      grandSkillBurstMulti,
      final.atk
    ),
    {}
  ),

  customParam('charged_stamina', dm.charged.stamina),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.cost)
)
