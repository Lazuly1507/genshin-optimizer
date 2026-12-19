import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  cmpGE,
  min,
  prod,
  subscript,
  sum,
} from '@genshin-optimizer/pando/engine'
import { beta7350, destIsActive } from '../common/conds'
import {
  allBoolConditionals,
  allListConditionals,
  allNumConditionals,
  customDmg,
  customHeal,
  customParam,
  notOwnBuff,
  own,
  ownBuff,
  percent,
  register,
  target,
  teamBuff,
  enemyDebuff,
} from '../util'
import { accordActive, dataGenToCharInfo, dmg, entriesForChar, grandAccordBase, talentSubscript } from './util'

const key: CharacterKey = 'Xianyun'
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
      skillParam_gen.auto[a++], // 4
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[a++],
    stam: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    trailDmg: skillParam_gen.skill[s++],
    firstLeapDmg: skillParam_gen.skill[s++],
    secondLeapDmg: skillParam_gen.skill[s++],
    thirdLeapDmg: skillParam_gen.skill[s++],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    instantDmg: skillParam_gen.burst[b++],
    coordinatedDmg: skillParam_gen.burst[b++],
    instantHealFlat: skillParam_gen.burst[b++],
    instantHealMult: skillParam_gen.burst[b++],
    deviceHealFlat: skillParam_gen.burst[b++],
    deviceHealMult: skillParam_gen.burst[b++],
    deviceHealInterval: skillParam_gen.burst[b++][0],
    dmgTriggers: skillParam_gen.burst[b++][0],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    critRate: [
      skillParam_gen.passive1[0][0],
      skillParam_gen.passive1[1][0],
      skillParam_gen.passive1[2][0],
      skillParam_gen.passive1[3][0],
    ],
    duration: skillParam_gen.passive1[4][0],
  },
  passive2: {
    plunging_dmg_inc: skillParam_gen.passive2[0][0],
    maxAtk: skillParam_gen.passive2[1][0],
    triggerInterval: skillParam_gen.passive2[2][0],
  },
  constellation2: {
    atk_: skillParam_gen.constellation2[0],
    duration: skillParam_gen.constellation2[1],
    plunging_dmg_inc_mult: skillParam_gen.constellation2[2],
  },
  constellation4: {
    heal1: skillParam_gen.constellation4[0],
    heal2: skillParam_gen.constellation4[1],
    heal3: skillParam_gen.constellation4[2],
    cd: skillParam_gen.constellation4[3],
  },
  constellation6: {
    skill_critDMG_: [
      skillParam_gen.constellation6[0],
      skillParam_gen.constellation6[1],
      skillParam_gen.constellation6[2],
    ],
    cd: skillParam_gen.constellation6[3],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own
const { a4HasStacks, c2AfterSkill } = allBoolConditionals(info.key)
const { a1Stacks } = allNumConditionals(info.key, true, 0, 4)
const { c6SkyladderUses } = allNumConditionals(info.key, true, 0, 3)
const { grandAccordActive, c6DefShred } = allBoolConditionals(info.key)
const { activeElement } = allListConditionals(info.key, ['pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro'])

// BETA ASSUMPTION: these event windows are manual because the formula sheet has no action timeline.
// C2 Accord shares the C2 window itself (CHS C2: 施放朝起鹤云的步天梯后，闲云的
// 攻击力提升20%，持续15秒；小合仪：持续期间，队伍中其他启玄角色的攻击力提升50%。):
// 持续期间 is that same 15s, so the +50% rides the existing `c2AfterSkill`
// tick and switches with it — no separate manual sub-tick. Accord (which
// carries beta7350) is still required, so beta off restores official.
const accordC2Atk = prod(
  accordActive,
  cmpGE(constellation, 2, 1),
  c2AfterSkill.ifOn(percent(0.5))
)
const grandAccordRes = prod(grandAccordBase, grandAccordActive.ifOn(1))
const c6AccordDefShred = prod(
  accordActive,
  cmpGE(constellation, 6, percent(0.3)),
  c6DefShred.ifOn(1)
)

const a1_plunging_critRate_ = cmpGE(
  ascension,
  1,
  cmpGE(
    a1Stacks,
    1,
    percent(subscript(sum(a1Stacks, -1), [...dm.passive1.critRate]))
  )
)
// Beta 7.3.50 A1 addition (CHS: 朝起鹤云的闲云冲击波每命中一个敌人，都将为
// 队伍中附近的所有角色产生一层持续20秒，至多叠加4层的「风翎」效果，使角色的
// 下落攻击的暴击率提升4%/6%/8%/10%，暴击伤害提升28%/32%/36%/40%。): one
// stack per enemy hit by the Driftcloud Wave, max 4, all nearby party
// members (Xianyun included, hence teamBuff like the CRIT Rate node).
// Official A1 is the CRIT Rate half only. The CRIT DMG rides the existing
// `a1Stacks` conditional (0-4) — same stacks, no separate sub-tick — and
// the table is by stacks held (1/2/3/4 = 28/32/36/40%), not per stack.
// No Accord prefix. Beta C1 granting an extra stack per hit only changes
// how fast stacks build, which the manual stack count already covers.
// Pending, no coefficient in raw CHS: the beta A4/C2 extra Anemo hit
// (此外，当前场上角色进行下落攻击结束时，如果触发了2次上述效果，竹星还会
// 额外消耗1层仙力助推，额外造成一次风元素伤害。) — params are unchanged from
// 7.3.0 and no multiplier is stated, so no hit node is invented. The same
// clause raises the A4 flat trigger cap from once to twice per 0.4s
// (每名角色每0.4秒至多触发2次), which is timeline/quota only; the per-hit
// flat below is unchanged.
const a1Beta_plunging_critDMG_ = prod(
  beta7350.ifOn(1),
  cmpGE(
    ascension,
    1,
    cmpGE(
      a1Stacks,
      1,
      percent(subscript(sum(a1Stacks, -1), [0.28, 0.32, 0.36, 0.4]))
    )
  )
)
const a4IncRatio = cmpGE(
  constellation,
  2,
  (1 + dm.constellation2.plunging_dmg_inc_mult) * dm.passive2.plunging_dmg_inc,
  dm.passive2.plunging_dmg_inc
)
const a4HasStacks_plunging_dmg_inc = a4HasStacks.ifOn(
  cmpGE(
    ascension,
    4,
    prod(percent(a4IncRatio), min(own.final.atk, dm.passive2.maxAtk))
  )
)
const c2AfterSkill_atk_ = c2AfterSkill.ifOn(
  cmpGE(constellation, 2, dm.constellation2.atk_)
)
const c6Wave_critDMG_ = cmpGE(
  constellation,
  6,
  cmpGE(
    c6SkyladderUses,
    1,
    percent(
      subscript(sum(c6SkyladderUses, -1), [...dm.constellation6.skill_critDMG_])
    )
  )
)

function leap(name: string, table: number[]) {
  return customDmg(
    name,
    'anemo',
    'plunging',
    prod(percent(talentSubscript(skill, table)), final.atk),
    undefined,
    ownBuff.premod.critDMG_.plunging.add(c6Wave_critDMG_)
  )
}

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Starwicker (burst); C5 Skyladder (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.atk_.add(c2AfterSkill_atk_),
  // Burst duration is a pure +4s utility effect; it does not change a formula node.
  // Accord C2: other Enlightened party members gain 50% ATK while active.
  notOwnBuff.premod.atk_.add(
    prod(accordC2Atk, cmpGE(target.common.enlightened, 1, 1))
  ),
  // Grand Accord RES reduction follows the active character's Element.
  ...(['pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro'] as const).map((ele) =>
    enemyDebuff.common.preRes[ele].add(prod(grandAccordRes, activeElement.map({ [ele]: -0.4 }, 0)))
  ),
  // Accord C6 Driftcloud Wave DEF reduction.
  enemyDebuff.common.defRed_.add(c6AccordDefShred),
  // WR teamBuff.premod.plunging_critRate_
  teamBuff.premod.critRate_.plunging.add(a1_plunging_critRate_),
  teamBuff.premod.critDMG_.plunging.add(a1Beta_plunging_critDMG_),
  // A4 flat (200% ATK cap 9,000; C2 400%/18,000 via a4IncRatio): nearby
  // ACTIVE characters' Plunging Attack shockwave, so a teamBuff gated on
  // destIsActive — the on-field teammate (or Xianyun herself, once) gets
  // it, off-field members get 0. Previously formula-local to Xianyun only.
  // LIMITATION: the engine tags moves, not hit kinds, and shockwave names
  // vary per character (plunging_low, _anemo, _cryo, ...), so this is
  // plunging-wide: the mid-air plunging hit also picks the flat up. That
  // overstates the mid-air line only; shockwave lines are exact.
  teamBuff.formula.base.plunging.add(
    prod(destIsActive, a4HasStacks_plunging_dmg_inc)
  ),

  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged'),
  dmg('plunging_dmg', info, 'atk', dm.plunging.dmg, 'plunging'),
  dmg('plunging_low', info, 'atk', dm.plunging.low, 'plunging'),
  dmg('plunging_high', info, 'atk', dm.plunging.high, 'plunging'),
  dmg('skill_trail', info, 'atk', dm.skill.trailDmg, 'skill'),
  leap('skill_leap1', dm.skill.firstLeapDmg),
  leap('skill_leap2', dm.skill.secondLeapDmg),
  leap('skill_leap3', dm.skill.thirdLeapDmg),
  dmg('burst', info, 'atk', dm.burst.instantDmg, 'burst'),
  dmg('burst_coord', info, 'atk', dm.burst.coordinatedDmg, 'burst'),
  customHeal(
    'burst_instantHeal',
    sum(
      prod(
        percent(talentSubscript(burst, dm.burst.instantHealMult)),
        final.atk
      ),
      talentSubscript(burst, dm.burst.instantHealFlat)
    )
  ),
  customHeal(
    'burst_deviceHeal',
    sum(
      prod(percent(talentSubscript(burst, dm.burst.deviceHealMult)), final.atk),
      talentSubscript(burst, dm.burst.deviceHealFlat)
    )
  ),
  customHeal('c4_heal1', prod(percent(dm.constellation4.heal1), final.atk), {
    cond: cmpGE(constellation, 4, 'infer', ''),
  }),
  customHeal('c4_heal2', prod(percent(dm.constellation4.heal2), final.atk), {
    cond: cmpGE(constellation, 4, 'infer', ''),
  }),
  customHeal('c4_heal3', prod(percent(dm.constellation4.heal3), final.atk), {
    cond: cmpGE(constellation, 4, 'infer', ''),
  }),

  customParam('charged_stam', dm.charged.stam),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_duration', dm.burst.duration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
