import { describe, expect, it } from 'vitest'
import { DamageBonus } from '../../src/domain/effect'
import { createSourceEvidence } from '../../src/domain/evidence'
import {
  Cap,
  Constant,
  DamagePipeline,
  ScaleFromStat,
} from '../../src/domain/formula'
import { effectId, entityId, stateId } from '../../src/domain/identity'
import {
  CharacterKit,
  validateKitComposition,
  type EffectDefinition,
  type StateDefinition,
} from '../../src/domain/kit'
import { BattleContext } from '../../src/domain/runtime'
import { RuntimeState } from '../../src/domain/state'
import {
  extractNumericTokens,
  validateNumericParity,
} from '../../src/overlay'

function ev(entity: string, path: string, rawText: string) {
  return createSourceEvidence({
    sourceEntity: entity,
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })
}

describe('Phase 1 Upgrade: 6-character schema, partyTagCondition, and numeric parity', () => {
  it('1. Bennett Q: base-atk scaling, casterOnField=ANY, targetOnField=ON_FIELD, parity pass', () => {
    const descEn =
      'Characters within the Inspiration Field gain an ATK Bonus equal to 101% of Bennett Base ATK for 12s.'
    const descZh = '鼓舞领域内的角色攻击力提升，提升数值相当于班尼特基础攻击力的101%，持续12秒。'
    const qState = stateId('Bennett', 'inspiration_field')
    const atkEff: EffectDefinition = {
      id: effectId('Bennett', 'q_atk_buff'),
      kind: 'stat-modifier',
      targetStat: 'atk',
      statSource: 'base-atk',
      casterOnField: 'ANY',
      targetOnField: 'ON_FIELD',
      recipient: 'party',
      value: 101,
      durationSec: 12,
      sourceQuote: { en: descEn, zh: descZh },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Bennett', 'skills.burst.description', descEn)],
    }
    const stateDef: StateDefinition = {
      id: qState,
      localeNames: { en: 'Inspiration Field', chs: '鼓舞领域' },
      durationSec: 12,
      snapshotMode: 'DYNAMIC',
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [atkEff.id],
      evidence: [ev('Bennett', 'skills.burst.description', descEn)],
    }

    const kit = new CharacterKit({
      id: entityId('character', 'Bennett'),
      version: '7.3.50',
      localeNames: { en: 'Bennett', chs: '班尼特' },
      baseStats: { baseAtk: 191, atk: 191 },
      abilities: [],
      states: [stateDef],
      effects: [atkEff],
    })

    expect(validateKitComposition(kit)).toEqual([])
    expect(
      validateNumericParity('Bennett Q', { en: descEn, zh: descZh }, [atkEff], [stateDef]).passed
    ).toBe(true)

    const buffFormula = new ScaleFromStat('bennett_q', 'base-atk', 101, 'percent')
    expect(
      buffFormula.evaluate({
        stats: { 'base-atk': 799, 'total-atk': 2000 },
        flags: {},
      }).value
    ).toBeCloseTo(806.99, 2)
  })

  it('2. Shenhe E: total-atk scaling, flat-dmg, per-ally triggerQuota=5, DYNAMIC snapshot', () => {
    const descEn =
      'Grants Icy Quill for 10s with 5 trigger quotas per ally, increasing Cryo DMG by 82.18% of Shenhe ATK.'
    const descZh = '施加冰翎，持续10秒，每名角色至多触发5次，提高相当于申鹤攻击力82.18%的冰元素伤害。'
    const quillStateDef: StateDefinition = {
      id: stateId('Shenhe', 'icy_quill'),
      localeNames: { en: 'Icy Quill', chs: '冰翎' },
      durationSec: 10,
      triggerQuota: 5,
      quotaPerAlly: true,
      snapshotMode: 'DYNAMIC',
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [effectId('Shenhe', 'icy_quill_flat')],
      evidence: [ev('Shenhe', 'skills.skill.description', descEn)],
    }
    const quillEffect: EffectDefinition = {
      id: effectId('Shenhe', 'icy_quill_flat'),
      kind: 'flat-dmg',
      statSource: 'total-atk',
      casterOnField: 'ANY',
      targetOnField: 'ANY',
      recipient: 'party',
      value: 82.18,
      durationSec: 10,
      triggerQuota: 5,
      sourceQuote: { en: descEn, zh: descZh },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Shenhe', 'skills.skill.description', descEn)],
    }

    expect(
      validateNumericParity('Shenhe E', { en: descEn, zh: descZh }, [quillEffect], [quillStateDef]).passed
    ).toBe(true)

    const runtime = new RuntimeState(quillStateDef)
    expect(runtime.snapshotMode).toBe('DYNAMIC')
    expect(runtime.quotaPerAlly).toBe(true)
    expect(runtime.triggerQuota).toBe(5)
    runtime.activate(0, 'skill')

    for (let i = 0; i < 5; i++) {
      expect(runtime.consumeQuota('Ayaka')).toBe(true)
    }
    expect(runtime.consumeQuota('Ayaka')).toBe(false)
    expect(runtime.consumeQuota('Ganyu')).toBe(true)
  })

  it('3. Furina Q + A4: 2 clauses in Q, step=1000 HP and cap=28 in A4', () => {
    const descQ =
      'Each Fanfare stack increases DMG by 0.25% and Incoming Healing Bonus by 0.1% for 18s.'
    const descA4 =
      'For every 1,000 Max HP Furina has, Salon Members DMG increases by 0.7%, up to a maximum of 28%.'

    const qDmgEff: EffectDefinition = {
      id: effectId('Furina', 'q_dmg_bonus'),
      kind: 'dmg-bonus',
      recipient: 'party',
      value: 0.25,
      durationSec: 18,
      sourceQuote: { en: 'increases DMG by 0.25%', zh: '伤害提升0.25%' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Furina', 'skills.burst.description', descQ)],
    }
    const qHealEff: EffectDefinition = {
      id: effectId('Furina', 'q_inc_heal'),
      kind: 'healing',
      recipient: 'party',
      value: 0.1,
      durationSec: 18,
      sourceQuote: {
        en: 'Incoming Healing Bonus by 0.1%',
        zh: '受治疗加成提升0.1%',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Furina', 'skills.burst.description', descQ)],
    }
    const a4Eff: EffectDefinition = {
      id: effectId('Furina', 'a4_salon_dmg'),
      kind: 'dmg-bonus',
      casterOnField: 'ANY',
      targetOnField: 'ANY',
      recipient: 'self',
      value: 0.7,
      step: 1000,
      cap: 28,
      sourceQuote: { en: descA4, zh: '每1000点生命值上限提高0.7%伤害，至多28%' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Furina', 'passives.1.description', descA4)],
    }

    expect(validateNumericParity('Furina Q', { en: descQ }, [qDmgEff, qHealEff]).passed).toBe(true)
    expect(validateNumericParity('Furina A4', { en: descA4 }, [a4Eff]).passed).toBe(true)

    const furinaA4Formula = new Cap(
      'furina_a4_cap',
      new ScaleFromStat('furina_a4_step', 'hp', 0.7, 'percent', {
        step: 1000,
        outputUnit: 'percent',
      }),
      { max: new Constant('furina_cap_28', 28, 'percent') }
    )

    expect(
      furinaA4Formula.evaluate({ stats: { hp: 30000 }, flags: {} }).value
    ).toBeCloseTo(21, 6)
    expect(
      furinaA4Formula.evaluate({ stats: { hp: 45000 }, flags: {} }).value
    ).toBeCloseTo(28, 6)
  })

  it('4. Nahida A4: threshold=200 EM, 2 independent clauses, caps (80% / 24%)', () => {
    const descA4 =
      'Each point of Nahida Elemental Mastery beyond 200 will grant 0.1% Bonus DMG and 0.03% CRIT Rate to Tri-Karma Purification. Maximum 80% Bonus DMG and 24% CRIT Rate.'

    const dmgEff: EffectDefinition = {
      id: effectId('Nahida', 'a4_dmg'),
      kind: 'dmg-bonus',
      recipient: 'self',
      value: 0.1,
      threshold: 200,
      step: 1,
      cap: 80,
      sourceQuote: {
        en: '0.1% Bonus DMG up to 80%',
        zh: '超过200点元素精通，每1点提高0.1%伤害，至多80%',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Nahida', 'passives.1.description', descA4)],
    }
    const critEff: EffectDefinition = {
      id: effectId('Nahida', 'a4_crit'),
      kind: 'crit',
      recipient: 'self',
      value: 0.03,
      threshold: 200,
      step: 1,
      cap: 24,
      sourceQuote: {
        en: '0.03% CRIT Rate up to 24%',
        zh: '暴击率提高0.03%，至多24%',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Nahida', 'passives.1.description', descA4)],
    }

    expect(
      validateNumericParity('Nahida A4', { en: descA4 }, [dmgEff, critEff]).passed
    ).toBe(true)

    const nahidaDmg = new Cap(
      'nahida_a4_dmg',
      new ScaleFromStat('nahida_em_dmg', 'eleMas', 0.1, 'percent', {
        threshold: 200,
        step: 1,
        outputUnit: 'percent',
      }),
      { max: new Constant('cap_80', 80, 'percent') }
    )
    const nahidaCrit = new Cap(
      'nahida_a4_crit',
      new ScaleFromStat('nahida_em_crit', 'eleMas', 0.03, 'percent', {
        threshold: 200,
        step: 1,
        outputUnit: 'percent',
      }),
      { max: new Constant('cap_24', 24, 'percent') }
    )

    expect(nahidaDmg.evaluate({ stats: { eleMas: 1000 }, flags: {} }).value).toBeCloseTo(80, 6)
    expect(nahidaCrit.evaluate({ stats: { eleMas: 1000 }, flags: {} }).value).toBeCloseTo(24, 6)
    expect(nahidaDmg.evaluate({ stats: { eleMas: 150 }, flags: {} }).value).toBe(0)
  })

  it('5. Raiden C2: def-ignore 60%, self, ON_FIELD, plus post-dmg-record & lunar-reaction in DamagePipeline', () => {
    const descC2 =
      'While using Musou no Hitotachi and in the Musou Isshin state, Raiden Shogun attacks ignore 60% of opponents DEF.'
    const c2Eff: EffectDefinition = {
      id: effectId('RaidenShogun', 'c2_def_ignore'),
      kind: 'def-ignore',
      casterOnField: 'ON_FIELD',
      targetOnField: 'ON_FIELD',
      recipient: 'self',
      value: 60,
      sourceQuote: {
        en: descC2,
        zh: '梦想一刀与梦想一心状态下的攻击无视敌人60%防御力。',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('RaidenShogun', 'constellations.const2.description', descC2)],
    }
    expect(validateNumericParity('Raiden C2', { en: descC2 }, [c2Eff]).passed).toBe(true)

    const pipeline = new DamagePipeline('post_dmg_check', {
      base: new Constant('base', 1000, 'flat'),
      reactionMode: 'lunar-reaction',
      dmgBonuses: [new Constant('dmg_50', 50, 'percent')],
      postDmgRecords: [
        {
          node: new Constant('recorded_hit', 400, 'flat'),
          postDmgMeta: { canCrit: false, inheritsDmgBonus: false },
        },
      ],
    })
    const res = pipeline.evaluate({ stats: {}, flags: {} })
    expect(res.value).toBeCloseTo(1900, 6)
    expect(res.trace.detail).toBe('lunar-reaction')
    expect(res.trace.children.some((c) => c.kind === 'PostDmgRecordBucket')).toBe(true)
  })

  it('6. Party faction resonance (Moonsign THRESHOLD + Liyue PER_MEMBER) & targetFilter.factions', () => {
    const descMoonsign =
      'Moonsign: Ascendant Gleam (requires at least 2 Moonsign characters): Moonsign allies gain 36% Lunar Reaction DMG Bonus for 20s.'
    const descLiyue =
      'For every Liyue character in the party (up to 4), Liyue allies gain 7% ATK.'

    const moonsignState = stateId('NodKrai', 'moonsign_threshold')
    const liyueState = stateId('Liyue', 'lithic_per_member')

    const moonsignDef: EffectDefinition = {
      id: effectId('NodKrai', 'moonsign_buff'),
      kind: 'dmg-bonus',
      recipient: 'other-allies',
      targetFilter: { factions: ['Moonsign'] },
      partyTagCondition: {
        tag: 'Moonsign',
        mode: 'THRESHOLD',
        minCount: 2,
        maxCount: null,
      },
      value: 36,
      durationSec: 20,
      sourceQuote: {
        en: descMoonsign,
        zh: '月兆·满辉（至少2名月兆角色）：月兆角色月曜反应伤害提升36%，持续20秒。',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('NodKrai', 'passives.0.description', descMoonsign)],
    }

    const liyueDef: EffectDefinition = {
      id: effectId('Liyue', 'lithic_atk'),
      kind: 'stat-modifier',
      targetStat: 'atkPct',
      recipient: 'party-filtered',
      targetFilter: { factions: ['Liyue'] },
      partyTagCondition: {
        tag: 'Liyue',
        mode: 'PER_MEMBER',
        minCount: 1,
        maxCount: 4,
      },
      value: 7,
      sourceQuote: {
        en: descLiyue,
        zh: '队伍中每有1名璃月角色（至多4名），璃月角色攻击力提升7%。',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Liyue', 'weapon.passive', descLiyue)],
    }

    expect(
      validateNumericParity('Moonsign', { en: descMoonsign }, [moonsignDef]).passed
    ).toBe(true)
    expect(
      validateNumericParity('Liyue', { en: descLiyue }, [liyueDef]).passed
    ).toBe(true)

    const moonsignEffect = new DamageBonus({
      id: moonsignDef.id,
      stateId: moonsignState,
      stat: 'lunarDmgBonus',
      valuePerStack: 36,
      targetFilter: moonsignDef.targetFilter,
      partyTagCondition: moonsignDef.partyTagCondition,
      evidence: moonsignDef.evidence,
    })

    const liyueEffect = new DamageBonus({
      id: liyueDef.id,
      stateId: liyueState,
      stat: 'atkPct',
      valuePerStack: 7,
      targetFilter: liyueDef.targetFilter,
      partyTagCondition: liyueDef.partyTagCondition,
      evidence: liyueDef.evidence,
    })

    const ctx = new BattleContext({
      members: [
        {
          id: 'Flins',
          element: 'electro',
          factions: ['Moonsign'],
          baseStats: { atkPct: 0, lunarDmgBonus: 0 },
        },
        {
          id: 'Lauma',
          element: 'dendro',
          factions: ['Moonsign'],
          baseStats: { atkPct: 0, lunarDmgBonus: 0 },
        },
        {
          id: 'HuTao',
          element: 'pyro',
          factions: ['Liyue'],
          baseStats: { atkPct: 0, lunarDmgBonus: 0 },
        },
        {
          id: 'Yelan',
          element: 'hydro',
          factions: ['Liyue'],
          baseStats: { atkPct: 0, lunarDmgBonus: 0 },
        },
      ],
      states: [
        {
          id: moonsignState,
          localeNames: { en: 'Ascendant Gleam' },
          durationSec: 20,
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [moonsignDef.id],
          evidence: moonsignDef.evidence,
        },
        {
          id: liyueState,
          localeNames: { en: 'Lithic' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [liyueDef.id],
          evidence: liyueDef.evidence,
        },
      ],
      effects: [moonsignEffect, liyueEffect],
    })

    ctx.setToggle(moonsignState, true)
    ctx.setToggle(liyueState, true)

    // 2 Moonsign chars >= minCount(2) => Moonsign members get +36, Liyue members get 0
    expect(ctx.resolveStats('Flins').stats.lunarDmgBonus).toBe(36)
    expect(ctx.resolveStats('HuTao').stats.lunarDmgBonus).toBe(0)

    // 2 Liyue chars * 7% = 14% atkPct for Liyue members only
    expect(ctx.resolveStats('HuTao').stats.atkPct).toBe(14)
    expect(ctx.resolveStats('Flins').stats.atkPct).toBe(0)
  })

  it('7. Numeric Parity Validator excludes hit-sequence labels and flags NEEDS_REVIEW on missing numbers', () => {
    const tokens = extractNumericTokens(
      '1-Hit Deals 46.89% DMG. 2-Hit Deals 51.2% DMG. 一段伤害 46.89%，第2段 51.2%。'
    )
    expect(tokens).toEqual([46.89, 51.2, 46.89, 51.2])

    const incompleteEffect: EffectDefinition = {
      id: effectId('Nahida', 'incomplete'),
      kind: 'dmg-bonus',
      recipient: 'self',
      value: 0.1,
      sourceQuote: { en: '0.1% Bonus DMG', zh: '0.1%伤害提升' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('Nahida', 'passives.1', 'text')],
    }

    const parity = validateNumericParity(
      'Nahida A4 incomplete',
      {
        en: 'Beyond 200 EM, gain 0.1% DMG and 0.03% CRIT Rate, max 80% and 24%.',
      },
      [incompleteEffect]
    )
    expect(parity.passed).toBe(false)
    expect(parity.missingNumbers).toEqual([200, 0.03, 80, 24])
    expect(parity.auditedEffects[0].audit.ambiguityFlag).toBe('NEEDS_REVIEW')
    expect(parity.auditedEffects[0].audit.reason).toContain('200')
    expect(parity.warnings[0]).toContain('200')
  })

  it('8. Numeric Parity Validator counts numeric thresholds encoded by mode options', () => {
    const hpBandEffect: EffectDefinition = {
      id: effectId('HuTao', 'hpBand'),
      kind: 'crit',
      recipient: 'self',
      targetStat: 'critRate',
      value: 100,
      modeCondition: {
        group: 'hutao_c6_hp_band',
        value: 'over_25_to_50',
        options: ['over_25_to_50', 'at_or_below_25'],
      },
      sourceQuote: { en: 'At 50% HP, but not at 25% HP.', zh: '50%生命值但不低于25%。' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('HuTao', 'constellations.6', 'text')],
    }

    const parity = validateNumericParity(
      'HuTao C6 HP band',
      { en: hpBandEffect.sourceQuote.en, zh: hpBandEffect.sourceQuote.zh },
      [hpBandEffect]
    )
    expect(parity.passed).toBe(true)
    expect(parity.missingNumbers).toEqual([])
  })
})
