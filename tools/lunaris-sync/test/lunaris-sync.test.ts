import { describe, expect, it } from 'vitest'
import { classifyDescription, combinedDmgMultiplier } from '../src/classify'
import { applyOverlay, validateEntity } from '../src/overlay'
import type { GameEntity } from '../src/types'

describe('coefficient classification (ZH primary, EN cross-check)', () => {
  it('伤害加成 is DMG Bonus, not flat or independent', () => {
    const c = classifyDescription('获得40%冰元素伤害加成', 'Gain 40% Cryo DMG Bonus')
    expect(c.type).toBe('dmg-bonus')
    expect(c.value).toBe(40)
    expect(c.isPercent).toBe(true)
  })

  it('基础伤害 is flat/base DMG increase', () => {
    const c = classifyDescription('基础伤害提升150点', 'Base DMG is increased by 150')
    expect(c.type).toBe('flat-dmg-inc')
    expect(c.value).toBe(150)
    expect(c.isPercent).toBe(false)
  })

  it('stat-based 造成的伤害提高相当于 is flat, scaling with the stat', () => {
    const c = classifyDescription(
      '造成的冰元素伤害提高，数值相当于申鹤当前攻击力的82.4%',
      'Cryo DMG dealt is increased by an amount equal to 82.4% of Shenhe\u2019s current ATK'
    )
    expect(c.type).toBe('flat-dmg-inc')
    expect(c.scalingStat).toBe('atk')
  })

  it('最终伤害 is an independent multiplier', () => {
    const c = classifyDescription('最终伤害提升150%', 'Final DMG is increased by 150%')
    expect(c.type).toBe('independent-multi')
  })

  it('原本150%的伤害 is an independent x1.5 multiplier', () => {
    const c = classifyDescription(
      '此外，元素战技会造成原本150%的伤害。',
      'Additionally, Elemental Skill DMG is increased to 150% of the original DMG.'
    )
    expect(c.type).toBe('independent-multi')
    expect(c.value).toBe(150)
  })

  it('造成的伤害提升X% is DMG Bonus, never an invented independent multiplier', () => {
    const c = classifyDescription(
      '处于玉璋护盾庇护下的角色，对敌人造成的伤害提升50%。',
      'Characters protected by the Jade Shield deal 50% increased DMG.'
    )
    expect(c.type).toBe('dmg-bonus')
  })

  it('energy/duration/stack numbers are utility, not unknown', () => {
    expect(classifyDescription('恢复20%元素能量。', 'Restores 20% Energy.').type).toBe(
      'utility'
    )
    expect(classifyDescription('持续12秒，至多叠加3层。', 'Lasts 12s. Max 3 stacks.').type).toBe(
      'utility'
    )
  })

  it('talent scaling keeps its scaling stat', () => {
    const c = classifyDescription('技能伤害242.2%+151.4%防御力', 'Skill DMG 242.2% + 151.4% DEF')
    expect(c.type).toBe('talent-scaling')
    expect(c.scalingStat).toBe('def')
  })

  it('ZH/EN disagreement is flagged unknown, never guessed', () => {
    const c = classifyDescription('获得40%冰元素伤害加成', 'Base DMG is increased by 40')
    expect(c.type).toBe('unknown')
    expect(c.conflict).toBe(true)
  })

  it('unrecognised phrasing is unknown with low confidence', () => {
    const c = classifyDescription('某种全新机制的描述', 'Some brand new mechanic')
    expect(c.type).toBe('unknown')
    expect(c.confidence).toBe('low')
  })
})

describe('independent multiplier bucket', () => {
  it('300% DMG Bonus + independent 150% multiplies independently: 10, not 5.5', () => {
    expect(combinedDmgMultiplier(300, [150])).toBeCloseTo(10)
    expect(combinedDmgMultiplier(300, [150])).not.toBeCloseTo(5.5)
  })

  it('multiple independent multipliers each multiply separately', () => {
    expect(combinedDmgMultiplier(0, [50, 50])).toBeCloseTo(2.25)
  })
})

const official: GameEntity[] = [
  {
    id: 10000093,
    kind: 'character',
    name: 'Xianyun',
    status: 'released',
    baseStats: { atk: 337 },
    coefficients: [],
  },
]
const beta: GameEntity[] = [
  {
    id: 10000093,
    kind: 'character',
    name: 'Xianyun',
    nameZh: '闲云',
    status: 'beta',
    dataVersion: '7.3.50',
    baseStats: { atk: 350 },
    coefficients: [
      {
        type: 'unknown',
        value: 15,
        isPercent: true,
        textZh: '某种全新机制15%',
        matchedTemplate: 'none',
        confidence: 'low',
      },
    ],
  },
  {
    id: 10000142,
    kind: 'character',
    name: 'Pingmo',
    nameZh: '萍末',
    status: 'beta',
    dataVersion: '7.3.50',
    coefficients: [],
  },
]

describe('beta overlay', () => {
  it('adds new beta entities and patches existing ones as beta-modified', () => {
    const r = applyOverlay(official, beta, { unreleased: true })
    expect(r.added.map((e) => e.name)).toEqual(['Pingmo'])
    expect(r.added[0].status).toBe('beta')
    expect(r.modified).toHaveLength(1)
    expect(r.modified[0].entity.status).toBe('beta-modified')
    expect(r.modified[0].diffs.map((d) => d.field)).toContain('baseStats')
    expect(r.entities.find((e) => e.id === 10000093)?.baseStats?.atk).toBe(350)
    expect(r.warnings).toHaveLength(1)
  })

  it('unreleased off returns official data untouched', () => {
    const r = applyOverlay(official, beta, { unreleased: false })
    expect(r.entities).toBe(official)
    expect(r.entities[0].baseStats?.atk).toBe(337)
  })

  it('unchanged existing entities are not relabelled', () => {
    const same: GameEntity[] = [{ ...official[0], status: 'beta' }]
    const r = applyOverlay(official, same, { unreleased: true })
    expect(r.modified).toHaveLength(0)
    expect(r.entities[0].status).toBe('released')
  })
})

describe('validation', () => {
  it('rejects missing id/name and unauditable coefficients', () => {
    const errors = validateEntity({
      kind: 'character',
      coefficients: [
        { type: 'dmg-bonus', value: Number.NaN, isPercent: true, confidence: 'high' },
      ],
    })
    expect(errors.length).toBeGreaterThanOrEqual(3)
  })

  it('accepts a well-formed beta entity', () => {
    expect(validateEntity(beta[1])).toEqual([])
  })
})
