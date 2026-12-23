import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpGE, min, prod, sum } from '@genshin-optimizer/pando/engine'
import { beta7350, destIsActive } from '../common/conds'
import {
  allBoolConditionals,
  allNumConditionals,
  customHeal,
  customDmg,
  customParam,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  register,
  teamBuff,
} from '../util'
import { accordActive, grandAccordBase, dataGenToCharInfo, dmg, entriesForChar, shield } from './util'

const key: CharacterKey = 'Zhongli'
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
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
      skillParam_gen.auto[a++],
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
    stele: skillParam_gen.skill[s++],
    resonance: skillParam_gen.skill[s++],
    pressCD: skillParam_gen.skill[s++][0],
    holdDMG: skillParam_gen.skill[s++],
    shield: skillParam_gen.skill[s++],
    shield_: skillParam_gen.skill[s++],
    shileDuration: skillParam_gen.skill[s++][0],
    holdCD: skillParam_gen.skill[s++][0],
    enemyRes_: -0.2,
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    shield_: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    auto_: skillParam_gen.passive2[p2++][0],
    skill_: skillParam_gen.passive2[p2++][0],
    burst_: skillParam_gen.passive2[p2++][0],
  },
  constellation4: {
    durationInc: skillParam_gen.constellation4[1],
  },
  constellation6: {
    hp_: skillParam_gen.constellation6[1],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { ascension, constellation },
} = own
// WR cond(key, 'skill' | 'p1')
const { skill } = allBoolConditionals(info.key)
// BETA ASSUMPTION: `grandAccordActive` = Grand Accord triggered (another
// opposite-faction character used Skill/Burst within the prior 8s; 30s
// duration, 18s ICD). The sheet has no combat timeline, so the window is a
// manual conditional, separate from `lithicUnity` (the recipient condition).
const { lithicUnity, empyrean_resonance_icd, c1_two_steles, jade_shielded, splendorous_heavens, grandAccordActive, c4AfterBurst } = allBoolConditionals(info.key)
const { p1: p1Stacks } = allNumConditionals(info.key, true, 0, 5)

const skill_enemyRes_ = skill.ifOn(percent(dm.skill.enemyRes_))
const p1_shield_ = cmpGE(
  ascension,
  1,
  prod(p1Stacks, percent(dm.passive1.shield_))
)
// WR premod.*_dmgInc from premod.hp (TODO total). Read premod.hp@agg so formula.base cannot cycle.
const p4AutoDmgInc = cmpGE(
  ascension,
  4,
  prod(percent(dm.passive2.auto_), own.premod.hp.sheet('agg'))
)
const p4SkillDmgInc = cmpGE(
  ascension,
  4,
  prod(percent(dm.passive2.skill_), own.premod.hp.sheet('agg'))
)
const p4BurstDmgInc = cmpGE(
  ascension,
  4,
  prod(percent(dm.passive2.burst_), own.premod.hp.sheet('agg'))
)
// Beta 7.3.50 C4 additions (CHS: 天星的影响范围扩大20%，石化效果持续时间延长
// 2秒，造成的伤害提高200%。此外，施放元素爆发天星后，钟离的生命值提升50%，
// 持续15秒。). Official C4 is only the AoE/petrification utility. The 200%
// is 造成的伤害提高200% with no "of original DMG" and no flat amount, so
// it is DMG Bonus in the Burst bucket, permanent at C4: no tick, no
// Accord prefix in the text. Range/petrification stay utility.
// BETA ASSUMPTION: `c4AfterBurst` = the 15s window after casting Planet
// Befall; the sheet has no combat timeline. The +50% HP is Zhongli only
// (钟离的生命值) in premod.hp_ (percent of base HP, like every hp_ node),
// so the A4 flat nodes above, which read premod.hp, and the shield/Accord
// HP scaling all pick it up automatically. UI note: a Burst evaluated
// with this tick on is the NEXT Burst inside the 15s window eating the HP
// buff, which is correct; turn the tick off for the Burst that grants it.
const c4Beta_burst_dmg_ = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 4, percent(2))
)
const c4Beta_hp_ = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 4, 1, 0),
  c4AfterBurst.ifOn(percent(0.5))
)
const resonanceActive = prod(accordActive, lithicUnity.ifOn(1), empyrean_resonance_icd.ifOn(1))
const resonanceDmg = prod(final.hp, percent(0.259), resonanceActive,
  sum(1, prod(cmpGE(constellation, 1, prod(lithicUnity.ifOn(1), c1_two_steles.ifOn(1)), 0), percent(0.3)))
)
const resonanceShred = prod(resonanceActive, -1, min(prod(final.hp, 0.001, percent(0.0025)), percent(0.1)))

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Dominus Lapidis (skill); C5 Planet Befall (burst)
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  // WR teamBuff.premod.<ele>_enemyRes_ (attacker tag); Pando enemy preRes. Keep WR sign.
  allElementWithPhyKeys.map((ele) =>
    enemyDebuff.common.preRes[ele].add(skill_enemyRes_)
  ),
  // WR teamBuff.premod.shield_ (whole-party, not dest-gated)
  teamBuff.premod.shield_.add(p1_shield_),
  // Lithic Unity only ever exists on the on-field character (CHS Accord:
  // 处于岩脊附近的当前场上角色会获得千岩同心效果), so the Grand Accord clause
  // (大合仪：处于千岩同心效果影响下的角色，护盾强效提升25%。) reaches that character
  // alone: teamBuff gated by destIsActive (the Ganyu A4 / Bennett
  // convention), never the whole party and never ownBuff, since the
  // recipient is whoever is on field, Zhongli included.
  teamBuff.premod.shield_.add(prod(destIsActive, grandAccordBase, grandAccordActive.ifOn(1), lithicUnity.ifOn(1), percent(0.25))),
  // C2 is an Accord delta (CHS C2: 小合仪：处于玉璋护盾庇护下的角色，对敌人造成的
  // 伤害提升50%。), not a plain beta one, so accordActive (beta7350 included)
  // stays. A Jade Shield only protects the current on-field character, so
  // the +50% DMG Bonus is destIsActive-gated too: off-field members get 0
  // even with the shield tick on.
  // BETA ASSUMPTION: the raw EN/CHS C2 text
  // (`accord_c2_shielded_dmg_bonus`) has no "Active characters" /
  // 当前场上角色 clause (unlike `accord_p4_lithic_unity`); the on-field
  // gate is kept by the Jade Shield / Lithic Unity convention (only the
  // on-field character is shielded), not quoted text, until the live
  // version is verified.
  teamBuff.premod.dmg_.add(cmpGE(constellation, 2, prod(destIsActive, accordActive, jade_shielded.ifOn(1), percent(0.5)), 0)),
  allElementWithPhyKeys.map((ele) => enemyDebuff.common.preRes[ele].add(resonanceShred)),
  ownBuff.formula.base.normal.add(p4AutoDmgInc),
  ownBuff.formula.base.charged.add(p4AutoDmgInc),
  ownBuff.formula.base.plunging.add(p4AutoDmgInc),
  ownBuff.formula.base.skill.add(p4SkillDmgInc),
  ownBuff.formula.base.burst.add(p4BurstDmgInc),
  ownBuff.premod.dmg_.burst.add(c4Beta_burst_dmg_),
  ownBuff.premod.hp_.add(c4Beta_hp_),

  // Formulas
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged'),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  dmg('skill_stele', info, 'atk', dm.skill.stele, 'skill'),
  dmg('skill_resonance', info, 'atk', dm.skill.resonance, 'skill'),
  customDmg('accord_empyrean_resonance', 'geo', 'elemental', resonanceDmg, { cond: cmpGE(resonanceActive, 1, 'infer', '') }),
  // BETA ASSUMPTION: C6 spear scales on final.hp (Max HP); the raw wording
  // does not settle current HP vs Max HP, and the sheet has no current-HP
  // state.
  customDmg('accord_c6_splendorous_spear', 'geo', 'elemental', prod(final.hp, percent(0.59), accordActive, cmpGE(constellation, 6, 1, 0), splendorous_heavens.ifOn(1)), { cond: cmpGE(prod(accordActive, cmpGE(constellation, 6, 1, 0), splendorous_heavens.ifOn(1)), 1, 'infer', '') }),
  dmg('skill_holdDMG', info, 'atk', dm.skill.holdDMG, 'skill'),
  shield('skill_shield', 'hp', dm.skill.shield_, dm.skill.shield, 'skill', {
    ele: 'geo',
  }),
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),
  customHeal('c6_heal', prod(percent(dm.constellation6.hp_), final.hp), {
    cond: cmpGE(constellation, 6, 'infer', ''),
  }),

  customParam('p4normalDmgInc', p4AutoDmgInc, {
    cond: cmpGE(ascension, 4, 'infer', ''),
  }),
  customParam('p4ChargedDmgInc', p4AutoDmgInc, {
    cond: cmpGE(ascension, 4, 'infer', ''),
  }),
  customParam('p4PlungingDmgInc', p4AutoDmgInc, {
    cond: cmpGE(ascension, 4, 'infer', ''),
  }),
  customParam('p4SKillDmgInc', p4SkillDmgInc, {
    cond: cmpGE(ascension, 4, 'infer', ''),
  }),
  customParam('p4BurstDmgInc', p4BurstDmgInc, {
    cond: cmpGE(ascension, 4, 'infer', ''),
  })
)
