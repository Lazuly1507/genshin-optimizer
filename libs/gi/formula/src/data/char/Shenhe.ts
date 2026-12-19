import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { cmpEq, cmpGE, max, prod } from '@genshin-optimizer/pando/engine'
import { beta7350, destIsActive } from '../common/conds'
import {
  allListConditionals,
  allNumConditionals,
  allBoolConditionals,
  customParam,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  register,
  teamBuff,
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

const key: CharacterKey = 'Shenhe'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

let s = 0,
  b = 0,
  p1 = 0,
  p2 = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[0], // 1
      skillParam_gen.auto[1], // 2
      skillParam_gen.auto[2], // 3
      skillParam_gen.auto[3], // 4x2
      skillParam_gen.auto[5], // 5
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[6],
    stamina: skillParam_gen.auto[7][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[8],
    low: skillParam_gen.auto[9],
    high: skillParam_gen.auto[10],
  },
  skill: {
    press: skillParam_gen.skill[s++],
    hold: skillParam_gen.skill[s++],
    dmgAtk_: skillParam_gen.skill[s++],
    duration: skillParam_gen.skill[s++][0],
    durationHold: skillParam_gen.skill[s++][0],
    trigger: skillParam_gen.skill[s++][0],
    triggerHold: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
    cdHold: skillParam_gen.skill[s++][0],
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    res_: skillParam_gen.burst[b++],
    dot: skillParam_gen.burst[b++],
    duration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    cryo_dmg_: skillParam_gen.passive1[p1++][0],
  },
  passive2: {
    press_dmg_: skillParam_gen.passive2[p2++][0],
    durationPress: skillParam_gen.passive2[p2++][0],
    hold_dmg_: skillParam_gen.passive2[p2++][0],
    durationHold: skillParam_gen.passive2[p2++][0],
  },
  constellation2: {
    durationInc: skillParam_gen.constellation2[0],
  },
  constellation4: {
    dmg_: skillParam_gen.constellation4[0],
    maxStacks: skillParam_gen.constellation4[1],
  },
  constellation6: {
    auto_: skillParam_gen.constellation6[0],
    duration: skillParam_gen.constellation6[1],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own
const { quill } = allListConditionals(info.key, ['quill'])
const { grand_accord_active, c6_quill_triggered, c6_quill_window } = allBoolConditionals(info.key)
const { burst: burstCond } = allListConditionals(info.key, ['burst'])
const { asc1 } = allListConditionals(info.key, ['field'])
const { asc4 } = allListConditionals(info.key, ['press'])
const { asc4Hold } = allListConditionals(info.key, ['hold'])
const { c4 } = allNumConditionals(
  info.key,
  true,
  0,
  dm.constellation4.maxStacks
)

const quillOn = quill.map({ quill: 1 })
// Flat quill amount split out so the beta C6 free-trigger node below can
// reuse it without the holding-quill tick; quillDmgInc itself is unchanged.
const quillFlat = prod(
  final.atk,
  percent(talentSubscript(skill, dm.skill.dmgAtk_))
)
const quillDmgInc = prod(quillOn, quillFlat)
const burstRes_ = prod(
  burstCond.map({ burst: 1 }),
  percent(
    talentSubscript(
      burst,
      dm.burst.res_.map((x) => -x)
    )
  )
)
const a1_cryo_dmg_ = prod(
  destIsActive,
  cmpGE(ascension, 1, percent(asc1.map({ field: dm.passive1.cryo_dmg_ })))
)
const a4Press_dmg_ = cmpGE(
  ascension,
  4,
  percent(asc4.map({ press: dm.passive2.press_dmg_ }))
)
const a4Hold_dmg_ = cmpGE(
  ascension,
  4,
  percent(asc4Hold.map({ hold: dm.passive2.hold_dmg_ }))
)
// Beta 7.3.50 A4 (CHS decisive): both variants now grant all five moves
// to 附近的队伍中所有角色 (all nearby party members, no on-field scope,
// so no destIsActive — the official nodes never had one either):
// 点按：普通攻击、重击、下落攻击、元素战技和元素爆发造成的伤害提高15%，持续10秒；
// 长按：普通攻击、重击、下落攻击、元素战技和元素爆发造成的伤害提高15%，持续15秒。
// Official 7.3.0 splits the buckets (press Skill/Burst, hold
// Normal/Charged/Plunging), so the two ticks can never double a bucket
// there.
// Beta C2 Accord REWRITES this passive, it does not add a second effect
// (CHS C2: 小合仪：突破天赋「缚灵通真法印」获得强化：施放元素战技仰灵威召将役咒后，
// 使队伍中附近的所有角色的普通攻击、重击、下落攻击、元素战技与元素爆发造成的
// 伤害提升60%，依据点按、长按，该效果分别持续10/15秒。). Same trigger, same five
// moves, same 10/15s durations, only 15% -> 60%, and the 小合仪 prefix means
// 60% needs C2 AND Accord (accordActive also carries beta7350); every other
// beta case stays 15%. So one node driven by the existing press/hold ticks:
// no variant conditional, and never 15% + 60% = 75% in a bucket.
// BETA ASSUMPTION: the text gives one passive effect per cast and never
// states that a press and a hold instance (e.g. C1's second charge)
// stack, so beta takes max(press, hold): either tick gives 15% to all
// five moves and both ticks together stay 15%, never 30% in one bucket.
const a4BetaBase_dmg_ = max(a4Press_dmg_, a4Hold_dmg_)
const c2Accord = cmpGE(constellation, 2, accordActive)
// The A4 cast window itself (either tick, ascension-gated like the nodes
// above), so the C2 Accord 60% switches with the base ticks exactly.
const a4CastOn = cmpGE(
  ascension,
  4,
  max(asc4.map({ press: 1 }), asc4Hold.map({ hold: 1 })),
  0
)
const a4Beta_dmg_ = cmpGE(
  c2Accord,
  1,
  prod(a4CastOn, percent(0.6)),
  a4BetaBase_dmg_
)
const a4SkillBurst_dmg_ = beta7350.ifOn(a4Beta_dmg_, a4Press_dmg_)
const a4Auto_dmg_ = beta7350.ifOn(a4Beta_dmg_, a4Hold_dmg_)
const c2_cryo_critDMG_ = prod(
  destIsActive,
  cmpGE(constellation, 2, percent(asc1.map({ field: dm.passive1.cryo_dmg_ })))
)
const c4Inc = cmpGE(constellation, 4, prod(c4, percent(dm.constellation4.dmg_)))
const grandAccordAtk = prod(grandAccordBase, grand_accord_active.ifOn(percent(0.3)))
const c6AccordCrit = cmpGE(
  constellation,
  6,
  prod(accordActive, c6_quill_triggered.ifOn(percent(0.7)))
)
// Beta 7.3.50 C1 is utility only, no stat node (CHS: 元素战技仰灵威召将役咒的
// 可使用次数增加1次。此外，仰灵威召将役咒点按/长按施加的「冰翎」，生效次数
// 分别提高2/3次。): +1 Skill charge and +2/+3 quill trigger quota on
// tap/hold. Quota never enters a per-hit number.
// Beta 7.3.50 C4 addition (CHS: 若当次清除的「霜霄诀」层数至少为10层，还会使
// 本次元素战技仰灵威召将役咒的暴击率提升100%。): +100% CRIT Rate for that
// Skill cast only (本次元素战技), derived automatically from the existing
// `c4` stacks-cleared conditional — no new tick, it switches with the
// stack count. No Accord prefix. The 5%-per-stack DMG node above is
// official and untouched.
const c4Beta_skill_critRate_ = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 4, 1, 0),
  cmpGE(c4, 10, percent(1))
)
// Beta 7.3.50 C6 rewrite (CHS: 施放元素战技仰灵威召将役咒后，依据点按/长按，
// 队伍中附近的所有角色分别获得持续10/15秒的「（test）效果」：无论是否持有
// 「冰翎」，进行普通攻击与重击时，都能触发「冰翎」的效果，且不会减少「冰翎」
// 的生效次数。 小合仪：触发「冰翎」的效果时，还会使本次攻击的暴击伤害提升70%。)
// Official 7.3.0 C6 is only 角色通过普通攻击伤害与重击伤害触发「冰翎」的效果时，
// 将不再会减少「冰翎」的生效次数 (NA/CA triggers do not consume quota) —
// quota only, which is why official has no C6 stat node and beta off needs
// none either. EN 7.3.50 still carries that old text verbatim, Accord
// clause included; CHS decides. The one numbered delta is the known quill
// flat itself, now reachable on NA/CA without holding quill, for all
// nearby party members (Shenhe included, hence teamBuff). Modeled as a
// delta only while the quill tick is OFF, so holding quill + this window
// never double-counts one trigger; skill/burst/plunging still need the
// quill tick. The Accord +70% CRIT DMG (c6AccordCrit above) stays on its
// own c6_quill_triggered tick, scoped below to quill-triggering attacks
// (Cryo/Hydro-Enlightened, five moves), not NA/CA only.
// BETA ASSUMPTION: `c6_quill_window` = the 10/15s (test) window after
// casting the Skill; the sheet has no combat timeline, and the effect has
// no final name yet (「（test）效果」 in raw CHS), so the conditional name
// describes the window, not an invented name. Tap vs hold changes only
// duration, never a number.
// BETA ASSUMPTION: "trigger the quill effect" keeps the quill's own
// element definition — Cryo DMG, plus Hydro DMG from Enlightened members
// under Accord (the Accord clause states no C6 exclusion, so none is
// inferred). Whether a Physical or other-element NA/CA triggers anything
// is not stated and stays unmodeled/pending; do not read this node as
// settling it.
const c6BetaFreeQuillGate = prod(
  beta7350.ifOn(1),
  cmpGE(constellation, 6, 1, 0),
  c6_quill_window.ifOn(1),
  cmpEq(quillOn, 0, 1)
)
const c6BetaFreeQuill_dmgInc = prod(c6BetaFreeQuillGate, quillFlat)
const quillMoves = ['normal', 'charged', 'plunging', 'skill', 'burst'] as const

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 Billet Reinforcing (skill); C5 Divine Compendium (burst)
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  ownBuff.premod.dmg_.skill.add(c4Inc),
  ownBuff.premod.critRate_.skill.add(c4Beta_skill_critRate_),
  ownBuff.premod.atk_.add(grandAccordAtk),
  // C6 Accord +70% CRIT DMG is for "this attack" that triggered Icy Quill
  // (CHS only: 触发「冰翎」的效果时，还会使本次攻击的暴击伤害提升70%), so the
  // manual tick is scoped to exactly the attacks that can trigger it:
  // Cryo (plus Hydro from Enlightened members under Accord) in the five
  // quill moves. Never Physical, never elemental-move hits, never a bare
  // team critDMG_. The tick still represents the user asserting this hit
  // triggered the quill; the sheet cannot verify the trigger itself.
  ...quillMoves.flatMap((move) => [
    teamBuff.premod.critDMG_.cryo[move].add(c6AccordCrit),
    teamBuff.premod.critDMG_.hydro[move].add(
      prod(c6AccordCrit, cmpGE(target.common.enlightened, 1, 1))
    ),
  ]),
  // Icy Quill flat: Cryo DMG from Normal/Charged/Plunging/Skill/Burst only
  // (the quill's own move list), plus Hydro from Enlightened members under
  // Accord. Move-tagged so elemental-move hits never pick it up.
  ...quillMoves.flatMap((move) => [
    teamBuff.formula.base.cryo[move].add(quillDmgInc),
    teamBuff.formula.base.hydro[move].add(
      prod(quillDmgInc, accordActive, cmpGE(target.common.enlightened, 1, 1))
    ),
  ]),
  // Beta C6 free quill: NA/CA only, element+move tags together so no
  // other move or element picks it up.
  teamBuff.formula.base.cryo.normal.add(c6BetaFreeQuill_dmgInc),
  teamBuff.formula.base.cryo.charged.add(c6BetaFreeQuill_dmgInc),
  teamBuff.formula.base.hydro.normal.add(
    prod(
      c6BetaFreeQuill_dmgInc,
      accordActive,
      cmpGE(target.common.enlightened, 1, 1)
    )
  ),
  teamBuff.formula.base.hydro.charged.add(
    prod(
      c6BetaFreeQuill_dmgInc,
      accordActive,
      cmpGE(target.common.enlightened, 1, 1)
    )
  ),
  enemyDebuff.common.preRes.cryo.add(burstRes_),
  enemyDebuff.common.preRes.physical.add(burstRes_),
  teamBuff.premod.dmg_.cryo.add(a1_cryo_dmg_),
  teamBuff.premod.dmg_.skill.add(a4SkillBurst_dmg_),
  teamBuff.premod.dmg_.burst.add(a4SkillBurst_dmg_),
  teamBuff.premod.dmg_.normal.add(a4Auto_dmg_),
  teamBuff.premod.dmg_.charged.add(a4Auto_dmg_),
  teamBuff.premod.dmg_.plunging.add(a4Auto_dmg_),
  teamBuff.premod.critDMG_.cryo.add(c2_cryo_critDMG_),

  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged'),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  // C4's 5%/stack is the ownBuff.premod.dmg_.skill node above only; a
  // formula-local copy here doubled it to 10%/stack.
  dmg('skill_press', info, 'atk', dm.skill.press, 'skill'),
  dmg('skill_hold', info, 'atk', dm.skill.hold, 'skill'),
  customParam('quillDmgInc', quillDmgInc),
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),
  dmg('burst_dot', info, 'atk', dm.burst.dot, 'burst'),

  customParam('charged_stamina', dm.charged.stamina),
  customParam('skill_cd', dm.skill.cd),
  customParam('skill_cdHold', dm.skill.cdHold),
  customParam('burst_duration', dm.burst.duration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
