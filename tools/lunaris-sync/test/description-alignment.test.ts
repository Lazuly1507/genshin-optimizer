import { describe, expect, it } from 'vitest'
import { alignDescriptionClauses } from '../src/description-align'
import { normalizeCharacter } from '../src/normalize'
import { coefficientsFromDescriptions } from '../src/normalize'

describe('semantic EN/CHS description alignment', () => {
  it('marks the Chongyun and Zhongli Secret Records clauses zh-only without shifting P4', () => {
    const cases = [
      {
        id: '10000036',
        zh: '完成「启玄存秘录·问异」后，重云将成为启玄·显阳角色。\n\n小合仪：领域持续期间，普通攻击命中时额外造成40%的冰元素范围伤害。\n大合仪：元素战技伤害提升100%。',
        en: 'Accord: While the field is active, Normal Attacks deal an additional 40% Cryo AoE DMG.\nGrand Accord: Elemental Skill DMG is increased by 100%.',
        intro: '完成「启玄存秘录·问异」后，重云将成为启玄·显阳角色。',
        followingZh: '额外造成40%',
        followingEn: 'additional 40%',
      },
      {
        id: '10000030',
        zh: '完成「启玄存秘录·克己」后，钟离同时视为显阳与洞阴角色。\n\n小合仪：共鸣对敌人造成相当于钟离生命值上限25.9%的岩元素范围伤害。\n大合仪：护盾强效提升25%。',
        en: 'Accord: Resonance deals 25.9% of Zhongli\'s Max HP to nearby opponents as AoE Geo DMG.\nGrand Accord: Shield Strength is increased by 25%.',
        intro: '完成「启玄存秘录·克己」后，钟离同时视为显阳与洞阴角色。',
        followingZh: '25.9%',
        followingEn: '25.9%',
      },
    ]

    for (const item of cases) {
      const entity = normalizeCharacter(
        item.id,
        { enName: item.id },
        { passives: { p4: { description: item.en } } },
        { passives: { p4: { description: item.zh } } },
        'beta-modified',
        '7.3.50',
        '7.3.0'
      )
      expect(entity.descriptionAlignmentIssues).toContainEqual({
        source: 'passives.p4',
        language: 'zh',
        text: item.intro,
      })
      const following = entity.coefficients.find((coefficient) =>
        coefficient.textZh?.includes(item.followingZh)
      )
      expect(following?.textEn).toContain(item.followingEn)
      expect(following?.alignment).toBeUndefined()
    }
  })

  it('aligns Anastasya original-DMG wording with the same Honor clause', () => {
    const zh = '·「荣耀」：安娜丝塔夏的普通攻击、元素爆发永夜将明、解封元素战技苍星圣敕·裁灭会造成原本130%的伤害，持续15秒。'
    const en = '·Honor: DMG dealt by Anastasya\'s Normal Attacks, Elemental Burst The Evernight Yields to Dawn, and special Unsealing Elemental Skill Palestar Edict: Doom is increased to 130% of the original for 15s.'
    const coefficient = coefficientsFromDescriptions(zh, en, 'constellations.const2')[0]
    expect(coefficient.type).toBe('independent-multi')
    expect(coefficient.textEn).toContain('Honor')
    expect(coefficient.alignment).toBeUndefined()
  })

  it('keeps Qingping DMG, CRIT Rate, and Energy Recharge bullets paired by meaning', () => {
    const zh = '·造成的伤害提升4%；\n·暴击率提升4%；\n·元素充能效率提升4%。'
    const en = '· DMG dealt increased by 4%.\n· CRIT Rate increased by 4%.\n· Energy Recharge increased by 4%.'
    const coefficients = coefficientsFromDescriptions(zh, en, 'passives.p1')
    const crit = coefficients.find((coefficient) => coefficient.textZh?.includes('暴击率'))
    expect(crit?.type).toBe('crit-rate')
    expect(crit?.textEn).toContain('CRIT Rate')
    expect(crit?.matchedTemplate).not.toContain('!=')
  })

  it('aligns the split 12517 EN refinement text to the single CHS description', () => {
    const zh = '装备者的攻击力提升16%。装备者元素类型为雷元素的攻击命中敌人时，将获得「侍者的律准」，持续15秒：队伍中当前场上角色造成的星超导反应伤害提升20%。效果持续期间，装备者触发星超导反应或视为造成星超导反应伤害的攻击命中敌人时，上述效果将获得强化：装备者的攻击力进一步提升16%，且队伍中当前场上角色造成的星超导反应伤害进一步提升20%。装备者处于队伍后台时，依然能触发上述效果。'
    const en = 'The equipping character\'s ATK is increased by 16%. When their Electro attacks hit opponents, they gain "Attendant\'s Measure" for 15s: The Stellar-Conduct reaction DMG dealt by the active party member is increased by 20%. While this effect is active, hits from the equipping character\'s attacks that trigger Stellar-Conduct or are considered to deal Stellar-Conduct reaction DMG enhance the effect, granting the equipping character an additional 16% ATK and the active party member an additional 20% Stellar-Conduct reaction DMG bonus. These effects can be triggered even when the equipping character is off-field.'
    const aligned = alignDescriptionClauses(zh, en)
    expect(aligned.filter((clause) => clause.alignment === 'en-only' && /\d/.test(clause.textEn ?? ''))).toEqual([])
    expect(aligned.some((clause) => clause.alignment === 'matched' && clause.textZh && clause.textEn?.includes('Attendant'))).toBe(true)
  })

  it('keeps Ganyu Grand Accord CRIT DMG attached to its own EN clause', () => {
    const zh = '完成「启玄存秘录·接雨」后，甘雨将成为启玄·显阳角色。\n\n小合仪：元素战技山泽麟迹的可使用次数增加1次。队伍中仅编入一名冰元素角色时，霜华绽放造成原本300%的伤害。队伍中编入至少2名冰元素角色时，甘雨获得玄霜章典，至多叠加2层。下一次霜华矢会额外触发霜华绽放，造成原本200%的伤害。\n大合仪：甘雨的暴击伤害提升40%。'
    const en = 'Accord: Trail of the Qilin gains 1 usage. When the party has at least 2 Cryo characters, each use grants 1 Sagefrost Codex stack. Max 2 stacks. The next Frostflake Arrow consumes a stack and deals 200% of its original DMG. When the party has only 1 Cryo character, the Frostflake Bloom deals 300% of its original DMG.\nGrand Accord: Ganyu\'s CRIT DMG increases by 40%.'
    const coefficient = coefficientsFromDescriptions(zh, en, 'passives.p4').find((entry) =>
      entry.textZh?.includes('暴击伤害提升40%')
    )
    expect(coefficient?.type).toBe('crit-dmg')
    expect(coefficient?.textEn).toContain('Grand Accord')
    expect(coefficient?.matchedTemplate).not.toContain('!=')
  })
})
