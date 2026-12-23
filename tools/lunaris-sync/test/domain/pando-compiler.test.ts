import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileKitToPando } from '../../src/compiler/pando-compiler'
import { validateParsedKitData } from '../../src/validate-kits'

describe('pando-compiler.ts unit & safety gate tests', () => {
  it('blocks NEEDS_REVIEW effects from compiling into executable Pando entries', () => {
    const res = compileKitToPando({
      characterKey: 'UnsafeChar',
      effects: [
        {
          id: 'Unsafe:effect:ambiguous' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          value: 50,
          sourceQuote: {
            en: 'Ambiguous DMG wording.',
            zh: '模糊的伤害描述。',
          },
          audit: {
            ambiguityFlag: 'NEEDS_REVIEW',
            reason: 'Numeric parity mismatch',
          },
          evidence: [],
        },
      ],
    })

    expect(res.compiledEffectsCount).toBe(0)
    expect(res.skippedNeedsReviewCount).toBe(1)
    expect(res.warnings[0]).toContain('NEEDS_REVIEW')
    expect(res.code).toContain('// TODO [NEEDS_REVIEW]: Numeric parity mismatch')
    expect(res.code).not.toContain('ownBuff.premod.dmg_.add')
  })

  it('compiles step/threshold/cap, partyTagCondition, field presence, and post-dmg-record', () => {
    const res = compileKitToPando({
      characterKey: 'ComplexChar',
      effects: [
        {
          id: 'Complex:effect:furina_a4' as never,
          kind: 'dmg-bonus',
          statSource: 'hp',
          casterOnField: 'OFF_FIELD',
          targetOnField: 'ON_FIELD',
          recipient: 'party',
          value: 0.7,
          step: 1000,
          cap: 28,
          partyTagCondition: {
            tag: 'moonsign',
            mode: 'THRESHOLD',
            minCount: 2,
            maxCount: null,
          },
          sourceQuote: { en: 'Every 1,000 HP...', zh: '每1000点生命值...' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'Complex:effect:raiden_c2' as never,
          kind: 'def-ignore',
          casterOnField: 'ON_FIELD',
          recipient: 'self',
          value: 60,
          sourceQuote: { en: 'Ignores 60% DEF', zh: '无视60%防御力' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'Complex:effect:post_dmg' as never,
          kind: 'post-dmg-record',
          recipient: 'self',
          value: 40,
          postDmgMeta: { canCrit: false, inheritsDmgBonus: false },
          sourceQuote: { en: 'Records 40% DMG', zh: '记录40%伤害' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.compiledEffectsCount).toBe(3)
    expect(res.code).toContain('teamBuff.premod.dmg_.add')
    expect(res.code).toContain('cmpGE(team.common.moonsign, 2')
    expect(res.code).toContain('isActive.ifOff(1)')
    expect(res.code).toContain('destIsActive')
    expect(res.code).toContain('enemyDebuff.common.defIgn.add(isActive.ifOn(percent(0.6)))')
    expect(res.code).toContain('post-dmg-record (canCrit=false, inheritsDmgBonus=false)')
  })

  it('compiles dynamicCap, modeCondition grouping, and percentage statSource normalization', () => {
    const res = compileKitToPando({
      characterKey: 'ModeAndCap',
      effects: [
        {
          id: 'HuTao:effect:e_atk' as never,
          kind: 'stat-modifier',
          targetStat: 'atk',
          statSource: 'hp',
          recipient: 'self',
          value: 6.26,
          dynamicCap: { stat: 'base-atk', multiplier: 4 },
          sourceQuote: { en: '6.26% HP up to 400% Base ATK', zh: '6.26%生命值，至多400%基础攻击力' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'Childe:effect:melee' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          modeCondition: {
            group: 'stance',
            value: 'melee',
            options: ['ranged', 'melee'],
          },
          value: 20,
          sourceQuote: { en: 'Melee stance +20% DMG', zh: '近战状态伤害提升20%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'Childe:effect:ranged' as never,
          kind: 'crit',
          recipient: 'self',
          modeCondition: {
            group: 'stance',
            value: 'ranged',
            options: ['ranged', 'melee'],
          },
          value: 10,
          sourceQuote: { en: 'Ranged stance +10% CRIT', zh: '远程状态暴击率提升10%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    // Single shared selector declaration for the 'stance' group
    const selectorMatches = res.code.match(/allListConditionals\('ModeAndCap'/g) ?? []
    expect(selectorMatches).toHaveLength(1)
    expect(res.code).toContain("cmpEq(stance.map({ 'melee': 1 }), 1,")
    expect(res.code).toContain("cmpEq(stance.map({ 'ranged': 1 }), 1,")
    // dynamicCap
    expect(res.code).toContain(
      'min(prod(own.final.hp.withTag({ ele: null }), percent(0.0626)), prod(own.base.atk.withTag({ ele: null }), 4))'
    )
  })

  it('selects per-stack values and checks recipient factions on target', () => {
    const res = compileKitToPando({
      characterKey: 'StackedChar',
      states: [{
        id: 'StackedChar:state:pinion' as never,
        localeNames: { en: 'Pinion' },
        stackPolicy: 'stack-independent',
        maxStacks: 4,
        effectIds: ['StackedChar:effect:pinion_crit_dmg' as never],
        evidence: [],
      }],
      effects: [{
        id: 'StackedChar:effect:pinion_crit_dmg' as never,
        kind: 'crit',
        targetStat: 'critDmg',
        recipient: 'party-filtered',
        targetFilter: { factions: ['enlightened'] },
        stackValues: [28, 32, 36, 40],
        sourceQuote: { en: 'CRIT DMG by stack', zh: '每层暴击伤害' },
        audit: { ambiguityFlag: 'NONE', reason: null },
        evidence: [],
      }],
    })

    expect(res.code).toContain('subscript(sum(pinion, -1), [0.28, 0.32, 0.36, 0.4])')
    expect(res.code).toContain('cmpGE(target.common.enlightened, 1, 1)')
    expect(res.code).toContain('  target,')
  })

  it('limits a replaced base effect to constellations below its upgrade', () => {
    const res = compileKitToPando({
      characterKey: 'UpgradeChar',
      effects: [{
        id: 'UpgradeChar:effect:base_hit' as never,
        kind: 'flat-dmg',
        statSource: 'total-atk',
        recipient: 'self',
        value: 450,
        maximumConstellation: 5,
        sourceQuote: { en: 'Base hit', zh: '基础攻击' },
        audit: { ambiguityFlag: 'NONE', reason: null },
        evidence: [],
      }],
    })

    expect(res.code).toContain('cmpGE(own.char.constellation, 6, 0,')
  })

  it('enhancement replaces the base value in one node, never adds', () => {
    const res = compileKitToPando({
      characterKey: 'EnhanceChar',
      states: [
        {
          id: 'EnhanceChar:state:accord_active' as never,
          localeNames: { en: 'Accord' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [],
          evidence: [],
        },
        {
          id: 'EnhanceChar:state:press_scope' as never,
          localeNames: { en: 'Press' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: ['EnhanceChar:effect:p2_press' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'EnhanceChar:effect:p2_press' as never,
          kind: 'dmg-bonus',
          recipient: 'party',
          targetFilter: {
            moves: ['normal', 'charged', 'plunging', 'skill', 'burst'],
          },
          value: 15,
          enhancement: {
            value: 60,
            minimumConstellation: 2,
            stateIds: ['EnhanceChar:state:accord_active'],
          },
          sourceQuote: {
            en: '15% for 10s; Accord C2 enhances to 60%',
            zh: '提高15%，持续10秒；小合仪强化至60%',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    // One node per move: 60 under C2 + Accord, else 15 — no separate
    // +60 entry that would stack to 75, and Accord does not gate base.
    expect(res.code).toContain(
      'cmpGE(prod(cmpGE(own.char.constellation, 2, 1, 0), accord_active.ifOn(1)), 1, percent(0.6), percent(0.15))'
    )
    expect(res.code.match(/premod\.dmg_\./g)).toHaveLength(5)
    expect(res.code).not.toContain('addOnce')
    expect(res.code).not.toContain('percent(0.75)')
  })

  it('Shenhe parsed kit compiles to the checked-in generated file (60/15)', () => {
    const root = join(__dirname, '..', '..')
    const data = JSON.parse(
      readFileSync(join(root, 'data/parsed-kits/Shenhe.json'), 'utf8')
    )
    const report = validateParsedKitData('Shenhe.json', data)
    expect(report.schemaErrors).toEqual([])
    expect(report.parityMissingNumbers).toEqual([])
    expect(report.passed).toBe(true)
    const generated = readFileSync(
      join(root, 'data/generated-formulas/Shenhe.ts'),
      'utf8'
    )
    expect(compileKitToPando(data).code).toBe(generated)
    // Production Shenhe.ts is one 60/15 node per variant; the stale
    // separate C2 addOnce entries (15 + 60 = 75) are gone, and both
    // variants cover all five moves.
    expect(generated).not.toContain('shenhe_c2_accord')
    expect(generated).not.toContain('percent(0.75)')
    expect(
      generated.match(/percent\(0\.6\), percent\(0\.15\)/g)
    ).toHaveLength(10)
  })

  it('routes move-filtered flat damage to matching base-damage formula nodes', () => {
    const res = compileKitToPando({
      characterKey: 'HuTao',
      effects: [{
        id: 'HuTao:effect:c2_blood_blossom_normal' as never,
        kind: 'flat-dmg',
        statSource: 'hp',
        recipient: 'self',
        value: 3,
        targetFilter: { moves: ['normal', 'charged'] },
        sourceQuote: { en: 'Base DMG on Normal and Charged hits', zh: '普通攻击与重击基础伤害' },
        audit: { ambiguityFlag: 'NONE', reason: null },
        evidence: [],
      }],
    })

    expect(res.code).toContain('ownBuff.formula.base.normal.add(')
    expect(res.code).toContain('ownBuff.formula.base.charged.add(')
    expect(res.code).not.toContain('ownBuff.formula.base.add(')
  })

  it('emits negative values for res-shred across static, negative, stackValues, and statSource expressions', () => {
    const res = compileKitToPando({
      characterKey: 'ShredChar',
      states: [
        {
          id: 'ShredChar:state:shred_stacks' as never,
          localeNames: { en: 'Shred Stacks' },
          stackPolicy: 'cap',
          maxStacks: 3,
          effectIds: [
            'ShredChar:effect:stack_pos' as never,
            'ShredChar:effect:stack_neg' as never,
          ],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'ShredChar:effect:static_pos' as never,
          kind: 'res-shred',
          recipient: 'party',
          targetFilter: { elements: ['pyro'] },
          value: 40,
          sourceQuote: { en: '40% Pyro RES shred', zh: '火元素抗性降低40%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'ShredChar:effect:static_neg' as never,
          kind: 'res-shred',
          recipient: 'party',
          targetFilter: { elements: ['hydro'] },
          value: -40,
          sourceQuote: { en: '-40% Hydro RES', zh: '水元素抗性降低40%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'ShredChar:effect:stack_pos' as never,
          kind: 'res-shred',
          recipient: 'party',
          targetFilter: { elements: ['cryo'] },
          stackValues: [10, 20, 30],
          sourceQuote: { en: '10/20/30% Cryo RES shred', zh: '冰抗降低10/20/30%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'ShredChar:effect:stack_neg' as never,
          kind: 'res-shred',
          recipient: 'party',
          targetFilter: { elements: ['electro'] },
          stackValues: [-10, -20, -30],
          sourceQuote: { en: '-10/-20/-30% Electro RES', zh: '雷抗降低10/20/30%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'ShredChar:effect:hp_dynamic' as never,
          kind: 'res-shred',
          recipient: 'party',
          statSource: 'hp',
          step: 1000,
          value: 0.25,
          cap: 10,
          sourceQuote: { en: '0.25% per 1,000 HP up to 10%', zh: '每1000点生命值降低0.25%，至多10%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain('enemyDebuff.common.preRes.pyro.add(percent(-0.4))')
    expect(res.code).toContain('enemyDebuff.common.preRes.hydro.add(percent(-0.4))')
    expect(res.code).toContain(
      'enemyDebuff.common.preRes.cryo.add(prod(prod(cmpGE(shred_stacks, 1, 1, 0)), prod(-1, percent(subscript(sum(shred_stacks, -1), [0.1, 0.2, 0.3])))))'
    )
    expect(res.code).toContain(
      'enemyDebuff.common.preRes.electro.add(prod(prod(cmpGE(shred_stacks, 1, 1, 0)), percent(subscript(sum(shred_stacks, -1), [-0.1, -0.2, -0.3]))))'
    )
    expect(res.code).toContain(
      'enemyDebuff.common.preRes.add(prod(-1, min(prod(own.final.hp.withTag({ ele: null }), 0.001, percent(0.0025)), percent(0.1))))'
    )
    expect(res.code).not.toContain('--0.4')
  })

  it('uses constant/raw subscript for flat stats (eleMas, atk, hp, def) while keeping percent for pct stats', () => {
    const res = compileKitToPando({
      characterKey: 'FlatStatsChar',
      states: [
        {
          id: 'FlatStatsChar:state:em_stacks' as never,
          localeNames: { en: 'EM Stacks' },
          stackPolicy: 'cap',
          maxStacks: 3,
          effectIds: ['FlatStatsChar:effect:em_stack' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'FlatStatsChar:effect:em_static' as never,
          kind: 'stat-modifier',
          targetStat: 'eleMas',
          recipient: 'self',
          value: 80,
          sourceQuote: { en: 'EM +80', zh: '元素精通提升80点' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:em_stack' as never,
          kind: 'stat-modifier',
          targetStat: 'eleMas',
          recipient: 'party',
          stackValues: [40, 80, 120],
          sourceQuote: { en: 'EM +40/80/120', zh: '元素精通提升40/80/120点' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:hp_flat' as never,
          kind: 'stat-modifier',
          targetStat: 'hp',
          recipient: 'self',
          value: 500,
          sourceQuote: { en: 'HP +500', zh: '生命值提升500' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:def_flat' as never,
          kind: 'stat-modifier',
          targetStat: 'def',
          recipient: 'self',
          value: 100,
          sourceQuote: { en: 'DEF +100', zh: '防御力提升100' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:atk_pct' as never,
          kind: 'stat-modifier',
          targetStat: 'atk_',
          recipient: 'self',
          value: 20,
          sourceQuote: { en: 'ATK +20%', zh: '攻击力提升20%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:hp_pct' as never,
          kind: 'stat-modifier',
          targetStat: 'hp_',
          recipient: 'self',
          value: 25,
          sourceQuote: { en: 'HP +25%', zh: '生命值提升25%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatStatsChar:effect:def_pct' as never,
          kind: 'stat-modifier',
          targetStat: 'def_',
          recipient: 'self',
          value: 30,
          sourceQuote: { en: 'DEF +30%', zh: '防御力提升30%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain('ownBuff.premod.eleMas.add(constant(80))')
    expect(res.code).not.toContain('eleMas.add(percent(0.8))')
    expect(res.code).toContain(
      'teamBuff.premod.eleMas.add(prod(prod(cmpGE(em_stacks, 1, 1, 0)), subscript(sum(em_stacks, -1), [40, 80, 120])))'
    )
    expect(res.code).toContain('ownBuff.premod.hp.add(constant(500))')
    expect(res.code).toContain('ownBuff.premod.def.add(constant(100))')
    expect(res.code).toContain('ownBuff.premod.atk_.add(percent(0.2))')
    expect(res.code).toContain('ownBuff.premod.hp_.add(percent(0.25))')
    expect(res.code).toContain('ownBuff.premod.def_.add(percent(0.3))')
  })

  it('sanitizes newlines in sourceQuote and audit.reason so no uncommented prose leaks', () => {
    const res = compileKitToPando({
      characterKey: 'MultilineChar',
      effects: [
        {
          id: 'MultilineChar:effect:skip_multiline' as never,
          kind: 'utility',
          recipient: 'self',
          skipFormula: true,
          sourceQuote: {
            en: 'Line 1 EN\nLine 2 EN\r\nLine 3 EN',
            zh: '第一行\n第二行\r\n第三行',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'MultilineChar:effect:review_multiline' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          value: 15,
          sourceQuote: {
            en: 'Review EN 1\nReview EN 2',
            zh: '待审中文1\n待审中文2',
          },
          audit: {
            ambiguityFlag: 'NEEDS_REVIEW',
            reason: 'Reason line 1\nReason line 2',
          },
          evidence: [],
        },
        {
          id: 'MultilineChar:effect:beta_multiline' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          value: 10,
          sourceQuote: { en: 'Beta EN', zh: '测试中文' },
          audit: {
            ambiguityFlag: 'NEEDS_REVIEW',
            betaAssumption: true,
            reason: 'Beta line 1\r\nBeta line 2',
          },
          evidence: [],
        },
      ],
    })

    const bodyStart = res.code.indexOf('export const MultilineCharCompiledEntries')
    const bodyLines = res.code.slice(bodyStart).split('\n').slice(1, -2)
    for (const line of bodyLines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      const isCommentOrCode =
        trimmed.startsWith('//') ||
        trimmed.startsWith('ownBuff.') ||
        trimmed.startsWith('teamBuff.') ||
        trimmed.startsWith('notOwnBuff.') ||
        trimmed.startsWith('enemyDebuff.') ||
        trimmed.startsWith('customDmg(')
      expect(isCommentOrCode, `Unexpected bare line: ${trimmed}`).toBe(true)
    }
    expect(res.code).toContain('// sourceQuote.en: Line 1 EN Line 2 EN Line 3 EN')
    expect(res.code).toContain('// sourceQuote.zh: 第一行 第二行 第三行')
    expect(res.code).toContain('// TODO [NEEDS_REVIEW]: Reason line 1 Reason line 2')
    expect(res.code).toContain('// BETA ASSUMPTION: Beta line 1 Beta line 2')
  })

  it('compiles independent-multi with targetEffectIds[] without 2.3x bug and fixes unlinked comment ratio', () => {
    const res = compileKitToPando({
      characterKey: 'MultiLinkChar',
      states: [
        {
          id: 'MultiLinkChar:state:honor_buff' as never,
          localeNames: { en: 'Honor Buff' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: ['MultiLinkChar:effect:c2_multi' as never],
          evidence: [],
        },
        {
          id: 'MultiLinkChar:state:codex_stacks' as never,
          localeNames: { en: 'Codex' },
          stackPolicy: 'cap',
          maxStacks: 2,
          effectIds: ['MultiLinkChar:effect:stack_multi' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'MultiLinkChar:effect:hit_1' as never,
          kind: 'dmg-bonus',
          statSource: 'total-atk',
          recipient: 'self',
          value: 100,
          damageHit: {
            formulaName: 'hit_1',
            element: 'cryo',
            move: 'normal',
          },
          sourceQuote: { en: 'Hit 1', zh: '一击' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'MultiLinkChar:effect:hit_2' as never,
          kind: 'dmg-bonus',
          statSource: 'total-atk',
          recipient: 'self',
          value: 200,
          damageHit: {
            formulaName: 'hit_2',
            element: 'cryo',
            move: 'normal',
          },
          sourceQuote: { en: 'Hit 2', zh: '二击' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'MultiLinkChar:effect:c2_multi' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          minimumConstellation: 2,
          targetEffectIds: [
            'MultiLinkChar:effect:hit_1' as never,
            'MultiLinkChar:effect:hit_2' as never,
          ],
          sourceQuote: { en: 'Deals 130% original DMG', zh: '造成原本130%的伤害' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'MultiLinkChar:effect:stack_multi' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 200,
          stackValues: [200, 200],
          targetEffectIds: ['MultiLinkChar:effect:hit_2' as never],
          sourceQuote: { en: 'Deals 200% original DMG', zh: '造成原本200%的伤害' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'MultiLinkChar:effect:unlinked_normal' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          targetFilter: { moves: ['normal'] },
          sourceQuote: { en: 'Normals deal 130% original DMG', zh: '普攻造成原本130%的伤害' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.compiledEffectsCount).toBe(5)
    expect(res.code).toContain(
      '// Linked modifier MultiLinkChar:effect:c2_multi -> MultiLinkChar:effect:hit_1, MultiLinkChar:effect:hit_2'
    )
    expect(res.code).toContain(
      "customDmg('hit_1', 'cryo', 'normal', prod(prod(prod(own.final.atk.withTag({ ele: null }), percent(1)), 1), sum(1, prod(cmpGE(own.char.constellation, 2, prod(prod(honor_buff.ifOn(1)), 1), 0), sum(percent(1.3), -1)))), { cond: 'infer' })"
    )
    expect(res.code).toContain('sum(percent(subscript(sum(codex_stacks, -1), [2, 2])), -1)')
    expect(res.code).toContain(
      '// independent-multi [normal]: multiply hit base by sum(1, prod(1, sum(percent(1.3), -1)))'
    )
    expect(res.code).not.toContain('multiply hit base by sum(1, percent(1.3))')
  })

  it('compiles targetFilter.elements and excludeElements on stat-modifier without leaking buffs', () => {
    const res = compileKitToPando({
      characterKey: 'EleFilterChar',
      effects: [
        {
          id: 'EleFilterChar:effect:cryo_atk' as never,
          kind: 'stat-modifier',
          recipient: 'other-allies',
          targetStat: 'atkPct',
          value: 15,
          minimumConstellation: 1,
          maximumConstellation: 3,
          targetFilter: { elements: ['cryo'] },
          sourceQuote: { en: 'Cryo allies +15% ATK', zh: '冰元素角色攻击力提升15%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'EleFilterChar:effect:hydro_geo_def' as never,
          kind: 'stat-modifier',
          recipient: 'party-filtered',
          targetStat: 'defPct',
          value: 20,
          targetFilter: { elements: ['hydro', 'geo'] },
          sourceQuote: { en: 'Hydro/Geo allies +20% DEF', zh: '水/岩角色防御力提升20%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'EleFilterChar:effect:non_cryo_em_c4' as never,
          kind: 'stat-modifier',
          recipient: 'other-allies',
          targetStat: 'eleMas',
          value: 60,
          copyRatio: 130,
          minimumConstellation: 4,
          targetFilter: { excludeElements: ['cryo'] },
          sourceQuote: { en: 'Non-Cryo allies +78 EM', zh: '非冰元素角色精通提升78点' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain('  target,')
    expect(res.code).toContain(
      "notOwnBuff.premod.atk_.add(prod(cmpEq(target.char.ele, 'cryo', 1), cmpGE(own.char.constellation, 4, 0, cmpGE(own.char.constellation, 1, percent(0.15), 0))))"
    )
    expect(res.code).toContain(
      "teamBuff.premod.def_.add(prod(cmpGE(sum(cmpEq(target.char.ele, 'hydro', 1), cmpEq(target.char.ele, 'geo', 1)), 1, 1), percent(0.2)))"
    )
    expect(res.code).toContain(
      "notOwnBuff.premod.eleMas.add(prod(cmpNE(target.char.ele, 'cryo', 1), cmpGE(own.char.constellation, 4, prod(constant(60), percent(1.3)), 0)))"
    )
  })

  it('compiles infusion effects into real infusionIndex AST nodes', () => {
    const res = compileKitToPando({
      characterKey: 'InfuseChar',
      states: [
        {
          id: 'InfuseChar:state:c6_hydro' as never,
          localeNames: { en: 'C6 Hydro' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: ['InfuseChar:effect:c6_hydro_infusion' as never],
          evidence: [],
        },
        {
          id: 'InfuseChar:state:honor_cryo' as never,
          localeNames: { en: 'Honor Cryo' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: ['InfuseChar:effect:hold_cryo_infusion' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'InfuseChar:effect:c6_hydro_infusion' as never,
          kind: 'infusion',
          recipient: 'self',
          minimumConstellation: 6,
          targetFilter: { elements: ['hydro'] },
          sourceQuote: { en: 'Gains Hydro infusion', zh: '获得水元素附魔' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'InfuseChar:effect:hold_cryo_infusion' as never,
          kind: 'infusion',
          casterOnField: 'ON_FIELD',
          recipient: 'self',
          unoverridable: true,
          modeCondition: {
            group: 'blessing',
            value: 'honor',
            options: ['love', 'honor'],
          },
          targetFilter: { elements: ['cryo'] },
          sourceQuote: { en: 'Unoverridable Cryo infusion', zh: '无法被覆盖的冰元素附魔' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'InfuseChar:effect:team_hydro_infusion' as never,
          kind: 'infusion',
          recipient: 'party',
          targetFilter: { elements: ['hydro'] },
          sourceQuote: { en: 'Party gains Hydro infusion', zh: '全队获得水元素附魔' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain(
      "import { infusionPrio } from '../../../../libs/gi/formula/src/data/common/dmg'"
    )
    expect(res.code).toContain(
      'ownBuff.reaction.infusionIndex.add(cmpGE(own.char.constellation, 6, prod(prod(c6_hydro.ifOn(1)), infusionPrio.overridable.hydro), 0))'
    )
    expect(res.code).toContain(
      "ownBuff.reaction.infusionIndex.add(cmpEq(blessing.map({ 'honor': 1 }), 1, isActive.ifOn(prod(prod(honor_cryo.ifOn(1)), infusionPrio.nonOverridable.cryo)), 0))"
    )
    expect(res.code).toContain(
      'teamBuff.reaction.infusionIndex.add(infusionPrio.team.hydro)'
    )
  })

  it('compiles non-hit flat-dmg with 15-level talentScaling, statCap, and flat capUnit without breaking percent caps', () => {
    const table15 = [
      72.96, 78.43, 83.9, 91.2, 96.67, 102.14, 109.44, 116.74, 124.03, 131.33,
      138.62, 145.92, 155.04, 164.16, 173.28,
    ]
    const res = compileKitToPando({
      characterKey: 'FlatDmgAdvChar',
      effects: [
        {
          id: 'FlatDmgAdvChar:effect:cleansing_stat_cap' as never,
          kind: 'flat-dmg',
          statSource: 'total-atk',
          recipient: 'self',
          talent: 'skill',
          talentScaling: table15,
          statCap: 2500,
          targetFilter: { moves: ['normal', 'charged'] },
          sourceQuote: { en: '131.33% ATK, max 2500 ATK', zh: '131.33%攻击力，上限2500点' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatDmgAdvChar:effect:flat_cap_3000' as never,
          kind: 'flat-dmg',
          statSource: 'total-atk',
          recipient: 'self',
          value: 400,
          cap: 3000,
          capUnit: 'flat',
          targetFilter: { moves: ['plunging'] },
          sourceQuote: { en: '400% ATK, max 3000 DMG', zh: '400%攻击力，至多3000点' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'FlatDmgAdvChar:effect:legacy_pct_cap' as never,
          kind: 'dmg-bonus',
          statSource: 'total-atk',
          recipient: 'party',
          value: 1.6,
          step: 100,
          cap: 40,
          sourceQuote: { en: '1.6% per 100 ATK up to 40%', zh: '每100点攻击力提升1.6%，至多40%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain(
      'ownBuff.formula.base.normal.add(prod(min(own.final.atk.withTag({ ele: null }), 2500), percent(subscript(sum(own.char.skill, -1), [0.7296, 0.7843, 0.839, 0.912, 0.9667, 1.0214, 1.0944, 1.1674, 1.2403, 1.3133, 1.3862, 1.4592, 1.5504, 1.6416, 1.7328]))))'
    )
    expect(res.code).toContain('ownBuff.formula.base.charged.add(')
    expect(res.code).not.toContain('min(own.final.atk.withTag({ ele: null }), 25)')
    expect(res.code).toContain(
      'ownBuff.formula.base.plunging.add(min(prod(own.final.atk.withTag({ ele: null }), percent(4)), constant(3000)))'
    )
    expect(res.code).not.toContain('constant(30)')
    expect(res.code).toContain(
      'teamBuff.premod.dmg_.add(min(prod(own.final.atk.withTag({ ele: null }), 0.01, percent(0.016)), percent(0.4)))'
    )
  })

  it('compiles targetFilter.reactions (with talentScaling & critDMG_), commonFlag radianceSc, and isolates from regular DMG/CRIT', () => {
    const burstTable15 = [
      16.5, 18, 19.5, 21, 22.5, 24, 25.5, 27, 28.5, 30, 31.8, 33.6, 35.4, 37.2, 39,
    ]
    const res = compileKitToPando({
      characterKey: 'StellarChar',
      states: [
        {
          id: 'StellarChar:state:to_the_new_world' as never,
          localeNames: { en: 'To the New World' },
          stackPolicy: 'replace',
          maxStacks: 1,
          durationSec: 20,
          effectIds: ['StellarChar:effect:q_stellar_dmg' as never],
          evidence: [],
        },
        {
          id: 'StellarChar:state:c2_love_buff' as never,
          localeNames: { en: 'C2 Love' },
          stackPolicy: 'replace',
          maxStacks: 1,
          durationSec: 30,
          effectIds: ['StellarChar:effect:c2_stellar_crit_dmg' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'StellarChar:effect:q_stellar_dmg' as never,
          kind: 'dmg-bonus',
          recipient: 'party',
          value: 30,
          talent: 'burst',
          talentScaling: burstTable15,
          modeCondition: {
            group: 'stellar_blessing',
            options: ['love', 'honor'],
            value: 'love',
          },
          targetFilter: { reactions: ['stellarconduct', 'stellarswirl'] },
          sourceQuote: { en: 'Stellar Glimmer reaction DMG', zh: '星烁反应伤害提升' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'StellarChar:effect:c2_stellar_crit_dmg' as never,
          kind: 'crit',
          recipient: 'party',
          targetStat: 'critDmg',
          value: 50,
          minimumConstellation: 2,
          modeCondition: {
            group: 'stellar_blessing',
            options: ['love', 'honor'],
            value: 'love',
          },
          targetFilter: { reactions: ['stellarconduct', 'stellarswirl'] },
          sourceQuote: { en: 'Stellar CRIT DMG +50%', zh: '星烁反应伤害暴击伤害提升50%' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'StellarChar:effect:p3_radiance_sc' as never,
          kind: 'utility',
          commonFlag: 'radianceSc',
          recipient: 'self',
          modeCondition: {
            group: 'stellar_radiance',
            options: ['sc', 'ss'],
            value: 'sc',
          },
          sourceQuote: { en: 'Radiance: Stellar-Conduct', zh: '辉映·星超导' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.compiledEffectsCount).toBe(3)
    expect(res.skippedNeedsReviewCount).toBe(0)

    // Burst talent-scaled Stellar reaction DMG bonus (gated on love + to_the_new_world)
    expect(res.code).toContain(
      "teamBuff.premod.dmg_.stellarconduct.add(cmpEq(stellar_blessing.map({ 'love': 1 }), 1, prod(prod(to_the_new_world.ifOn(1)), percent(subscript(sum(own.char.burst, -1), [0.165, 0.18, 0.195, 0.21, 0.225, 0.24, 0.255, 0.27, 0.285, 0.3, 0.318, 0.336, 0.354, 0.372, 0.39]))), 0))"
    )
    expect(res.code).toContain(
      "teamBuff.premod.dmg_.stellarswirl.add(cmpEq(stellar_blessing.map({ 'love': 1 }), 1, prod(prod(to_the_new_world.ifOn(1)), percent(subscript(sum(own.char.burst, -1), [0.165, 0.18, 0.195, 0.21, 0.225, 0.24, 0.255, 0.27, 0.285, 0.3, 0.318, 0.336, 0.354, 0.372, 0.39]))), 0))"
    )

    // C2 Love Stellar reaction CRIT DMG +50% (gated on C2 + love + c2_love_buff)
    expect(res.code).toContain(
      "teamBuff.premod.critDMG_.stellarconduct.add(cmpEq(stellar_blessing.map({ 'love': 1 }), 1, cmpGE(own.char.constellation, 2, prod(prod(c2_love_buff.ifOn(1)), percent(0.5)), 0), 0))"
    )
    expect(res.code).toContain(
      "teamBuff.premod.critDMG_.stellarswirl.add(cmpEq(stellar_blessing.map({ 'love': 1 }), 1, cmpGE(own.char.constellation, 2, prod(prod(c2_love_buff.ifOn(1)), percent(0.5)), 0), 0))"
    )

    // Radiance: Stellar-Conduct common flag
    expect(res.code).toContain(
      "const { stellar_radiance } = allListConditionals('StellarChar', ['sc', 'ss'])"
    )
    expect(res.code).toContain(
      "ownBuff.common.radianceSc.add(cmpEq(stellar_radiance.map({ 'sc': 1 }), 1, 1, 0))"
    )

    // Isolation: must NOT leak onto untagged premod.dmg_ or premod.critDMG_ (normal/skill/burst DMG)
    expect(res.code).not.toContain('teamBuff.premod.dmg_.add(')
    expect(res.code).not.toContain('teamBuff.premod.critDMG_.add(')
  })

  it('keeps infusion gate-off fallback at 0 (infusionTable[0] physical) and never emits -1', () => {
    const res = compileKitToPando({
      characterKey: 'InfusionSafeChar',
      states: [
        {
          id: 'InfusionSafeChar:state:stance' as never,
          localeNames: { en: 'Stance' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: ['InfusionSafeChar:effect:infuse' as never],
          evidence: [],
        },
      ],
      effects: [
        {
          id: 'InfusionSafeChar:effect:infuse' as never,
          kind: 'infusion',
          recipient: 'self',
          unoverridable: true,
          modeCondition: {
            group: 'stance_mode',
            options: ['love', 'honor'],
            value: 'honor',
          },
          targetFilter: { elements: ['cryo'] },
          sourceQuote: { en: 'Cryo infusion', zh: '冰元素附魔' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(res.code).toContain(
      "ownBuff.reaction.infusionIndex.add(cmpEq(stance_mode.map({ 'honor': 1 }), 1, prod(prod(stance.ifOn(1)), infusionPrio.nonOverridable.cryo), 0))"
    )
    expect(res.code).not.toContain(', -1)')
  })
})
