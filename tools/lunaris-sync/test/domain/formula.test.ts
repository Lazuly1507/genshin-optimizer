import { describe, expect, it } from 'vitest'
import {
  Add,
  Cap,
  Conditional,
  Constant,
  DamagePipeline,
  FormulaEvaluationError,
  Multiply,
  ReadStat,
  ScaleFromStat,
  type FormulaContext,
} from '../../src/domain/formula'

function makeContext(
  stats: Record<string, number>,
  flags: Record<string, boolean> = {}
): FormulaContext {
  return {
    stats,
    flags,
  }
}

describe('Task 2: Formula expression objects and explainable evaluation', () => {
  it('evaluates (base + flat) * (1 + summedBonus) * product(independentMultipliers) with node traces', () => {
    // Anchor:
    // Base ATK = 1000, Talent = 200% (2.0) => base = 2000
    // Flat DMG = 500 => base + flat = 2500
    // Summed DMG Bonus = 46.6% + 30% = 76.6% => 1 + 0.766 = 1.766
    // Independent multipliers: +300% (x4.0) and +150% (x2.5) => x10.0 (NOT 1 + 3 + 1.5 = x5.5)
    // Expected = 2500 * 1.766 * 10 = 44150
    const formula = new DamagePipeline('hutao_ca', {
      base: new ScaleFromStat('talent_scale', 'atk', 200, 'percent'),
      flatBonuses: [new Constant('flat_inc', 500, 'flat')],
      dmgBonuses: [
        new Constant('pyro_goblet', 46.6, 'percent'),
        new Constant('empyrean_4pc', 30, 'percent'),
      ],
      independentMultipliers: [
        new Constant('indep_300', 300, 'percent'),
        new Constant('indep_150', 150, 'percent'),
      ],
    })

    const result = formula.evaluate(makeContext({ atk: 1000 }))
    expect(result.value).toBeCloseTo(44150, 6)
    expect(result.trace.nodeId).toBe('hutao_ca')
    expect(result.trace.children.length).toBeGreaterThanOrEqual(4)

    const indepTrace = result.trace.children.find(
      (c) => c.nodeId === 'hutao_ca:independent'
    )
    expect(indepTrace?.value).toBeCloseTo(10, 6)
  })

  it('evaluates Cap, Conditional, ReadStat, Add, and Multiply nodes', () => {
    const hpToAtk = new Cap(
      'paramita_atk_cap',
      new ScaleFromStat('hp_ratio', 'hp', 6.26, 'percent'),
      { max: new Multiply('base_atk_400', [new ReadStat('base_atk', 'baseAtk', 'flat'), new Constant('four_x', 4, 'scalar')]) }
    )

    // Case 1: 30000 HP * 6.26% = 1878 < 700 * 4 = 2800 -> 1878
    const uncapped = hpToAtk.evaluate(makeContext({ hp: 30000, baseAtk: 700 }))
    expect(uncapped.value).toBeCloseTo(1878, 6)

    // Case 2: 50000 HP * 6.26% = 3130 > 700 * 4 = 2800 -> capped at 2800
    const capped = hpToAtk.evaluate(makeContext({ hp: 50000, baseAtk: 700 }))
    expect(capped.value).toBeCloseTo(2800, 6)

    const cond = new Conditional(
      'below_50_hp_bonus',
      (ctx) => Boolean(ctx.flags.below50Hp),
      new Constant('pyro_33', 33, 'percent'),
      new Constant('pyro_0', 0, 'percent')
    )
    expect(cond.evaluate(makeContext({}, { below50Hp: true })).value).toBe(33)
    expect(cond.evaluate(makeContext({}, { below50Hp: false })).value).toBe(0)

    const sum = new Add('sum_flat', [
      new Constant('a', 100, 'flat'),
      new Constant('b', 50, 'flat'),
    ])
    expect(sum.evaluate(makeContext({})).value).toBe(150)
  })

  it('rejects percent/flat unit mismatches and reports missing stats without coercing to zero', () => {
    const mismatch = new Add('bad_add', [
      new Constant('flat_100', 100, 'flat'),
      new Constant('pct_30', 30, 'percent'),
    ])
    expect(() => mismatch.evaluate(makeContext({}))).toThrowError(
      FormulaEvaluationError
    )

    const missingStat = new ScaleFromStat('missing_hp', 'hp', 10, 'percent')
    try {
      missingStat.evaluate(makeContext({ atk: 1000 }))
      expect.fail('Expected FormulaEvaluationError')
    } catch (err) {
      expect(err).toBeInstanceOf(FormulaEvaluationError)
      const fe = err as FormulaEvaluationError
      expect(fe.nodeId).toBe('missing_hp')
      expect(fe.message).toContain('hp')
    }
  })
})
