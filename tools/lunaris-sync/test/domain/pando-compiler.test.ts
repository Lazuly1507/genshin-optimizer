import { describe, expect, it } from 'vitest'
import { compileKitToPando } from '../../src/compiler/pando-compiler'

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
})
