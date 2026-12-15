import { common, input } from './formula'
import { constantFold } from './optimization'
import type { ConstantNode } from './type'
import { constant, percent, prod, sum } from './utils'

describe('enemy defense multiplier', () => {
  test.each([-0.2, 0, 0.5, 0.9, 1, 1.4])(
    'caps total DEF reduction at 90%% (reduction: %s)',
    (reduction) => {
      for (const ignore of [0, 0.4, 1]) {
        const result = constantFold(
          [input.enemy.def, input.enemy.transDef],
          {
            lvl: constant(90),
            enemy: { ...common.enemy, level: constant(100) },
            total: {
              // The cap applies after combining all sources of DEF reduction.
              enemyDefRed_: sum(percent(reduction / 2), percent(reduction / 2)),
              enemyDefIgn_: percent(ignore),
            },
          },
          () => true
        ) as ConstantNode<number>[]
        const remainingDef = (1 - Math.min(reduction, 0.9)) * (1 - ignore)
        expect(result[0].value).toBeCloseTo(
          190 / (190 + 200 * remainingDef),
          12
        )
        expect(result[1].value).toBeCloseTo(
          99999999 / (99999999 + 1000 * remainingDef),
          12
        )
      }
    }
  )
})

describe('independent multiplier bucket (beta Accord effects)', () => {
  // Sheets model "deals X% of original DMG" by multiplying the finished
  // hit node, keeping it out of the DMG Bonus bucket.
  const hitData = {
    hit: {
      base: constant(100),
      dmgInc: constant(50), // flat/base DMG increase
      dmgBonus: percent(3), // 300% DMG Bonus
      hitMode: constant('hit' as const),
      ele: constant('pyro' as const),
      ampMulti: constant(1),
    },
    enemy: {
      def: constant(1),
      pyro_resMulti_: constant(1),
    },
    total: {
      critDMG_: percent(0),
      cappedCritRate: percent(0),
    },
  }
  test('flat DMG adds to base, DMG Bonus multiplies once', () => {
    const [result] = constantFold(
      [common.hit.dmg!],
      hitData as never,
      () => true
    ) as ConstantNode<number>[]
    // (100 + 50) * (1 + 300%) = 600
    expect(result.value).toBeCloseTo(600, 12)
  })
  test('independent +150% multiplies separately: (1+300%)*(1+150%)', () => {
    const [result] = constantFold(
      [prod(common.hit.dmg!, constant(2.5))],
      hitData as never,
      () => true
    ) as ConstantNode<number>[]
    // 150 * 4 * 2.5 = 1500, not 150 * (1 + 300% + 150%) = 825
    expect(result.value).toBeCloseTo(1500, 12)
  })
})
