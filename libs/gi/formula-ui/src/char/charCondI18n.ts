import {
  allElementKeys,
  type CharacterKey,
  type ElementKey,
} from '@genshin-optimizer/gi/consts'

export type CondI18nRef = {
  ns: string
  key: string
  values?: Record<string, string | number>
}

type CondSrc =
  | { ch: string; values?: Record<string, string | number> }
  | { chg: string; values?: Record<string, string | number> }
  | { sheet: string; values?: Record<string, string | number> }

/** Formula cond name → locale, matching WR `name:` / `ct.ch()` / `st()`. */
const byChar: Partial<Record<CharacterKey, Record<string, CondSrc>>> = {
  // Ungated base kit (10000149); unset Blessing is Love, and the C2/C6
  // Blessing effects ride the post-Skill tick (no manual sub-ticks).
  Anastasya: {
    blessing: { ch: 'blessingCond' },
    love: { ch: 'blessingLove' },
    honor: { ch: 'blessingHonor' },
    afterSkill: { ch: 'afterSkillCond' },
    toTheNewWorld: { ch: 'toTheNewWorldCond' },
    accoladesShare: { ch: 'accoladesShareCond' },
  },
  // Pure beta (10000147); unset Attendant is no form, passive buffs
  // ride the form/Anchor ticks (no manual sub-ticks).
  Danica: {
    attendant: { ch: 'attendantCond' },
    royalGuard: { ch: 'attendantRoyalGuard' },
    cleaner: { ch: 'attendantCleaner' },
    stormAnchor: { ch: 'stormAnchorCond' },
    afterBurst: { ch: 'afterBurstCond' },
    radianceSc: { ch: 'radianceScCond' },
    purgeStacks: { ch: 'purgeStacksCond' },
  },
  Albedo: {
    a1LockSilver: { ch: 'a1LockCond' },
    burstUsed: { sheet: 'afterUse.burst' },
    c1LockAfterSkill: { sheet: 'afterUse.skill' },
    c2Stacks: { ch: 'c2Stacks' },
    c4LockAfterJump: { ch: 'c4JumpCond' },
    c6Crystallize: { sheet: 'protectedByShieldCrystalOrLunar' },
    c6LockAfterDestroy: { ch: 'c6Cond' },
    lockCreateSilver: { ch: 'createSilver' },
    lockCreateSolar: { ch: 'createSolar' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
    p1EnemyHp: { sheet: 'enemyLessPercentHP', values: { percent: 50 } },
    skillInField: { sheet: 'activeCharField' },
  },
  Amber: {
    A4: { sheet: 'hitOp.weakSpot' },
    C6: { ch: 'c6CondName' },
  },
  AratakiItto: {
    burst: { sheet: 'afterUse.burst' },
    constellation4: { ch: 'c4.name' },
    passive1: { ch: 'a1.name' },
  },
  Barbara: {
    skill: { ch: 'passive1.cond' },
    c2: { ch: 'constellation2.cond' },
  },
  Chongyun: {
    accordC6: { ch: 'betaUi.c6Cond' },
    asc4: { ch: 'asc4Cond' },
    c6: { ch: 'constellation6' },
    // Engine name differs from the rest of the roster (grandAccord, not
    // grandAccordActive); same generic Grand Accord label, whose per-character
    // effect is stated by the lockedPassive description above the tick.
    grandAccord: { ch: 'beta.grandAccordName' },
    skill: { sheet: 'activeCharField' },
  },
  Eula: {
    Grimheart: { chg: 'skill.description.6' },
    grimheartConsumed: { ch: 'c1C.name' },
    LightfallSword: { ch: 'burstC.name' },
    LightfallSwordC4: {
      sheet: 'enemyLessPercentHP',
      values: { percent: 50 },
    },
    stack1: { sheet: 'stack', values: { count: 1 } },
    stack2: { sheet: 'stack', values: { count: 2 } },
    TidalIllusion: { ch: 'c1C.name' },
  },
  Diluc: {
    Burst: { sheet: 'afterUse.burst' },
    DilucC1: { sheet: 'enemyGreaterPercentHP', values: { percent: 50 } },
    DilucC2: { sheet: 'hitOp.self' },
    DilucC6: { sheet: 'afterUse.skill' },
  },
  Diona: {
    Ascension1: { ch: 'a1shielded' },
    Constellation6: { sheet: 'activeCharField' },
    higher: { sheet: 'greaterPercentHP', values: { percent: 50 } },
    lockRevelation: { sheet: 'revelation.done' },
    lockStellarRadianceSc: { sheet: 'elementalReaction.stellar.radiance' },
    lower: { sheet: 'lessEqPercentHP', values: { percent: 50 } },
    on: { sheet: 'elementalReaction.polestar.inside' },
    ss: { sheet: 'elementalReaction.stellarswirl' },
  },
  Furina: {
    // WR sheet names, not humanized formula keys ("burst Fanfare", "c 6").
    skillHpConsumeStacks: { ch: 'numOffer' },
    burstFanfare: { ch: 'fanfarePoints' },
    c2Overstack: { ch: 'c2Points' },
    c6: { sheet: 'afterUse.skill' },
  },
  Bennett: {
    activeInArea: { sheet: 'activeCharField' },
    underHP: { sheet: 'lessPercentHP', values: { percent: 70 } },
  },
  Beidou: {
    Ascension4: { ch: 'tidecallerMaxDmg' },
    burst: { ch: 'duringBurst' },
    lockRevelation: { sheet: 'revelation.done' },
    lockStellarRadianceSc: { sheet: 'elementalReaction.polestar.inside' },
  },
  Fischl: {
    lockC6Oz: { ch: 'c6Cond' },
    lockEcLc: { ch: 'lockEcLcCond' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
    lockOverload: { sheet: 'elementalReaction.team.overload' },
  },
  Jean: {
    c1: { ch: 'c1CondName' },
    c2: { sheet: 'getElementalOrbParticle' },
    c4: { sheet: 'opponentsField' },
    c6: { sheet: 'activeCharField' },
  },
  // Beta 7.3.50 (Chặng 7-2): a WR string is mapped as-is only where it matches
  // the control's meaning; a flat Pando-only `betaUi.*` key is used where the
  // WR string is wrong or missing scope/cap/numbers (never edited in place,
  // the WR sheet still renders it), and a new key where none existed. The same
  // rule covers every 7-2 entry below (Xiao/HuTao/Chongyun/Yanfei/Yelan/
  // Zhongli/Keqing/Shenhe/Xianyun).
  Ganyu: {
    // Pre-existing conds, previously humanized. Beta drops the official
    // "active character only" A4 scope and changes the C4 tiers
    // (5/20/35/50/50), so both get Pando keys stating Beta and Official.
    A1: { ch: 'a1.condName' },
    A4: { ch: 'betaUi.a4FieldCond' },
    C1: { ch: 'c1.condName' },
    C4: { ch: 'betaUi.c4StacksCond' },
    iceLotusNearby: { ch: 'betaUi.iceLotusCond' },
    codexConsumed: { ch: 'betaUi.codexCond' },
    // WR betaUi.shardNoteText says "not modeled", wrong for the Pando engine.
    burstRampStacks: { ch: 'betaUi.burstRampCond' },
    // WR betaUi.c1Cond misses the +60% and is not split from the A4 tick.
    c1EnemyInBurstField: { ch: 'betaUi.c1EnemyFieldCond' },
    c2Discernment: { ch: 'betaUi.c2Cond' },
    c6FirstArrow: { ch: 'betaUi.c6Cond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  HuTao: {
    ButterflysEmbrace: { ch: 'constellation6.condName' },
    FlutterBy: { ch: 'paramita.end' },
    GardenOfEternalRest: { ch: 'constellation4.condName' },
    GuideToAfterlifeVoyage: { ch: 'paramita.enter' },
    // SanguineRouge is a list (1 = low, 2 = mid): the title stays neutral
    // and each tier carries its own beta/official numbers, since the label
    // is not dynamic. `CharCondListValue` looks list values up by value
    // name alone, so low/mid live here beside the conditional (the Diona
    // lower/higher precedent); Hu Tao has no other low/mid list. These are
    // Pando-only keys: the WR sheet still renders `betaUi.p2LowCond` as its
    // conditional title and `betaUi.p2Cond` for its mid state.
    SanguineRouge: { ch: 'sanguineRouge.name' },
    low: { ch: 'sanguineRouge.low' },
    mid: { ch: 'sanguineRouge.mid' },
    // WR betaUi.c1Cond misses cap 4 / 30% / +380%; c2Cond misses the
    // 3%/3.33% Max HP; burstHealNoteText says CHS has no numbers / not
    // modeled, but the engine models +100% of the base amount (CHS table).
    umbraStacks: { ch: 'betaUi.umbraPandoCond' },
    bloodBlossomHit: { ch: 'betaUi.bloodBlossomPandoCond' },
    burstSingleTarget: { ch: 'betaUi.burstSingleTargetCond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  KaedeharaKazuha: {
    burstAbsorption: { sheet: 'eleAbsor' },
    c2: { ch: 'c2' },
    c2p: { sheet: 'activeCharField' },
    c6: { ch: 'c6.after' },
    skillAbsorption: { sheet: 'eleAbsor' },
    swirlcryo: { sheet: 'swirlReaction.cryo' },
    swirlelectro: { sheet: 'swirlReaction.electro' },
    swirlhydro: { sheet: 'swirlReaction.hydro' },
    swirlpyro: { sheet: 'swirlReaction.pyro' },
  },
  Kaeya: {
    CryoC1: { sheet: 'enemyAffected.cryo' },
  },
  KamisatoAyaka: {
    afterApplySprint: { ch: 'afterSprintCryo' },
    afterBurst: { ch: 'dmgBySnowflake' },
    afterSkillA1: { sheet: 'afterUse.skill' },
    afterSprint: { sheet: 'afterSprint' },
    C6: { ch: 'c6Active' },
  },
  Keqing: {
    afterBurst: { sheet: 'afterUse.burst' },
    afterReact: { sheet: 'elementalReaction.electro' },
    afterRecast: { ch: 'recast' },
    // Tick sits in constellation1, so the WR string needs no constellation.
    c1ThunderbrandBuff: { ch: 'betaUi.c1Cond' },
    // WR betaUi.c4Cond omits C4 (tick now in lockedPassive), the 10s, and
    // that the official half is Keqing-only.
    c4MarkedHit: { ch: 'betaUi.c4MarkedHitCond' },
    c6Stack: { sheet: 'hitOp.normalChargedSkillBurst' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
    thunderbranded: { ch: 'betaUi.thunderbrandedCond' },
  },
  Klee: {
    BlazingDelight: { ch: 'c6CondName' },
    ExplosiveFrags: { ch: 'c2CondName' },
    lockBadge: { ch: 'lockedCond' },
    lockC1: { ch: 'c1Cond' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
  },
  KujouSara: {
    TenguJuuraiAmbush: { ch: 'skill.ambush' },
    c6: { ch: 'c6.electroCritDmg' },
  },
  KukiShinobu: {
    c6Trigger: { sheet: 'lessPercentHP', values: { percent: 25 } },
    underHP: { sheet: 'lessEqPercentHP', values: { percent: 50 } },
  },
  Lisa: {
    LisaA4: { ch: 'a4C' },
    LisaC2: { ch: 'c2C' },
  },
  Mona: {
    Omen: { ch: 'omen' },
    ProphecyOfSubmersion: { ch: 'hitOp.affectedByOmen' },
    RhetoricsOfCalamitas: { ch: 'uponSprint' },
    lockC2Charged: { sheet: 'hitOp.charged' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
    lockStacks: { ch: 'lockStacksCond' },
  },
  Nahida: {
    partyInBurst: { ch: 'partyInBurst' },
    a1ActiveInBurst: { chg: 'passive1.name' },
    c2Bloom: { ch: 'c2.bloomCondName' },
    c2QSA: { ch: 'c2.qasCondName' },
    c4Count: { ch: 'c4CondName' },
  },
  Nilou: {
    a1AfterSkill: { ch: 'passive1.underChaliceEffect' },
    a1AfterHit: { ch: 'passive1.condName' },
    c2Hydro: { sheet: 'hitOp.hydro' },
    c2Dendro: { sheet: 'hitOp.dendro' },
    c4AfterPirHit: { ch: 'c4.condName' },
  },
  Ningguang: {
    Ascension4: { ch: 'a4toggle' },
    Constellation4: { ch: 'c4toggle' },
  },
  // WR condTem names (sheets Odette burst/passive1/constellation2,
  // Sandrone passive1/constellation1/constellation2). Unmapped, the
  // controls humanized their engine keys: a bare "burst" button,
  // "a1 Team Splendor", "c2 Stacks", … in every language.
  Odette: {
    burst: { sheet: 'afterUse.burst' },
    a1TeamSplendor: { ch: 'a1Cond' },
    c2NearOpponent: { ch: 'c2Cond' },
  },
  Sandrone: {
    a1Decoding: { ch: 'a1DecodingCond' },
    a1Tactics: { ch: 'a1TacticsCond' },
    c1Decoding: { ch: 'c1Cond' },
    c2Stacks: { ch: 'c2Cond' },
  },
  Noelle: {
    SweepingTime: { chg: 'burst.name' },
  },
  // Beta 7.3.50 pure-beta characters (Chặng 7-3), same rule as 7-2 above:
  // a WR string only where it matches the Pando control, otherwise a
  // Pando-only key (never edited in place, the WR sheet still renders it).
  Pingmo: {
    // WR cleansingCond is a stacks-held slider, the wrong control type:
    // Pando's is one bool for the hit being calculated, 1 stack consumed.
    cleansing: { ch: 'betaUi.cleansingPandoCond' },
    // No WR string; only Pingmo's own branch, teammates follow the active
    // character automatically.
    offField: { ch: 'betaUi.offFieldPandoCond' },
    // WR p2Cond says Panorama turns on automatically after Burst and the
    // team buff is auto-applied; Pando has no timeline, so the state itself
    // is the manual tick (the C6 post-Burst tick does not switch it).
    panorama: { ch: 'betaUi.panoramaPandoCond' },
    // WR c1Cond misses 0-3 / 6s / at most 1 stack per vista type.
    c1VistaStacks: { ch: 'betaUi.c1VistaPandoCond' },
    // WR string matches the control as-is (enemy DEF -30%, 6s).
    c4Vista: { ch: 'betaUi.c4Cond' },
    // WR c6CritCond omits the teammates who received Cleansing via Accord;
    // c6BurstCond omits the Hydro infusion, the missing Cleansing ATK cap
    // and that Panorama stays its own tick.
    c6CleansingCrit: { ch: 'betaUi.c6CritPandoCond' },
    c6AfterBurst: { ch: 'betaUi.c6BurstPandoCond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  Qingping: {
    // WR tri*Cond miss the 0-6 slider range and C6's 6% per stack.
    a1CritStacks: { ch: 'betaUi.a1CritPandoCond' },
    a1DmgStacks: { ch: 'betaUi.a1DmgPandoCond' },
    a1ErStacks: { ch: 'betaUi.a1ErPandoCond' },
    // WR p2Cond says flat DMG +444% ATK; the multiplier is raised TO 444%,
    // replacing the Capture line, never +444% on top.
    a4Capture: { ch: 'betaUi.a4CapturePandoCond' },
    // WR blackstoneCond calls it a flat DMG increase (its note even applies
    // it to every Skill hit); the % ATK sits inside this Capture's
    // multiplier only, one stone per enemy per Game Board.
    blackStone: { ch: 'betaUi.blackStonePandoCond' },
    // WR c2Cond misses 0-3, the all-DMG scope and the Game Board end.
    c2Stacks: { ch: 'betaUi.c2PandoCond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  Qiqi: {
    lockRevelation: { sheet: 'revelation.done' },
    lockStellarRadianceSc: { sheet: 'elementalReaction.polestar.inside' },
  },
  RaidenShogun: {
    InBurst: { ch: 'burst.active' },
    burstResolve: { ch: 'burst.resolves' },
    c4: { ch: 'c4.expires' },
    skillEye: { ch: 'skill.eye' },
    skillEyeTeam: { ch: 'skill.partyCost' },
  },
  Vodyanitsa: {
    a1Vortex: { ch: 'a1Cond' },
    a4Chorus: { ch: 'a4ChorusCond' },
    a4LeadVocal: { ch: 'a4LeadVocalCond' },
    above1: { ch: 'c4AboveCond', values: { count: 1 } },
    above2: { ch: 'c4AboveCond', values: { count: 2 } },
    above3: { ch: 'c4AboveCond', values: { count: 3 } },
    below: { sheet: 'lessPercentHP', values: { percent: 40 } },
    c1Heal: { ch: 'c1Cond' },
    c2State: { ch: 'c2Cond' },
    c4State: { ch: 'c1Cond' },
    skillHit: { sheet: 'hitOp.skill' },
    skillSong: { ch: 'skillSongCond' },
    voice: { ch: 'c2VoiceCond' },
    vortex: { ch: 'c2VortexCond' },
  },
  Venti: {
    burstAbsorption: { sheet: 'eleAbsor' },
    c2: { chg: 'constellation2.name' },
    c4: { sheet: 'getElementalOrbParticle' },
    c6: { ch: 'c6' },
    lockBurstSwirl: { ch: 'lockCond' },
    lockC4SkillBurst: { sheet: 'afterUse.skillOrBurst' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
  },
  Wriothesley: {
    a4EdictStacks: { ch: 'a4Cond' },
    c1Luster: { ch: 'c1LusterCond' },
    c15Hit: { ch: 'c15HitCond' },
    lockRevelation: { sheet: 'revelation.done' },
    lockStellarRadianceSc: { sheet: 'elementalReaction.polestar.inside' },
  },
  Razor: {
    A4: { sheet: 'lessPercentEnergy', values: { percent: 50 } },
    C1: { sheet: 'getElementalOrbParticle' },
    C2: { sheet: 'enemyLessPercentHP', values: { percent: 30 } },
    C4: { ch: 'opHitWithClawAndThunder' },
    TheWolfWithin: { chg: 'burst.description.3' },
    lockC6Sigil: { ch: 'c6LockCond' },
    lockHomework: { sheet: 'hexerei.homeworkDone' },
  },
  Rosaria: {
    DilucC6: { sheet: 'hitOp.skill' },
    RosariaA1: { ch: 'a1' },
    RosariaA4: { sheet: 'afterUse.burst' },
    RosariaC1: { sheet: 'hitOp.crit' },
  },
  Shenhe: {
    asc1: { sheet: 'activeCharField' },
    asc4: { sheet: 'afterUse.skillPress' },
    asc4Hold: { sheet: 'afterUse.skillHold' },
    burst: { sheet: 'opponentsField' },
    c4: { ch: 'c4' },
    // WR betaUi.c6Cond says it follows the Icy Quill tick with no tick of its
    // own; Pando has a manual tick for the hit being calculated.
    c6_quill_triggered: { ch: 'betaUi.c6QuillTriggeredCond' },
    c6_quill_window: { ch: 'betaUi.c6QuillWindowCond' },
    grand_accord_active: { ch: 'beta.grandAccordName' },
    quill: { ch: 'quill' },
    // No C2 Accord control: raw CHS rewrites passive2 (15% -> 60% at C2
    // with Accord, same trigger/moves/10-15s), so the 60% switches with
    // the asc4 / asc4Hold ticks above. The sheet notes say so in words.
  },
  Tighnari: {
    after: { sheet: 'afterUse.burst' },
    c2EnemyField: { sheet: 'opponentsField' },
    p1AfterWreath: { ch: 'p1Cond' },
    react: { ch: 'c4ReactCond' },
  },
  Thoma: {
    c6AfterBarrier: { ch: 'refreshBarrier' },
    p1BarrierStacks: { ch: 'refreshBarrier' },
  },
  Xiao: {
    // Pre-existing conds, previously humanized. The inBurst/c4BelowHP lists
    // name their single value after the conditional, so one line covers the
    // title and the badge. sheet.charOffField is missing in chs, hence the
    // Pando key present in all three locales.
    inBurst: { ch: 'burst.inBurst' },
    a1BurstStack: { ch: 'burst.stack' },
    a4SkillStack: { ch: 'skillStack' },
    offField: { ch: 'betaUi.offFieldPandoCond' },
    c4BelowHP: { sheet: 'lessPercentHP', values: { percent: 50 } },
    // WR only has the 450%/180% field names, no "stacks held 0-3" slider
    // label; its c2Cond misses 25%/stack, cap 3 and 15s. No Grand Accord
    // conditional: Xiao's only restores 50 Energy (utility).
    accordFeatheredFight: { ch: 'betaUi.featheredFightCond' },
    c2DamageTaken: { ch: 'betaUi.c2DamageTakenPandoCond' },
  },
  Xianyun: {
    // WR betaUi.grandResCond merges the element picker with the effect and
    // adds a "only while Starwicker has stacks" gate the Pando engine does
    // not have; the Grand Accord tick is separate now. The 7 element values
    // localize through sheet_gen element.* in CharCondListValue, so they
    // need no mapping here.
    activeElement: { ch: 'betaUi.activeElementCond' },
    // WR betaUi.accordText merges "Burst +4s" with C2; c6Cond says it follows
    // the Storm Pinion stacks with no tick of its own, Pando's is manual.
    // The C2 Accord +50% ATK has no tick of its own either: 持续期间 is the
    // C2 15s window, so the pre-existing c2AfterSkill label carries both.
    c2AfterSkill: { ch: 'betaUi.c2AfterSkillCond' },
    c6DefShred: { ch: 'betaUi.c6DefShredCond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  Xiangling: {
    afterPyronado: { ch: 'duringPyronado' },
  },
  Xingqiu: {
    skill: { ch: 'skillCond' },
    burst: { ch: 'burstCond' },
    c2: { ch: 'c2Cond' },
  },
  Yanfei: {
    // WR verdictCond/c6Cond both say they follow the seal count above with no
    // tick of their own; Pando's are separate controls.
    accordSealsConsumed: { ch: 'betaUi.c6SealsConsumedCond' },
    afterBurst: { sheet: 'afterUse.burst' },
    c2EnemyHp: { sheet: 'enemyLessPercentHP', values: { percent: 50 } },
    grandAccordActive: { ch: 'beta.grandAccordName' },
    p1Seals: { ch: 'passive1.sealsConsumed' },
    sealedVerdict: { ch: 'betaUi.sealedVerdictCond' },
  },
  Xinyan: {
    c1Crit: { sheet: 'hitOp.crit' },
    c4Burst: { ch: 'c4.swingHit' },
    c6Charged: { ch: 'c6.duringCharge' },
    p2Shield: { ch: 'p2.activeShield' },
  },
  Yaoyao: {
    adeptalLegacy: { ch: 'inLegacy' },
    c1Explode: { ch: 'inExplosionAoE' },
    c4AfterSkillBurst: { sheet: 'afterUse.skillOrBurst' },
  },
  Yelan: {
    a4Stacks: { sheet: 'afterUse.burst' },
    breakthroughConsumed: { ch: 'betaUi.breakthroughConsumedCond' },
    c1AfterSkillHit: { ch: 'betaUi.c1Cond' },
    // WR betaUi.c2Cond misses stacks 0-10 / cap +40% and the after-Burst
    // condition.
    c2AccordStacks: { ch: 'betaUi.c2AccordHitsCond' },
    c4Stacks: { ch: 'c4.condName' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
  },
  Zhongli: {
    // WR c1TwoStelesCond also folds in Lithic Unity, a separate tick here,
    // and omits the 130% of original DMG; dongTamCond is only the Grand
    // Accord frame; empyreanResCond only the RES shred, while Pando also
    // gates the damage hit; c2Cond says it follows another tick. WR has only
    // the c6Field damage line for splendorous_heavens, no control string.
    c1_two_steles: { ch: 'betaUi.c1StelePairCond' },
    c4AfterBurst: { ch: 'betaUi.c4Cond' },
    empyrean_resonance_icd: { ch: 'betaUi.empyreanResonanceCond' },
    grandAccordActive: { ch: 'beta.grandAccordName' },
    jade_shielded: { ch: 'betaUi.jadeShieldedCond' },
    lithicUnity: { ch: 'betaUi.lithicUnityCond' },
    p1: { ch: 'p1cond' },
    skill: { ch: 'skill.nearShield' },
    splendorous_heavens: { ch: 'betaUi.splendorousHeavensCond' },
  },
}

const byName: Record<string, CondSrc> = {
  stack: { sheet: 'stacks' },
  stacks: { sheet: 'stacks' },
  // Stellar Radiance state picker, same engine names on every Stellar
  // kit (Odette/Sandrone/TravelerCryo/Vesna `a0StellarRadiance`,
  // Alyosha/Mitya/Valeriy `a0StellarRadianceSc`); WR names the control
  // `elementalReaction.stellar.radiance` and its states sc/ss. Per-char
  // entries above still win where a kit words a state differently
  // (Diona `ss`). Unmapped, the picker humanized to
  // "a0 Stellar Radiance" with raw "sc" / "ss" badges.
  a0StellarRadiance: { sheet: 'elementalReaction.stellar.radiance' },
  a0StellarRadianceSc: { sheet: 'elementalReaction.stellar.radiance' },
  sc: { sheet: 'elementalReaction.stellar.radianceSc' },
  ss: { sheet: 'elementalReaction.stellar.radianceSs' },
}

function charOverlayNs(characterKey: CharacterKey) {
  return `char_${characterKey}`
}

function charGenNs(characterKey: CharacterKey) {
  return characterKey === 'Somnia'
    ? charOverlayNs(characterKey)
    : `${charOverlayNs(characterKey)}_gen`
}

function toRef(characterKey: CharacterKey, src: CondSrc): CondI18nRef {
  if ('ch' in src)
    return {
      ns: charOverlayNs(characterKey),
      key: src.ch,
      values: src.values,
    }
  if ('chg' in src)
    return {
      ns: charGenNs(characterKey),
      key: src.chg,
      values: src.values,
    }
  return src.values
    ? { ns: 'sheet', key: src.sheet, values: src.values }
    : { ns: 'sheet', key: src.sheet }
}

function isElementKey(val: string): val is ElementKey {
  return (allElementKeys as readonly string[]).includes(val)
}

function patternRefs(name: string): CondI18nRef[] {
  const react = /^react_(.+)$/.exec(name)
  if (react && isElementKey(react[1]))
    return [{ ns: 'sheet', key: `elementalReaction.${react[1]}` }]
  return []
}

/** Unique i18n lookups: per-char `ch()` / `chg()` then shared `st()`. */
export function charCondI18nCandidates(
  characterKey: CharacterKey,
  name: string
): CondI18nRef[] {
  const charNs = charOverlayNs(characterKey)
  const refs: CondI18nRef[] = []
  const seen = new Set<string>()
  const add = (ref: CondI18nRef | undefined) => {
    if (!ref) return
    const id = `${ref.ns}:${ref.key}`
    if (seen.has(id)) return
    seen.add(id)
    refs.push(ref)
  }

  const mapped = byChar[characterKey]?.[name]
  if (mapped) add(toRef(characterKey, mapped))
  for (const ref of patternRefs(name)) add(ref)
  add({ ns: charNs, key: name })
  add({
    ns: charNs,
    key: `cond${name.charAt(0).toUpperCase()}${name.slice(1)}`,
  })
  const generic = byName[name]
  if (generic) add(toRef(characterKey, generic))
  add({ ns: 'sheet', key: name })
  return refs
}

export function humanizeCharCondName(name: string): string {
  // Constellation / ascension / passive shorthands stay compact and
  // uppercase: `c6` is the C6 tick, not "c 6" (M1.5a); same for a
  // leading `c6Pneuma`-style prefix.
  const shorthand = /^([cap])(\d)(?=$|[A-Z_])/.exec(name)
  const head = shorthand ? `${shorthand[1].toUpperCase()}${shorthand[2]}` : ''
  const rest = (shorthand ? name.slice(2) : name)
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/(\d+)([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d+)/g, '$1 $2')
    .trim()
  return head && rest ? `${head} ${rest}` : head || rest
}
