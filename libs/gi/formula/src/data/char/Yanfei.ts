import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, prod } from '@genshin-optimizer/pando/engine'
import { beta7350 } from '../common/conds'
import {
  allBoolConditionals,
  allNumConditionals,
  customDmg,
  customParam,
  customShield,
  own,
  ownBuff,
  percent,
  register,
  teamBuff,
} from '../util'
import { accordActive, dataGenToCharInfo, dmg, entriesForChar, grandAccordBase, talentSubscript } from './util'

const key: CharacterKey = 'Yanfei'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

let a = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
    ],
  },
  charged: {
    dmgArr: [
      skillParam_gen.auto[a++], // 0 seals
      skillParam_gen.auto[a++], // 1 seal
      skillParam_gen.auto[a++], // 2 seals
      skillParam_gen.auto[a++], // 3 seals
      skillParam_gen.auto[a++], // 4 seals
    ],
    unknown: {
      arr: [
        skillParam_gen.auto[a++][0],
        skillParam_gen.auto[a++][0],
        skillParam_gen.auto[a++][0],
        skillParam_gen.auto[a++][0],
        skillParam_gen.auto[a++][0],
      ],
    },
    stamina: skillParam_gen.auto[a++][0],
    sealStaminaRed_: skillParam_gen.auto[a++][0],
    maxSeals: 3,
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  sealDuration: skillParam_gen.auto[a++][0],
  skill: {
    dmg: skillParam_gen.skill[0],
    cd: skillParam_gen.skill[1][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    charged_dmg_: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    sealInterval: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    seal_pyro_dmg_: skillParam_gen.passive1[0][0],
    duration: skillParam_gen.passive1[1][0],
  },
  passive2: {
    dmg: skillParam_gen.passive2[0][0],
  },
  c1: {
    sealStaminaRed_: skillParam_gen.constellation1[0],
  },
  c2: {
    hpThresh: skillParam_gen.constellation2[0],
    charged_critRate_: skillParam_gen.constellation2[1],
  },
  c4: {
    hpShield_: skillParam_gen.constellation4[0],
    duration: 15,
  },
  c6: {
    extraSeals: skillParam_gen.constellation6[0],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { burst, ascension, constellation },
} = own
const { afterBurst, c2EnemyHp } = allBoolConditionals(info.key)
const { p1Seals } = allNumConditionals(info.key, true, 0, 4)
const { grandAccordActive, sealedVerdict } = allBoolConditionals(info.key)
const { accordSealsConsumed } = allNumConditionals(info.key, true, 0, 4)

const afterBurst_charged_dmg_ = afterBurst.ifOn(
  percent(talentSubscript(burst, dm.burst.charged_dmg_))
)
const p1_pyro_dmg_ = cmpGE(
  ascension,
  1,
  prod(p1Seals, percent(dm.passive1.seal_pyro_dmg_))
)
const c2EnemyHp_critRate_ = c2EnemyHp.ifOn(
  cmpGE(constellation, 2, percent(dm.c2.charged_critRate_))
)
const c4Shield = prod(percent(dm.c4.hpShield_), final.hp)
// BETA ASSUMPTION: Seal count and next-Charged Sealed Verdict are manual conditionals because combat-state tracking is unavailable.
const accordGrandPyro = prod(grandAccordBase, grandAccordActive.ifOn(percent(0.3)))
// Accord: Charged Attacks deal 240% of their original DMG, so it
// multiplies the charged_0..4 hit bases through dmg()'s baseMulti; it is
// not folded into the DMG Bonus bucket. accordActive already includes
// the beta7350 gate.
// BETA ASSUMPTION: gi-formula has no independent-multiplier bucket, so
// baseMulti scales the talent base only; flat formula.base additions
// from teammates are added once, not multiplied by 240%. The separate
// A4 80% ATK extra hit ('a4', merely considered Charged DMG) is not the
// Charged Attack itself and is not scaled.
const accord_charged_baseMulti = cmpGE(accordActive, 1, percent(2.4), 1)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Justice, Unleashed (skill); C5 The Law Knows No Kindness (burst)
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.dmg_.charged.add(afterBurst_charged_dmg_),
  ownBuff.premod.critRate_.charged.add(c2EnemyHp_critRate_),
  ownBuff.premod.dmg_.pyro.add(p1_pyro_dmg_),
  // The Accord 240% Charged Attack is baseMulti on charged_0..4 below,
  // not a DMG Bonus buff.
  // Sealed Verdict (盖印论定, CHS p4: 下一次重击造成的伤害获得20%火元素
  // 伤害加成): the 20% Pyro DMG Bonus applies to the next Charged Attack
  // only, not to Pyro DMG in general, so it stays on dmg_.charged (all of
  // Yanfei's Charged hits are Pyro); dmg_.pyro would leak it into Normal,
  // Skill, Burst and Plunging. accordActive already includes beta7350.
  ownBuff.premod.dmg_.charged.add(prod(accordActive, sealedVerdict.ifOn(percent(0.2)))),
  ownBuff.premod.dmg_.pyro.add(accordGrandPyro),
  // Beta 7.3.50 C6 addition (no Accord prefix in the CHS text; live C6
  // is only the extra seal): +5% Charged CRIT Rate per seal consumed.
  ownBuff.premod.critRate_.charged.add(
    prod(
      beta7350.ifOn(1),
      cmpGE(constellation, 6, 1, 0),
      percent(0.05),
      accordSealsConsumed
    )
  ),

  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dm.charged.dmgArr.flatMap((arr, i) =>
    dmg(`charged_${i}`, info, 'atk', arr, 'charged', {
      cond: i < 4 ? 'infer' : cmpGE(constellation, 6, 'infer', ''),
      baseMulti: accord_charged_baseMulti,
    })
  ),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  dmg('skill', info, 'atk', dm.skill.dmg, 'skill'),
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),
  customDmg(
    'a4',
    info.ele,
    'charged',
    prod(percent(dm.passive2.dmg), final.atk),
    { cond: cmpGE(ascension, 4, 'infer', '') }
  ),
  customShield('c4_shield', undefined, c4Shield, {
    cond: cmpGE(constellation, 4, 'infer', ''),
  }),
  customShield('c4_pyroShield', 'pyro', c4Shield, {
    cond: cmpGE(constellation, 4, 'infer', ''),
  }),

  customParam('charged_stamina', dm.charged.stamina),
  customParam('sealDuration', dm.sealDuration),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_duration', dm.burst.duration),
  customParam('burst_sealInterval', dm.burst.sealInterval),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
