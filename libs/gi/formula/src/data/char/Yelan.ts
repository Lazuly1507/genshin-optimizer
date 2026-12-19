import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  cmpEq,
  cmpGE,
  cmpNE,
  min,
  prod,
  subscript,
  sum,
} from '@genshin-optimizer/pando/engine'
import { beta7350, destIsActive } from '../common/conds'
import {
  allBoolConditionals,
  allNumConditionals,
  customDmg,
  customParam,
  own,
  ownBuff,
  percent,
  register,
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

const key: CharacterKey = 'Yelan'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

let a = 0,
  s = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3
      skillParam_gen.auto[a++], // 4x3
    ],
  },
  charged: {
    aimed: skillParam_gen.auto[a++],
    aimedCharged: skillParam_gen.auto[a++],
    barb: skillParam_gen.auto[a++],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    dmg: skillParam_gen.skill[s++],
    resetChance: skillParam_gen.skill[s++][0],
    maxDuration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    pressDmg: skillParam_gen.burst[b++],
    throwDmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    hp_Arr: [0, ...skillParam_gen.passive1.map(([a]) => a)],
  },
  passive2: {
    baseDmg_: skillParam_gen.passive2[0][0],
    stackDmg_: skillParam_gen.passive2[1][0],
    maxDmg_: skillParam_gen.passive2[2][0],
    maxStacks: 14,
  },
  constellation1: {
    addlCharge: skillParam_gen.constellation1[0],
  },
  constellation2: {
    arrowDmg_: skillParam_gen.constellation2[0],
    cd: skillParam_gen.constellation2[1],
  },
  constellation4: {
    bonusHp_: skillParam_gen.constellation4[0],
    duration: skillParam_gen.constellation4[1],
    maxHp_: skillParam_gen.constellation4[2],
    maxStacks: 4,
  },
  constellation6: {
    charges: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
    dmg_: skillParam_gen.constellation6[2],
  },
}

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { auto, ascension, constellation },
} = own
const { a4Stacks } = allNumConditionals(
  info.key,
  true,
  0,
  dm.passive2.maxStacks
)
const { c4Stacks } = allNumConditionals(
  info.key,
  true,
  0,
  dm.constellation4.maxStacks
)

const a1_hp_ = cmpGE(
  ascension,
  1,
  subscript(own.common.eleCount, dm.passive1.hp_Arr)
)
const a4Dmg_ = cmpGE(
  ascension,
  4,
  cmpGE(
    a4Stacks,
    1,
    sum(
      percent(dm.passive2.baseDmg_),
      prod(a4Stacks, percent(dm.passive2.stackDmg_))
    )
  )
)
// Beta 7.3.50 C4 (CHS: 每次标记将在爆发时使队伍中所有角色的生命值上限提升15%，
// 持续25秒。通过这种方式，生命值上限至多获得60%提升。): 15% Max HP per Lifeline
// mark instead of the official 10%. c4Stacks is already capped at 4 marks,
// so the cap follows on its own (60% beta / 40% official) with no extra
// clamp. Beta params keep the live 0.10 and add 0.05; the description's
// 15% is the modeled value. Duration stays out of the numbers (manual
// stacks), and the whole party still receives it through teamBuff below.
const c4_hp_ = cmpGE(
  constellation,
  4,
  prod(
    c4Stacks,
    percent(beta7350.ifOn(0.15, dm.constellation4.bonusHp_))
  )
)

// Beta 7.3.50 C1 (raw CHS): 夜兰施放的元素战技命中敌人后，还会使队伍中附近
// 所有角色的元素精通提升80点，持续15秒。Flat 80 EM, not a percent, for all
// nearby party members including Yelan (teamBuff covers the source); the
// extra Skill charge in the same constellation is utility with no stat.
// Not Accord-gated: the clause carries no 小合仪 label.
// BETA ASSUMPTION: the Skill having hit an enemy, the 15s window and
// "nearby" (附近) are one manual conditional, c1AfterSkillHit, because the
// sheet has no combat timeline or positions; turning it on states the
// party is nearby. It is its own trigger, not a sub-tick of another buff.
const { c1AfterSkillHit } = allBoolConditionals(info.key)
const c1_eleMas = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 1, 1, 0),
  c1AfterSkillHit.ifOn(80)
)

// Beta 7.3.50 Accord (A4/P4/C2/C6). Utility only, no stat nodes: the
// C2 water arrow counting as an Exquisite Breakthrough Barb (modeled
// only through the barb-scoped Grand/C6 nodes below) and its 1.8s ICD.
// BETA ASSUMPTION: Breakthrough consumption, C2 barb-hit stacks, and
// Grand Accord being active are manual conditionals because the sheet
// has no combat timeline; off-field recipients follow the destination
// active flag.
const { breakthroughConsumed, grandAccordActive } = allBoolConditionals(
  info.key
)
const { c2AccordStacks } = allNumConditionals(info.key, true, 0, 10)
// C2 Accord raises both the Adapt With Ease bonus and its cap by 4% per
// barb hit, up to +40% (10 stacks), so the live 50% cap becomes 90%.
// Gated on the dice ramp being up, so stacks alone grant nothing.
const c2AccordBonus_ = prod(
  accordActive,
  cmpGE(ascension, 4, 1, 0),
  cmpGE(constellation, 2, 1, 0),
  cmpGE(a4Stacks, 1, 1, 0),
  c2AccordStacks,
  percent(0.04)
)
const a4TotalDmg_ = min(
  sum(a4Dmg_, c2AccordBonus_),
  sum(percent(0.5), c2AccordBonus_)
)
// A4 Accord: off-field characters receive the above DMG increase at 60%
// effectiveness, C2 portion included; the active character keeps the
// full live value, never 160%.
const a4OffFieldDmg_ = prod(accordActive, a4TotalDmg_, percent(0.6))
// C6 Accord is barb-only, so this stays formula-local below.
// BETA ASSUMPTION: the C6 Mastermind barbs and the C2 water arrow (which
// Accord counts as an Exquisite Breakthrough Barb) share the barb scope.
const c6BarbCritDMG_ = prod(
  accordActive,
  cmpGE(constellation, 6, 1, 0),
  percent(1.0)
)
// Grand Accord wording is 造成的伤害提升60% with no "of original DMG",
// so it is DMG Bonus in the dmg_ bucket, not a base multiplier.
const grandAccordBarbDmg_ = prod(
  grandAccordBase,
  grandAccordActive.ifOn(percent(0.6))
)
const barbBuffs = () => [
  ownBuff.premod.critDMG_.add(c6BarbCritDMG_),
  ownBuff.premod.dmg_.add(grandAccordBarbDmg_),
]

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Beware, Ye Who Wander (burst); C5 Deeper Yonder (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.hp_.add(a1_hp_),
  // WR teamBuff.premod.all_dmg_ dest-gated to active; Accord adds the
  // off-field 60% share, and C2 stacks raise bonus and cap together.
  teamBuff.premod.dmg_.add(cmpNE(destIsActive, 0, a4TotalDmg_)),
  teamBuff.premod.dmg_.add(cmpEq(destIsActive, 0, a4OffFieldDmg_, 0)),
  teamBuff.premod.hp_.add(c4_hp_),
  teamBuff.premod.eleMas.add(c1_eleMas),

  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged_aimed', info, 'atk', dm.charged.aimed, 'charged', {
    ele: 'physical',
  }),
  dmg('charged_aimedCharged', info, 'atk', dm.charged.aimedCharged, 'charged', {
    ele: 'hydro',
  }),
  dmg(
    'charged_barb',
    info,
    'hp',
    dm.charged.barb,
    'charged',
    { ele: 'hydro' },
    ...barbBuffs()
  ),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  dmg('skill', info, 'hp', dm.skill.dmg, 'skill'),
  dmg('burst_press', info, 'hp', dm.burst.pressDmg, 'burst'),
  dmg('burst_throw', info, 'hp', dm.burst.throwDmg, 'burst'),
  customDmg(
    'c2',
    'hydro',
    'burst',
    prod(percent(dm.constellation2.arrowDmg_), final.hp),
    { cond: cmpGE(constellation, 2, 'infer', '') },
    ...barbBuffs()
  ),
  // P4 Accord: coordinated attack consumes Breakthrough and fires an
  // Exquisite Breakthrough Barb, 8% Max HP AoE Hydro, Burst DMG.
  customDmg(
    'accord_exquisite_barb',
    'hydro',
    'burst',
    prod(accordActive, breakthroughConsumed.ifOn(percent(0.08)), final.hp),
    {
      cond: cmpGE(prod(accordActive, breakthroughConsumed.ifOn(1)), 1, 'infer', ''),
    },
    ...barbBuffs()
  ),
  customDmg(
    'c6',
    'hydro',
    'charged',
    prod(
      percent(talentSubscript(auto, dm.charged.barb)),
      percent(dm.constellation6.dmg_),
      final.hp
    ),
    { cond: cmpGE(constellation, 6, 'infer', '') },
    ...barbBuffs()
  ),

  customParam('skill_cd', dm.skill.cd),
  customParam('burst_duration', dm.burst.duration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
