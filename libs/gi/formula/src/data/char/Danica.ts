import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import { cmpGE, cmpNE, min, prod, sum } from '@genshin-optimizer/pando/engine'
import { destIsActive } from '../common/conds'
import { infusionPrio } from '../common/dmg'
import {
  allBoolConditionals,
  allListConditionals,
  allNumConditionals,
  customDmg,
  customParam,
  customShield,
  customSpecial,
  enemyDebuff,
  own,
  ownBuff,
  percent,
  register,
  teamBuff,
} from '../util'
import { dataGenToCharInfo, dmg, entriesForChar, talentSubscript } from './util'

const key: CharacterKey = 'Danica'
const data_gen = allStats.char.data[key]
const skillParam_gen = allStats.char.skillParam[key]

// Hand-written from the raw Lunaris payload (10000147, EN + CHS cache,
// beta 7.3.50). Danica is pure beta: she is registered in
// beta7350CharacterKeys so quick-create hides her when beta is off, and
// every conditional below defaults off/unset so an untouched Danica
// changes no teammate numbers.
let a = 0,
  s = 0,
  b = 0
const dm = {
  normal: {
    hitArr: [
      skillParam_gen.auto[a++], // 1
      skillParam_gen.auto[a++], // 2
      skillParam_gen.auto[a++], // 3x2, per hit
      skillParam_gen.auto[a++], // 4
    ],
    chargedCyclic: skillParam_gen.auto[a++],
    chargedFinal: skillParam_gen.auto[a++],
    chargedStamina: skillParam_gen.auto[a++][0],
    chargedMaxDuration: skillParam_gen.auto[a++][0],
  },
  plunging: {
    dmg: skillParam_gen.auto[a++],
    low: skillParam_gen.auto[a++],
    high: skillParam_gen.auto[a++],
  },
  skill: {
    skillDmg: skillParam_gen.skill[s++],
    protectStellarconductDmg: skillParam_gen.skill[s++],
    purgeStellarconductDmg: skillParam_gen.skill[s++],
    coordinatedDmg: skillParam_gen.skill[s++],
    shieldAtk_: skillParam_gen.skill[s++],
    shieldFlat: skillParam_gen.skill[s++],
    anchorHitArr: [
      skillParam_gen.skill[s++], // 1
      skillParam_gen.skill[s++], // 2
      skillParam_gen.skill[s++], // 3x2, per hit
      skillParam_gen.skill[s++], // 4
    ],
    anchorDuration: skillParam_gen.skill[s++][0],
    protectCd: skillParam_gen.skill[s++][0],
    cd: skillParam_gen.skill[s++][0],
  },
  burst: {
    hit1ElectroDmg: skillParam_gen.burst[b++],
    hit1StellarconductDmg: skillParam_gen.burst[b++],
    hit234ElectroDmg: skillParam_gen.burst[b++],
    hit5ElectroDmg: skillParam_gen.burst[b++],
    hit5StellarconductDmg: skillParam_gen.burst[b++],
    atkBonusRatio: skillParam_gen.burst[b++],
    atkBonusCap: skillParam_gen.burst[b++],
    purgeDmgInc_: skillParam_gen.burst[b++],
    buffDuration: skillParam_gen.burst[b++][0],
    cd: skillParam_gen.burst[b++][0],
    enerCost: skillParam_gen.burst[b++][0],
  },
  passive1: {
    electroRes_: skillParam_gen.passive1[0][0],
    radianceElectroRes_: skillParam_gen.passive1[1][0],
    radianceCryoRes_: skillParam_gen.passive1[2][0],
  },
  passive2: {
    value_: skillParam_gen.passive2[0][0],
  },
  passive3: {
    base_stellarconduct_dmg_: skillParam_gen.passive3![0][0],
    maxBase_stellarconduct_dmg_: skillParam_gen.passive3![1][0],
  },
  constellation1: {
    royalGuardEnhance: skillParam_gen.constellation1[0],
    cleanerEnhance: skillParam_gen.constellation1[1],
  },
  constellation2: {
    purgeMulti: skillParam_gen.constellation2[0],
    chorusAtk_: skillParam_gen.constellation2[1],
    chorusCleanerAtk_: skillParam_gen.constellation2[2],
  },
  constellation6: {
    specialDmg_: skillParam_gen.constellation6[0],
    royalScDmgPer1000Atk_: skillParam_gen.constellation6[1],
    royalScDmgCap_: skillParam_gen.constellation6[2],
    cleanerPurgeCritRatePer500Atk_: skillParam_gen.constellation6[3],
    cleanerPurgeCritDMGPer500Atk_: skillParam_gen.constellation6[4],
    cleanerPurgeCritRateCap_: skillParam_gen.constellation6[5],
    cleanerPurgeCritDMGCap_: skillParam_gen.constellation6[6],
  },
} as const

const info = dataGenToCharInfo(data_gen)
const {
  final,
  premod,
  char: { skill, burst, ascension, constellation },
} = own

// Attendant Form: unset = no form (default off). Royal Guard comes from
// Will to Protect, Cleaner from Will to Purge; the form cannot change
// during one Storm Anchor.
const { attendant } = allListConditionals(info.key, ['royalGuard', 'cleaner'])
const { stormAnchor, afterBurst, radianceSc } = allBoolConditionals(info.key)
const { purgeStacks } = allNumConditionals(info.key, true, 0, 3)

const royalOn = attendant.map({ royalGuard: 1, cleaner: 0 }, 0)
const cleanerOn = attendant.map({ royalGuard: 0, cleaner: 1 }, 0)
const royalCond = cmpGE(royalOn, 1, 'infer', '')
const cleanerCond = cmpGE(cleanerOn, 1, 'infer', '')
const anchorOn = stormAnchor.ifOn(1)
const afterBurstOn = afterBurst.ifOn(1)
const radianceOn = radianceSc.ifOn(1)
const c1On = cmpGE(constellation, 1, 1, 0)
const c2On = cmpGE(constellation, 2, 1, 0)
const c6On = cmpGE(constellation, 6, 1, 0)

// Q enhancement (20s after Rite to Cleanse the World, in Attendant Form).
// Royal Guard: party flat ATK = ratio x Danica ATK, capped. Reads
// `premod.atk` aggregate (Iansan/Nicole precedent) so the teamBuff
// final.atk writer cannot cycle back into itself. C1 enhances the
// effect by +100% (x2); BETA ASSUMPTION: the cap is enhanced too —
// otherwise C1 would do nothing at high ATK (KNOWN-DIVERGENCES.md).
const burst_royalAtk = prod(
  afterBurstOn,
  royalOn,
  min(
    prod(
      percent(talentSubscript(burst, dm.burst.atkBonusRatio)),
      premod.atk.sheet('agg')
    ),
    talentSubscript(burst, dm.burst.atkBonusCap)
  ),
  sum(1, prod(c1On, dm.constellation1.royalGuardEnhance))
)
// Cleaner: Will to Purge DMG increased (70.27% at Lv.10), enhanced by
// C1 +120% (x2.2). BETA ASSUMPTION: bucket unverified — wired as a
// listing-local `premod.dmg_.stellarconduct` overlay on the Purge
// listings only (Zibai C1 precedent), so it cannot leak into ordinary
// dmg_ or other Stellar-Conduct hits (KNOWN-DIVERGENCES.md).
const burst_cleanerPurgeDmg_ = prod(
  afterBurstOn,
  cleanerOn,
  percent(talentSubscript(burst, dm.burst.purgeDmgInc_)),
  sum(1, prod(c1On, dm.constellation1.cleanerEnhance))
)

// C2 Raise a Chorus: summoning the Storm Anchor grants the party 10
// stacks; a Stellar-Conduct hit consumes one stack for +80% of Danica's
// ATK as flat DMG. Danica in Cleaner consumes up to 2 stacks for +500%
// of her ATK. Conservative reading: 500% is the TOTAL for her Purge hit
// (replacing the 80%), never 80 + 500. Modeled as teamBuff dmgInc 80%
// for everyone plus an ownBuff top-up of 420% in Cleaner, both gated on
// the Anchor being up. BETA ASSUMPTION (KNOWN-DIVERGENCES.md).
const chorusTeam_dmgInc = prod(
  anchorOn,
  c2On,
  prod(percent(dm.constellation2.chorusAtk_), final.atk)
)
const chorusCleanerTopUp_dmgInc = prod(
  anchorOn,
  cleanerOn,
  c2On,
  prod(
    sum(
      percent(dm.constellation2.chorusCleanerAtk_),
      percent(-dm.constellation2.chorusAtk_)
    ),
    final.atk
  )
)

// P1 Hymn of Ancient Waves: the Storm Anchor shreds enemy Electro RES
// by 15%; under Radiance: Stellar-Conduct a further Electro -15% and
// Cryo -30%.
const p1_electroRes_ = prod(
  anchorOn,
  cmpGE(ascension, 1, 1, 0),
  percent(-dm.passive1.electroRes_)
)
const p1_radianceElectroRes_ = prod(
  anchorOn,
  radianceOn,
  cmpGE(ascension, 1, 1, 0),
  percent(-dm.passive1.radianceElectroRes_)
)
const p1_radianceCryoRes_ = prod(
  anchorOn,
  radianceOn,
  cmpGE(ascension, 1, 1, 0),
  percent(-dm.passive1.radianceCryoRes_)
)

// P2 Time to Clean House: after Will to Purge, ATK SPD +20% per stack
// (max 3); after Will to Protect, ATK +20%. Both ride the Attendant
// Form tick until the form ends.
const p2_cleanerAtkSPD_ = prod(
  cleanerOn,
  cmpGE(ascension, 4, 1, 0),
  percent(dm.passive2.value_),
  min(purgeStacks, 3)
)
const p2_royalAtk_ = prod(
  royalOn,
  cmpGE(ascension, 4, 1, 0),
  percent(dm.passive2.value_)
)

// P3 Stellar Jubilee: Superconduct becomes Stellar-Conduct (shared
// reaction sheet) and party Base Stellar-Conduct DMG +0.7% per 100 ATK,
// cap 14%, continuous (Anastasya/Odette shape). Text names only
// Stellar-Conduct, so no stellarswirl writer. BETA ASSUMPTION:
// continuous linear, not stepped tiers (KNOWN-DIVERGENCES.md).
const p3_stellarconduct_baseDmg_ = min(
  prod(percent(dm.passive3.base_stellarconduct_dmg_), final.atk, 1 / 100),
  percent(dm.passive3.maxBase_stellarconduct_dmg_)
)

// C6: while the Storm Anchor exists, party Stellar-Conduct DMG is
// Elevated by 15% — `trans.specialDmg_` (Odette/Anastasya bucket).
const c6_specialDmg_ = prod(
  anchorOn,
  c6On,
  percent(dm.constellation6.specialDmg_)
)
// C6 Royal Guard: the active character's Stellar-Conduct DMG +10% per
// 1000 ATK of Danica, cap 40%. BETA ASSUMPTION: Reaction Bonus bucket
// `premod.dmg_.stellarconduct`, destIsActive-gated so only the on-field
// member receives it (KNOWN-DIVERGENCES.md).
const c6_royalScDmg_ = prod(
  royalOn,
  c6On,
  cmpNE(destIsActive, 0, 1, 0),
  min(
    prod(percent(dm.constellation6.royalScDmgPer1000Atk_), final.atk, 1 / 1000),
    percent(dm.constellation6.royalScDmgCap_)
  )
)
// C6 Cleaner: Will to Purge CRIT Rate +2.5% / CRIT DMG +25% per 500 ATK,
// caps 10% / 100%, continuous. Listing-local plain CRIT overlays on the
// Purge listings only, no move tag (Linnea C2 precedent).
const c6_cleanerPurgeCritRate_ = prod(
  cleanerOn,
  c6On,
  min(
    prod(
      percent(dm.constellation6.cleanerPurgeCritRatePer500Atk_),
      final.atk,
      1 / 500
    ),
    percent(dm.constellation6.cleanerPurgeCritRateCap_)
  )
)
const c6_cleanerPurgeCritDMG_ = prod(
  cleanerOn,
  c6On,
  min(
    prod(
      percent(dm.constellation6.cleanerPurgeCritDMGPer500Atk_),
      final.atk,
      1 / 500
    ),
    percent(dm.constellation6.cleanerPurgeCritDMGCap_)
  )
)

// Royal Aegis shield (Will to Protect; C4 also grants it on entering
// Cleaner, so the listing is not form-gated). 250% absorption vs
// Electro via the element variant.
const shieldBase = sum(
  prod(percent(talentSubscript(skill, dm.skill.shieldAtk_)), final.atk),
  talentSubscript(skill, dm.skill.shieldFlat)
)

function purgeHit(
  name: string,
  factor: number | NumNode,
  cond: typeof cleanerCond
) {
  return customSpecial(
    name,
    'stellarconduct',
    'electro',
    'skill',
    prod(
      final.atk,
      percent(talentSubscript(skill, dm.skill.purgeStellarconductDmg)),
      factor
    ),
    { cond },
    ownBuff.premod.dmg_.stellarconduct.add(burst_cleanerPurgeDmg_),
    ownBuff.premod.critRate_.add(c6_cleanerPurgeCritRate_),
    ownBuff.premod.critDMG_.add(c6_cleanerPurgeCritDMG_)
  )
}

export default register(
  info.key,
  entriesForChar(info, data_gen),
  // WR flags.radiance `'sc'` (Starsealed Edict reads own.common.radianceSc)
  ownBuff.common.radianceSc.add(radianceOn),
  // C3 Rite to Cleanse the World (burst); C5 Scouring Anchor (skill)
  ownBuff.char.burst.add(cmpGE(constellation, 3, 3)),
  ownBuff.char.skill.add(cmpGE(constellation, 5, 3)),
  // Storm Anchor Normal Attacks are Electro and cannot be overridden.
  ownBuff.reaction.infusionIndex.add(
    prod(anchorOn, infusionPrio.nonOverridable.electro)
  ),

  teamBuff.final.atk.add(burst_royalAtk),
  teamBuff.trans.dmgInc.stellarconduct.add(chorusTeam_dmgInc),
  ownBuff.trans.dmgInc.stellarconduct.add(chorusCleanerTopUp_dmgInc),
  teamBuff.trans.baseDmg_.stellarconduct.add(p3_stellarconduct_baseDmg_),
  teamBuff.trans.specialDmg_.stellarconduct.add(c6_specialDmg_),
  teamBuff.premod.dmg_.stellarconduct.add(c6_royalScDmg_),

  enemyDebuff.common.preRes.electro.add(p1_electroRes_),
  enemyDebuff.common.preRes.electro.add(p1_radianceElectroRes_),
  enemyDebuff.common.preRes.cryo.add(p1_radianceCryoRes_),

  ownBuff.premod.atkSPD_.add(p2_cleanerAtkSPD_),
  ownBuff.premod.atk_.add(p2_royalAtk_),

  // Claymore Normal / Charged / Plunging.
  dm.normal.hitArr.flatMap((arr, i) =>
    dmg(`normal_${i}`, info, 'atk', arr, 'normal')
  ),
  dmg('charged_cyclic', info, 'atk', dm.normal.chargedCyclic, 'charged'),
  dmg('charged_final', info, 'atk', dm.normal.chargedFinal, 'charged'),
  Object.entries(dm.plunging).flatMap(([k, v]) =>
    dmg(`plunging_${k}`, info, 'atk', v, 'plunging')
  ),

  // Skill: initial Electro hit, then the Attendant Form choice.
  dmg('skill', info, 'atk', dm.skill.skillDmg, 'skill'),
  // Will to Protect (Royal Guard): direct Stellar-Conduct + Royal Aegis.
  customSpecial(
    'skill_protectStellarconductDmg',
    'stellarconduct',
    'electro',
    'skill',
    prod(
      final.atk,
      percent(talentSubscript(skill, dm.skill.protectStellarconductDmg))
    ),
    { cond: royalCond }
  ),
  // Will to Purge (Cleaner): direct Stellar-Conduct, carrying the Q
  // Cleaner overlay and the C6 Cleaner CRIT overlays.
  purgeHit('skill_purgeStellarconductDmg', 1, cleanerCond),
  // C2 Cleansing Edict: hold Normal Attack to use Will to Purge at 150%
  // of its original DMG (explicit % of original in the text).
  purgeHit(
    'skill_purgeC2StellarconductDmg',
    dm.constellation2.purgeMulti,
    cmpGE(constellation, 2, cleanerCond, '')
  ),
  // Storm Anchor coordinated Electro attack (off-field) and its
  // Electro Normal Attack sequence.
  dmg('skill_coordinatedDmg', info, 'atk', dm.skill.coordinatedDmg, 'skill', {
    cond: cmpGE(anchorOn, 1, 'infer', ''),
  }),
  dm.skill.anchorHitArr.flatMap((arr, i) =>
    customDmg(
      `skill_anchorNormal_${i}`,
      'electro',
      'normal',
      prod(final.atk, percent(talentSubscript(skill, arr))),
      { cond: cmpGE(anchorOn, 1, 'infer', '') }
    )
  ),
  customShield('skill_shield', undefined, shieldBase),
  customShield('skill_shieldElectro', 'electro', shieldBase),

  // Burst: 5 Electro hits; under Radiance hit 1 and hit 5 also deal
  // direct Stellar-Conduct.
  dmg('burst_hit1Dmg', info, 'atk', dm.burst.hit1ElectroDmg, 'burst'),
  customSpecial(
    'burst_hit1StellarconductDmg',
    'stellarconduct',
    'electro',
    'burst',
    prod(
      final.atk,
      percent(talentSubscript(burst, dm.burst.hit1StellarconductDmg))
    ),
    { cond: cmpGE(radianceOn, 1, 'infer', '') }
  ),
  dmg('burst_hit234Dmg', info, 'atk', dm.burst.hit234ElectroDmg, 'burst'),
  dmg('burst_hit5Dmg', info, 'atk', dm.burst.hit5ElectroDmg, 'burst'),
  customSpecial(
    'burst_hit5StellarconductDmg',
    'stellarconduct',
    'electro',
    'burst',
    prod(
      final.atk,
      percent(talentSubscript(burst, dm.burst.hit5StellarconductDmg))
    ),
    { cond: cmpGE(radianceOn, 1, 'infer', '') }
  ),

  customParam('passive3_stellarconduct_baseDmg_', p3_stellarconduct_baseDmg_),
  customParam('charged_stamina', dm.normal.chargedStamina),
  customParam('charged_maxDuration', dm.normal.chargedMaxDuration),
  customParam('skill_anchorDuration', dm.skill.anchorDuration),
  customParam('skill_protectCd', dm.skill.protectCd),
  customParam('skill_cd', dm.skill.cd),
  customParam('burst_buffDuration', dm.burst.buffDuration),
  customParam('burst_cd', dm.burst.cd),
  customParam('burst_enerCost', dm.burst.enerCost)
)
