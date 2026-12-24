import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import {
  cmpEq,
  cmpGE,
  cmpNE,
  min,
  prod,
  sum,
} from '@genshin-optimizer/pando/engine'
import { infusionPrio } from '../common/dmg'
import {
  allBoolConditionals,
  allListConditionals,
  customDmg,
  customParam,
  customSpecial,
  own,
  ownBuff,
  percent,
  register,
  target,
  teamBuff,
} from '../util'
import { dataGenToCharInfo, dmg, entriesForChar, talentSubscript } from './util'

const key: CharacterKey = 'Anastasya'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

// Hand-written from the raw Lunaris payload (10000149, EN + CHS cache),
// NOT copied from tools/lunaris-sync generated formulas (that draft lost
// the default Blessing of Love, gated Blessing too tightly, and dropped
// the bow NA / Skill / Burst initial hits and the C3/C5 talent boosts).
// The base kit is ungated: no `static.beta7350` wrapper anywhere.
let a = 0,
  s = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3x2, per hit
      skillParam_gen.auto[a++], // 4x3, per hit
      skillParam_gen.auto[a++], // 5
    ],
  },
  charged: {
    aimed: skillParam_gen.auto[a++],
    aimedCharged: skillParam_gen.auto[a++],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    tapDmg: skillParam_gen.skill[s++],
    holdDmg: skillParam_gen.skill[s++],
    crownDmg: skillParam_gen.skill[s++], // x2 per Crown attack
    crownStellarconductDmg: skillParam_gen.skill[s++],
    crownStellarswirlDmg: skillParam_gen.skill[s++],
    spearHitArr: [
      skillParam_gen.skill[s++], // 1
      skillParam_gen.skill[s++], // 2x2, per hit
      skillParam_gen.skill[s++], // 3
      skillParam_gen.skill[s++], // 4x3, per hit
      skillParam_gen.skill[s++], // 5x3, per hit
    ],
    spearStellarconductArr: [
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
      skillParam_gen.skill[s++],
    ],
    crownDuration: skillParam_gen.skill[s++][0],
    honorDuration: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    loveDmg: skillParam_gen.burst[b++],
    glimmerDmg_: skillParam_gen.burst[b++],
    crownAddStellarconductDmg: skillParam_gen.burst[b++],
    crownAddStellarswirlDmg: skillParam_gen.burst[b++],
    triumphStellarconductDmg: skillParam_gen.burst[b++],
    triumphStellarswirlDmg: skillParam_gen.burst[b++],
    evernightStellarconductDmg: skillParam_gen.burst[b++],
    evernightStellarswirlDmg: skillParam_gen.burst[b++],
    doom1CryoDmg: skillParam_gen.burst[b++], // x5, per hit
    doom1StellarconductDmg: skillParam_gen.burst[b++],
    doom1StellarswirlDmg: skillParam_gen.burst[b++],
    doom2StellarconductDmg: skillParam_gen.burst[b++],
    doom2StellarswirlDmg: skillParam_gen.burst[b++],
    doom3StellarconductDmg: skillParam_gen.burst[b++],
    doom3StellarswirlDmg: skillParam_gen.burst[b++],
    loveDuration: skillParam_gen.burst[b++][0],
    honorDuration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    critDMG_: skillParam_gen.passive1[0][0],
  },
  passive3: {
    base_stellar_dmg_: skillParam_gen.passive3![0][0],
    maxBase_stellar_dmg_: skillParam_gen.passive3![1][0],
  },
  constellation1: {
    cryoAtk_: skillParam_gen.constellation1[0],
    eleMas: skillParam_gen.constellation1[1],
  },
  constellation2: {
    love_critDMG_: skillParam_gen.constellation2[0],
    honorMulti: skillParam_gen.constellation2[1],
    specialDmg_: skillParam_gen.constellation2[2],
  },
  constellation4: {
    accoladesMulti: skillParam_gen.constellation4[0],
  },
  constellation6: {
    triumphMulti: skillParam_gen.constellation6[0],
    love_specialDmg_: skillParam_gen.constellation6[1],
    doomMulti: skillParam_gen.constellation6[2],
    honor_specialDmg_: skillParam_gen.constellation6[3],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  char: { skill, burst, ascension, constellation },
} = own
// Blessing: tap = Love, hold = Honor. Raw text: "Anastasya always holds
// the Blessing of Love when she does not hold the Blessing of Honor", so
// unset is Love, never neither.
const { blessing } = allListConditionals(info.key, ['love', 'honor'])
const { a0StellarRadiance: radianceCond } = allListConditionals(info.key, [
  'sc',
  'ss',
])
const { afterSkill, toTheNewWorld, accoladesShare } = allBoolConditionals(
  info.key
)

const loveOn = blessing.map({ love: 1, honor: 0 }, 1)
const honorOn = blessing.map({ love: 0, honor: 1 }, 0)
const radianceSc = radianceCond.map({ sc: 1, ss: 0 })
const radianceSs = radianceCond.map({ sc: 0, ss: 1 })
// Stellar-Conduct is her default Radiance (P3: in a Polestar Field she is
// in Radiance: Stellar-Conduct), so SC listings show unset or `sc` and
// hide under `ss`, mirroring Odette's coda. `radianceSc` itself (the
// Starsealed Edict flag) stays explicit-`sc` only, also as Odette.
const scOrUnsetOn = cmpGE(radianceSs, 1, '', 'infer')
const ssOn = cmpGE(radianceSs, 1, 'infer', '')
const loveCond = cmpGE(loveOn, 1, 'infer', '')
const honorCond = cmpGE(honorOn, 1, 'infer', '')
const loveScCond = cmpGE(loveOn, 1, scOrUnsetOn, '')
const loveSsCond = cmpGE(loveOn, 1, ssOn, '')
const honorScCond = cmpGE(honorOn, 1, scOrUnsetOn, '')
const honorSsCond = cmpGE(honorOn, 1, ssOn, '')

// One tick for the whole post-Skill window: P1 Accolades (20s), the C2
// Blessing effects (Love 30s / Honor 15s) and the C2/C6 Elevation all
// trigger on casting Polestar's Divine Judgment and follow the Blessing
// state, so they switch with it instead of getting manual sub-ticks.
const afterSkillOn = afterSkill.ifOn(1)
const accoladesOn = prod(afterSkillOn, cmpGE(ascension, 1, 1, 0))
// C4: Accolades bonuses become 130% of their original values.
const accoladesFactor = sum(
  1,
  cmpGE(constellation, 4, dm.constellation4.accoladesMulti, 0)
)
const c1On = cmpGE(constellation, 1, 1, 0)
const c2On = cmpGE(constellation, 2, 1, 0)
const c6On = cmpGE(constellation, 6, 1, 0)

// P1 Accolades + C1 enhancement, for the whole party (Anastasya included:
// Cryo, so she takes the ATK half). The Sealed sharing division
// (1/(4-k), 8s linger, C1 self-Seal 300%) is NOT simulated dynamically;
// `accoladesShare` is a manual one-share conditional, default off,
// granting one extra full Accolades value (the C1 self-Seal reading
// 300% x base/3 = base; the 300% clause itself is ambiguous, see
// KNOWN-DIVERGENCES.md).
const shareOn = prod(accoladesShare.ifOn(1), cmpGE(ascension, 1, 1, 0))
const accoladesCritDMG_ = (on: typeof accoladesOn) =>
  prod(on, percent(dm.passive1.critDMG_), accoladesFactor)
const accoladesAtk_ = (on: typeof accoladesOn) =>
  prod(
    on,
    c1On,
    cmpEq(target.char.ele, 'cryo', 1, 0),
    percent(dm.constellation1.cryoAtk_),
    accoladesFactor
  )
const accoladesEleMas = (on: typeof accoladesOn) =>
  prod(
    on,
    c1On,
    cmpNE(target.char.ele, 'cryo', 1, 0),
    dm.constellation1.eleMas,
    accoladesFactor
  )

// C2 Honor: Normal Attacks, The Evernight Yields to Dawn and Palestar
// Edict: Doom deal 130% of the original DMG. Independent multiplier
// folded into each covered hit's base exactly once — Doom 1-Hit Cryo
// included once, never squared. BETA ASSUMPTION: the converted Stellar
// final instances of spear Normal Attacks and the C6 Doom stage-3 proc
// are covered too (they are Normal Attack / Doom DMG); the raw text does
// not carve them out.
const c2HonorFactor = sum(
  1,
  prod(
    afterSkillOn,
    honorOn,
    c2On,
    sum(percent(dm.constellation2.honorMulti), -1)
  )
)

// Q (Love) To the New World: nearby party members deal increased Stellar
// Glimmer reaction DMG — real Reaction Bonus in `premod.dmg_.<trans>`
// (inside the 6EM curve), the Odette burst bucket.
const burst_glimmerDmg_ = prod(
  toTheNewWorld.ifOn(1),
  loveOn,
  percent(talentSubscript(burst, dm.burst.glimmerDmg_))
)

// C2 Love: Stellar Glimmer reaction CRIT DMG +50% for the party.
// `premod.critDMG_.<trans>` reaches `formula.special` only; it must not
// leak into ordinary `critDMG_` (pinned in anastasya.spec.ts).
const c2Love_critDMG_ = prod(
  afterSkillOn,
  loveOn,
  c2On,
  percent(dm.constellation2.love_critDMG_)
)

// Elevation is `trans.specialDmg_` (the Odette C6 bucket; no `elevated_`
// stat is invented). C2 +5% and C6 Love +10% are party-wide including
// Anastasya herself; C6 Honor +20% is self only. `formula.special` and
// the indirect pipeline both read `trans.specialDmg_`, so no shared
// pipeline change is needed.
const c2_specialDmg_ = prod(
  afterSkillOn,
  c2On,
  percent(dm.constellation2.specialDmg_)
)
const c6Love_specialDmg_ = prod(
  afterSkillOn,
  loveOn,
  c6On,
  percent(dm.constellation6.love_specialDmg_)
)
const c6Honor_specialDmg_ = prod(
  afterSkillOn,
  honorOn,
  c6On,
  percent(dm.constellation6.honor_specialDmg_)
)

// P3 Stellar Jubilee: party Stellar-Conduct / Stellar Swirl base DMG
// +0.7% per 100 ATK, cap 14% (at 2000 ATK), continuous, no floor —
// the Odette/Sandrone `trans.baseDmg_` shape reading `final.atk`.
// No cycle: no ATK writer reads `trans.baseDmg_`. P2 (Polestar Field
// enhancement / Starlight Prism, Stellar Vortex Lv.2, Stellar Swirl
// base reaction multiplier +10%) is deliberately not wired: the +10%
// bucket (direct multiplier vs indirect coefficient vs baseDmg_) is
// unverified and `stellarswirl` directMulti stays 1 in the shared
// reaction sheet (KNOWN-DIVERGENCES.md).
const p3_stellar_baseDmg_ = min(
  prod(percent(dm.passive3.base_stellar_dmg_), final.atk, 1 / 100),
  percent(dm.passive3.maxBase_stellar_dmg_)
)

function stellarHit(
  name: string,
  trans: 'stellarconduct' | 'stellarswirl',
  talent: typeof skill,
  table: number[],
  cond: typeof scOrUnsetOn,
  factor: number | NumNode = 1
) {
  return customSpecial(
    name,
    trans,
    'cryo',
    'skill',
    prod(final.atk, percent(talentSubscript(talent, table)), factor),
    { cond }
  )
}
const spearSc = (i: number) => dm.skill.spearStellarconductArr[i * 2]!
const spearSs = (i: number) => dm.skill.spearStellarconductArr[i * 2 + 1]!

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // WR flags.radiance `'sc'` (Starsealed Edict reads own.common.radianceSc)
  ownBuff.common.radianceSc.add(radianceSc),
  // C3 To White Nights (burst); C5 March On (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),
  // Honor: Blessed Spear Normal Attacks cannot be overridden by other
  // infusions. The spear listings below are explicit Cryo; this writer
  // covers the remaining Normal/Plunging reads in Honor mode.
  ownBuff.reaction.infusionIndex.add(
    prod(honorOn, infusionPrio.nonOverridable.cryo)
  ),

  teamBuff.premod.critDMG_.add(accoladesCritDMG_(accoladesOn)),
  teamBuff.premod.atk_.add(accoladesAtk_(accoladesOn)),
  teamBuff.premod.eleMas.add(accoladesEleMas(accoladesOn)),
  teamBuff.premod.critDMG_.add(accoladesCritDMG_(shareOn)),
  teamBuff.premod.atk_.add(accoladesAtk_(shareOn)),
  teamBuff.premod.eleMas.add(accoladesEleMas(shareOn)),

  teamBuff.premod.dmg_.stellarconduct.add(burst_glimmerDmg_),
  teamBuff.premod.dmg_.stellarswirl.add(burst_glimmerDmg_),
  teamBuff.premod.critDMG_.stellarconduct.add(c2Love_critDMG_),
  teamBuff.premod.critDMG_.stellarswirl.add(c2Love_critDMG_),

  teamBuff.trans.specialDmg_.stellarconduct.add(c2_specialDmg_),
  teamBuff.trans.specialDmg_.stellarswirl.add(c2_specialDmg_),
  teamBuff.trans.specialDmg_.stellarconduct.add(c6Love_specialDmg_),
  teamBuff.trans.specialDmg_.stellarswirl.add(c6Love_specialDmg_),
  ownBuff.trans.specialDmg_.stellarconduct.add(c6Honor_specialDmg_),
  ownBuff.trans.specialDmg_.stellarswirl.add(c6Honor_specialDmg_),

  teamBuff.trans.baseDmg_.stellarconduct.add(p3_stellar_baseDmg_),
  teamBuff.trans.baseDmg_.stellarswirl.add(p3_stellar_baseDmg_),

  // Bow Normal Attacks (Love mode; Honor replaces them with the spear).
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal', { cond: loveCond })
  ),
  dmg('charged_aimed', info, 'atk', dm.charged.aimed, 'charged', {
    cond: loveCond,
  }),
  dmg('charged_aimedCharged', info, 'atk', dm.charged.aimedCharged, 'charged', {
    cond: loveCond,
    ele: 'cryo',
  }),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),

  // Skill initial hits: tap (Love) and hold (Honor).
  dmg('skill', info, 'atk', dm.skill.tapDmg, 'skill', { cond: loveCond }),
  dmg('skill_holdDmg', info, 'atk', dm.skill.holdDmg, 'skill', {
    cond: honorCond,
  }),
  // Palestar Crown (Love): 2 Cryo hits per attack; under Radiance the
  // second instance becomes the Stellar variant below.
  dmg('skill_crownDmg', info, 'atk', dm.skill.crownDmg, 'skill', {
    cond: loveCond,
  }),
  stellarHit(
    'skill_crownStellarconductDmg',
    'stellarconduct',
    skill,
    dm.skill.crownStellarconductDmg,
    loveScCond
  ),
  stellarHit(
    'skill_crownStellarswirlDmg',
    'stellarswirl',
    skill,
    dm.skill.crownStellarswirlDmg,
    loveSsCond
  ),
  // Blessed Spear Normal Attacks (Honor): Cryo sequence plus the Stellar
  // final instance of each attack under Radiance.
  dm.skill.spearHitArr.flatMap((arr, i) =>
    customDmg(
      `skill_spearNormal_${i}`,
      'cryo',
      'normal',
      prod(final.atk, percent(talentSubscript(skill, arr)), c2HonorFactor),
      { cond: honorCond }
    )
  ),
  dm.skill.spearHitArr.flatMap((_, i) => [
    ...customSpecial(
      `skill_spearStellarconduct_${i}`,
      'stellarconduct',
      'cryo',
      'normal',
      prod(
        final.atk,
        percent(talentSubscript(skill, spearSc(i))),
        c2HonorFactor
      ),
      { cond: honorScCond }
    ),
    ...customSpecial(
      `skill_spearStellarswirl_${i}`,
      'stellarswirl',
      'cryo',
      'normal',
      prod(
        final.atk,
        percent(talentSubscript(skill, spearSs(i))),
        c2HonorFactor
      ),
      { cond: honorSsCond }
    ),
  ]),

  // Burst (Love) To the New World initial hit + Crown additional Stellar
  // instance; Palestar Edict: Triumph on unsealing.
  dmg('burst', info, 'atk', dm.burst.loveDmg, 'burst', { cond: loveCond }),
  stellarHit(
    'burst_crownAddStellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.crownAddStellarconductDmg,
    loveScCond
  ),
  stellarHit(
    'burst_crownAddStellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.crownAddStellarswirlDmg,
    loveSsCond
  ),
  stellarHit(
    'burst_triumphStellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.triumphStellarconductDmg,
    loveScCond
  ),
  stellarHit(
    'burst_triumphStellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.triumphStellarswirlDmg,
    loveSsCond
  ),
  // C6 Love proc: Triumph at 200% of its original DMG on switch-in.
  stellarHit(
    'c6_triumphStellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.triumphStellarconductDmg,
    cmpGE(constellation, 6, loveScCond, ''),
    dm.constellation6.triumphMulti
  ),
  stellarHit(
    'c6_triumphStellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.triumphStellarswirlDmg,
    cmpGE(constellation, 6, loveSsCond, ''),
    dm.constellation6.triumphMulti
  ),

  // Burst (Honor) The Evernight Yields to Dawn + Palestar Edict: Doom.
  stellarHit(
    'burst_evernightStellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.evernightStellarconductDmg,
    honorScCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_evernightStellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.evernightStellarswirlDmg,
    honorSsCond,
    c2HonorFactor
  ),
  customDmg(
    'burst_doom1CryoDmg',
    'cryo',
    'skill',
    prod(
      final.atk,
      percent(talentSubscript(burst, dm.burst.doom1CryoDmg)),
      c2HonorFactor
    ),
    { cond: honorCond }
  ),
  stellarHit(
    'burst_doom1StellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.doom1StellarconductDmg,
    honorScCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_doom1StellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.doom1StellarswirlDmg,
    honorSsCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_doom2StellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.doom2StellarconductDmg,
    honorScCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_doom2StellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.doom2StellarswirlDmg,
    honorSsCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_doom3StellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.doom3StellarconductDmg,
    honorScCond,
    c2HonorFactor
  ),
  stellarHit(
    'burst_doom3StellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.doom3StellarswirlDmg,
    honorSsCond,
    c2HonorFactor
  ),
  // C6 Honor proc: Doom stage 3 at 250% of its original DMG. The
  // "possesses all party members' Accolades" clause is not simulated
  // (tick Accolades / share manually); see KNOWN-DIVERGENCES.md.
  stellarHit(
    'c6_doom3StellarconductDmg',
    'stellarconduct',
    burst,
    dm.burst.doom3StellarconductDmg,
    cmpGE(constellation, 6, honorScCond, ''),
    prod(dm.constellation6.doomMulti, c2HonorFactor)
  ),
  stellarHit(
    'c6_doom3StellarswirlDmg',
    'stellarswirl',
    burst,
    dm.burst.doom3StellarswirlDmg,
    cmpGE(constellation, 6, honorSsCond, ''),
    prod(dm.constellation6.doomMulti, c2HonorFactor)
  ),

  customParam('passive3_stellarconduct_baseDmg_', p3_stellar_baseDmg_),
  customParam('passive3_stellarswirl_baseDmg_', p3_stellar_baseDmg_),
  customParam('skill_crownDuration', dm.skill.crownDuration),
  customParam('skill_honorDuration', dm.skill.honorDuration),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_loveDuration', dm.burst.loveDuration),
  customParam('burst_honorDuration', dm.burst.honorDuration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
