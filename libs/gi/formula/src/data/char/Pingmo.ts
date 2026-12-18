import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allElementKeys } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import {
  cmpEq,
  cmpGE,
  cmpNE,
  min,
  prod,
  sum,
} from '@genshin-optimizer/pando/engine'
import { destIsActive } from '../common/conds'
import { infusionPrio } from '../common/dmg'
import {
  allBoolConditionals,
  allNumConditionals,
  customParam,
  enemyDebuff,
  notOwnBuff,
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
  talentSubscript,
} from './util'

const key: CharacterKey = 'Pingmo'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

// Beta 7.3.50 (Lunaris 10000142), verified against the raw CHS text.
// Passive/constellation params are empty in stats, so those numbers are
// hardcoded below with their CHS source noted. No heal, shield, or RES
// shred anywhere in the kit.
let s = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[0], // 1
      skillParam_gen.auto[1], // 2
      skillParam_gen.auto[2], // 3x3, scaling is per hit
      skillParam_gen.auto[3], // 4
      skillParam_gen.auto[4], // 5
    ],
  },
  charged: {
    dmg: skillParam_gen.auto[5],
    stamina: skillParam_gen.auto[6][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[7],
    low: skillParam_gen.auto[8],
    high: skillParam_gen.auto[9],
  },
  skill: {
    dmg: skillParam_gen.skill[s++],
    duration: skillParam_gen.skill[s++][0], // 20s field
    cleansingOn: skillParam_gen.skill[s++],
    cleansingOff: skillParam_gen.skill[s++],
    atkCap: skillParam_gen.skill[s++][0], // 2500 ATK cap
    enigmaInterval: skillParam_gen.skill[s++][0], // 3.2s
    cd: skillParam_gen.skill[s++][0], // 15s
  },
  burst: {
    dmg: skillParam_gen.burst[b++],
    lotus: skillParam_gen.burst[b++],
    pavilion: skillParam_gen.burst[b++],
    tree: skillParam_gen.burst[b++],
    // CHS: Arbored Zithersong auto-creates and manifests every 3.4s.
    treeInterval: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0], // 18s
    enerCost: skillParam_gen.burst[b++][0], // 55
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, ascension, constellation },
} = own

/**
 * BETA ASSUMPTION: a dual-faction character alone satisfies Accord. The CHS
 * Accord text only requires at least one Yang and at least one Yin character
 * in the party and, unlike Grand Accord, does not say "another character";
 * the raw text does not explicitly confirm one character counts for both
 * sides. Pingmo is both Radiant Yang and Profound Yin, so Accord is always
 * on while she is present and there is no Accord-off case for her sheet.
 * Grand Accord is not self-activated: CHS requires another character with
 * the opposite trait, and `grandAccordBase` already enforces this via
 * `enlightened.sum >= 2` on top of `accordActive`.
 *
 * The sheet has no combat timeline, so every event window below is a manual
 * conditional:
 * BETA ASSUMPTION: `cleansing` = the character currently holds a Cleansing
 * (涤尘) stack; stack gain/consumption is not simulated.
 * BETA ASSUMPTION: `offField` = Pingmo herself is off-field (destIsActive
 * only exists for team/notOwn buffs, cf. Xiao); teammates use destIsActive.
 * BETA ASSUMPTION: `panorama` = A4 Panorama is up (10s; cast Burst, or all
 * 3 vista types manifested within 6s).
 * BETA ASSUMPTION: `c1VistaStacks` = live C1 vista stacks (6s each, one per
 * vista type, max 3).
 * BETA ASSUMPTION: `c4Vista` = a vista manifested within the last 6s.
 * BETA ASSUMPTION: `c6CleansingCrit` = inside the 3s C6 window after
 * receiving Cleansing, which is shorter than the 20s stack itself.
 * BETA ASSUMPTION: `c6AfterBurst` = inside the 8s post-Burst C6 window,
 * before 7 Normal Attack damage instances remove it.
 * BETA ASSUMPTION: `grandAccordActive` = Grand Accord triggered (another
 * opposite-faction character used Skill/Burst within the prior 8s; 30s
 * duration, 18s ICD).
 */
const {
  cleansing,
  offField,
  panorama,
  c4Vista,
  c6CleansingCrit,
  c6AfterBurst,
  grandAccordActive,
} = allBoolConditionals(info.key)
const { c1VistaStacks } = allNumConditionals(info.key, true, 0, 3)

// Utility only, no stat nodes:
// - A1: each other Liyue character cuts the Enigma manifestation interval
//   and cooldown by 0.4s, max 2 characters.
// - Cleansing stacks: 1 consumed per hit landed, AoE consumes per enemy
//   hit, 20s, max 5 stacks; Burst grants 3 stacks.
// - Skill field 20s, Enigma manifests a vista every 3.2s; Burst vistas are
//   AoE Hydro.

// Cleansing (涤尘) is flat additive Base DMG on the Shenhe template; the EN
// "DMG Bonus" label is wrong per CHS. It scales on Pingmo's current ATK,
// capped, at the Skill-level percentage, with no element restriction.
// BETA ASSUMPTION: C1 raises the ATK cap 2500 -> 3000; the CHS wording is
// loose, and reading 3000 as a cap on the flat amount would be a nerf.
const cappedAtk = min(
  final.atk,
  cmpGE(constellation, 1, 3000, dm.skill.atkCap)
)
// C2 base clause (not Accord-gated): "涤尘的伤害提升效果改为原本的150%" —
// x1.5 on the flat amount only, never on the talent base.
const c2Factor = cmpGE(constellation, 2, 1.5, 1)
const cleansingFlat = (table: number[]) =>
  prod(
    cleansing.ifOn(1),
    cappedAtk,
    percent(talentSubscript(skill, table)),
    c2Factor
  )
// On-field holders spend stacks only on Normal/Charged/Plunging; off-field
// holders only on their own Skill/Burst. On-field Skill/Burst never eat it.
const flatOn = cleansingFlat(dm.skill.cleansingOn)
const flatOff = cleansingFlat(dm.skill.cleansingOff)

// Accord P4: when Pingmo gains Cleansing, every other Enlightened character
// gains exactly as many stacks, at the same ATK cap/percentage off Pingmo's
// ATK, C2 x1.5 included (its subject is the Cleansing effect in general).
// C2 second clause, still Accord-gated: stacks are shared with every other
// teammate, not only Enlightened ones.
const eligible = cmpGE(
  sum(cmpGE(target.common.enlightened, 1, 1), cmpGE(constellation, 2, 1, 0)),
  1,
  1,
  0
)
const sharedOn = cmpNE(
  destIsActive,
  0,
  prod(accordActive, eligible, flatOn)
)
const sharedOff = cmpEq(
  destIsActive,
  0,
  prod(accordActive, eligible, flatOff),
  0
)

// Grand Accord: +30% ATK for Pingmo and every other Enlightened character.
const grandAtk_ = prod(
  grandAccordBase,
  grandAccordActive.ifOn(percent(0.3)),
  cmpGE(target.common.enlightened, 1, 1)
)

// A4 Panorama: every nearby character gains 1.6% All Elemental DMG Bonus
// per 100 of Pingmo's ATK, capped at 40%; 7 elements, not Physical.
// BETA ASSUMPTION: the 100-ATK step is continuous, not floored.
const panoramaDmg_ = prod(
  cmpGE(ascension, 4, 1, 0),
  panorama.ifOn(1),
  min(percent(0.4), prod(final.atk, percent(0.00016)))
)
// C1: vista manifestation +10% ATK per stack, max 3 (num conditionals do
// not clamp themselves); with A4 unlocked, Panorama also gives Pingmo
// +20% ATK, switching with the panorama tick itself, no separate tick.
const c1VistaAtk_ = prod(
  cmpGE(constellation, 1, 1, 0),
  min(c1VistaStacks, 3),
  percent(0.1)
)
const c1PanoramaAtk_ = prod(
  cmpGE(constellation, 1, 1, 0),
  cmpGE(ascension, 4, 1, 0),
  panorama.ifOn(percent(0.2))
)
// C4: vista manifestation reduces nearby enemies' DEF by 30% for 6s, 1 layer.
const c4DefRed_ = prod(
  cmpGE(constellation, 4, 1, 0),
  c4Vista.ifOn(percent(0.3))
)
// C6: a character who receives Cleansing gains +100% CRIT DMG for 3s. Self
// always; teammates through Accord — at C6 the C2 sharing already covers
// every teammate, which `eligible` expresses directly.
const c6CritDMG_ = prod(
  cmpGE(constellation, 6, 1, 0),
  c6CleansingCrit.ifOn(percent(1))
)
const c6SharedCritDMG_ = prod(accordActive, eligible, c6CritDMG_)
// C6 post-Burst: Hydro infusion plus flat Normal Attack DMG at 360% of
// Pingmo's ATK (no 2500 Cleansing cap, Normal only), removed after 7 Normal
// Attack damage instances.
// BETA ASSUMPTION: infusion priority is not stated in the raw text;
// non-overridable self infusion, as with Hu Tao's Skill.
const c6Window = prod(cmpGE(constellation, 6, 1, 0), c6AfterBurst.ifOn(1))
const c6NormalFlat = prod(c6Window, percent(3.6), final.atk)

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // C3 boosts Skill; C5 boosts Burst
  ownBuff.char.skill.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.burst.add(cmpGE(constellation, 5, 3)),

  // Cleansing, self: on/off-field from the manual offField conditional.
  ownBuff.formula.base.normal.add(offField.ifOff(flatOn)),
  ownBuff.formula.base.charged.add(offField.ifOff(flatOn)),
  ownBuff.formula.base.plunging.add(offField.ifOff(flatOn)),
  ownBuff.formula.base.skill.add(offField.ifOn(flatOff)),
  ownBuff.formula.base.burst.add(offField.ifOn(flatOff)),
  // Cleansing, teammates: on/off-field from the destination active flag.
  notOwnBuff.formula.base.normal.add(sharedOn),
  notOwnBuff.formula.base.charged.add(sharedOn),
  notOwnBuff.formula.base.plunging.add(sharedOn),
  notOwnBuff.formula.base.skill.add(sharedOff),
  notOwnBuff.formula.base.burst.add(sharedOff),

  teamBuff.premod.atk_.add(grandAtk_),
  allElementKeys.map((ele) => teamBuff.premod.dmg_[ele].add(panoramaDmg_)),
  ownBuff.premod.atk_.add(c1VistaAtk_),
  ownBuff.premod.atk_.add(c1PanoramaAtk_),
  enemyDebuff.common.defRed_.add(c4DefRed_),
  ownBuff.premod.critDMG_.add(c6CritDMG_),
  notOwnBuff.premod.critDMG_.add(c6SharedCritDMG_),
  ownBuff.reaction.infusionIndex.add(
    prod(c6Window, infusionPrio.nonOverridable.hydro)
  ),
  ownBuff.formula.base.normal.add(c6NormalFlat),

  // Formulas. Normal/Charged/Plunging are Physical unless infused.
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged', info, 'atk', dm.charged.dmg, 'charged'),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),
  // BETA ASSUMPTION: skill[0] is a damage scaling (98.4% Lv1) but the CHS
  // description never mentions a cast hit; modeled as one Hydro Skill hit.
  dmg('skill', info, 'atk', dm.skill.dmg, 'skill'),
  // BETA ASSUMPTION: the three vista hits (Lotus/Pavilion/Tree, AoE Hydro)
  // carry the default Burst tag; the raw text does not confirm their tag.
  dmg('burst', info, 'atk', dm.burst.dmg, 'burst'),
  dmg('burst_lotus', info, 'atk', dm.burst.lotus, 'burst'),
  dmg('burst_pavilion', info, 'atk', dm.burst.pavilion, 'burst'),
  dmg('burst_tree', info, 'atk', dm.burst.tree, 'burst'),

  customParam('cleansing_onField', flatOn),
  customParam('cleansing_offField', flatOff),
  customParam('charged_stamina', dm.charged.stamina),
  customParam('skill_duration', dm.skill.duration),
  customParam('skill_enigmaInterval', dm.skill.enigmaInterval),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_treeInterval', dm.burst.treeInterval),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
