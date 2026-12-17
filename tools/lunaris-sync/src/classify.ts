import type { CoefficientType } from './types'

export interface Classification {
  type: CoefficientType
  matchedTemplate: string
  confidence: 'high' | 'medium' | 'low'
  /** First numeric value found in the text, when present. */
  value?: number
  isPercent?: boolean
  scalingStat?: 'atk' | 'hp' | 'def' | 'eleMas'
  /** True when Chinese and English templates disagree. Never guess then. */
  conflict?: boolean
}

interface Template {
  name: string
  type: CoefficientType
  confidence: 'high' | 'medium'
  zh?: RegExp
  en?: RegExp
}

/**
 * Recurring official description templates (ZH primary, EN cross-check).
 *
 * The game's description system is highly systematic: the same mechanic is
 * always phrased with the same template. Order matters — specific templates
 * (DMG Bonus, flat/base DMG, final/independent multiplier) are checked
 * before generic "increased by" phrasing, because folding one bucket into
 * another is exactly the error this classifier exists to prevent:
 *
 * - 伤害加成 (DMG Bonus %) is summed into one bucket.
 * - 基础伤害 / 造成的伤害提高 with a stat-based amount is flat DMG added
 *   to base DMG.
 * - 最终伤害 / independent "DMG dealt increased by X%" multiplies separately:
 *   300% DMG Bonus + independent 150% => (1+3) * (1+1.5) = 10, not 5.5.
 */
const templates: Template[] = [
  {
    name: 'zh:dmg-bonus-伤害加成',
    type: 'dmg-bonus',
    confidence: 'high',
    zh: /伤害加成/,
    en: /DMG Bonus/i,
  },
  {
    name: 'zh:flat-base-dmg-基础伤害',
    type: 'flat-dmg-inc',
    confidence: 'high',
    zh: /基础伤害/,
    en: /base DMG/i,
  },
  {
    name: 'zh:final-dmg-independent-最终伤害',
    type: 'independent-multi',
    confidence: 'high',
    zh: /最终伤害/,
    en: /final DMG/i,
  },
  {
    name: 'zh:flat-dmg-inc-stat-based-造成的伤害提高相当于',
    type: 'flat-dmg-inc',
    confidence: 'high',
    zh: /造成的[^。]{0,16}伤害提高[^。]{0,24}相当于|伤害提高值/,
    en: /DMG (?:dealt )?is increased by (?:an amount equal to )?(?:[\d.]+% of )?(?:the character's |their |his |her )?(?:Max )?(?:HP|ATK|DEF)/i,
  },
  {
    name: 'zh:crit-rate-暴击率',
    type: 'crit-rate',
    confidence: 'high',
    zh: /暴击率/,
    en: /CRIT Rate/i,
  },
  {
    name: 'zh:crit-dmg-暴击伤害',
    type: 'crit-dmg',
    confidence: 'high',
    zh: /暴击伤害/,
    en: /CRIT DMG/i,
  },
  {
    name: 'zh:def-ignore-无视防御',
    type: 'def-ignore',
    confidence: 'high',
    zh: /无视[^。]{0,8}防御/,
    en: /ignore[^.]{0,24}DEF/i,
  },
  {
    name: 'zh:def-shred-防御力降低',
    type: 'def-shred',
    confidence: 'high',
    zh: /防御力降低/,
    en: /DEF (?:is )?decreased/i,
  },
  {
    name: 'zh:res-shred-抗性降低',
    type: 'res-shred',
    confidence: 'high',
    zh: /抗性降低/,
    en: /RES (?:is )?decreased/i,
  },
  {
    name: 'zh:reaction-bonus-反应伤害提升',
    type: 'reaction-bonus',
    confidence: 'medium',
    zh: /(?:蒸发|融化|超载|感电|扩散|绽放|激化|月曜|星曜)[^。]{0,12}伤害(?:提升|提高|加成)/,
    en: /(?:Vaporize|Melt|Overloaded|Electro-Charged|Swirl|Bloom|Quicken)[^.]{0,24}DMG (?:increased|Bonus)/i,
  },
  {
    // "造成原本150%的伤害" = deals 150% of the original DMG: an
    // independent x1.5 multiplier, not +150% DMG Bonus.
    name: 'zh:independent-multi-原本%伤害',
    type: 'independent-multi',
    confidence: 'high',
    zh: /原本的?\s*[\d.]+%\s*(?:的)?伤害|伤害[^。]{0,12}原本的?\s*[\d.]+%/,
    en: /(?:increased to|deals?|deal) [\d.]+% of (?:(?:their |the |its )?original(?: DMG| amount)?)/i,
  },
  {
    name: 'zh:talent-scaling-技能伤害',
    type: 'talent-scaling',
    confidence: 'high',
    zh: /(?:技能伤害|元素战技伤害|元素爆发伤害|持续伤害|治疗量)\s*[:：]?\s*[\d.]+%|(?:普通攻击|重击|下落攻击)[^。；;]{0,8}(?:伤害)?\s*[:：]?\s*[\d.]+%|造成相当于[^。；;]{0,24}%[^。；;]{0,16}伤害|造成[^。；;]{0,32}(?:攻击力|生命值(?:上限)?|防御力)[^。；;]{0,16}[\d.]+%[^。；;]{0,16}伤害/,
    en: /(?:^(?:Normal Attack|Charged Attack|Plunging Attack|Skill DMG|Elemental Skill DMG|Elemental Burst DMG|Healing)\s*(?:[:：-]\s*)?[\d.]+%|(?:Normal Attack|Charged Attack|Plunging Attack|Elemental Skill|Elemental Burst) DMG\s*[:=-]\s*[\d.]+%|deals? [\d.]+% of [^.]{0,32} as [^.]{0,24}DMG|heals? [\d.]+% of [^.]{0,32} HP)/i,
  },
  {
    // Generic percent "DMG dealt increased by X%" with no 伤害加成 wording:
    // official precedent (Xiao A1, Beidou, Diluc) models this template as
    // DMG Bonus% (dmg_ bucket), NOT an independent multiplier. Only
    // 造成原本X%的伤害 / 最终伤害 wording is independent. Medium confidence:
    // ZH/EN disagreement downgrades it to unknown.
    name: 'zh:dmg-bonus-造成的伤害提升%',
    type: 'dmg-bonus',
    confidence: 'medium',
    zh: /造成的[^。]{0,16}伤害(?:提升|提高)\s*[\d.]+%/,
    en: /DMG(?: dealt)? (?:is )?increased by [\d.]+%|increased by [\d.]+% (?:DMG|damage)|(?:Elemental )?(?:Skill|Burst) DMG by [\d.]+%/i,
  },
  {
    name: 'zh:utility-能量持续叠加等级',
    type: 'utility',
    confidence: 'high',
    zh: /元素能量|持续(?:时间)?\s*[\d.]+\s*秒|叠加|技能等级|至多提升至|攻击速度|移动速度|冷却时间|体力|概率|受到的伤害降低|治疗效果|护盾|吸收效果|烹饪|锻造|探索派遣|攀爬|冲刺|游泳|滑翔|可使用次数|每[\d.]+秒[^。]{0,12}触发|至多触发|同时存在/,
    en: /Energy|duration|stack|Talent level|ATK SPD|Movement SPD|CD|Stamina|chance|DMG taken|Healing Bonus|shield|cooking|forging|expedition|climbing|sprinting|swimming|gliding|Performs up to|triggered once every|HP is increased/i,
  },
  {
    name: 'zh:stat-bonus-属性提升',
    type: 'stat-bonus',
    confidence: 'medium',
    zh: /(?:攻击力|生命值上限|防御力|元素精通|元素充能效率)(?:提升|提高|增加)/,
    en: /(?:ATK|Max HP|DEF|Elemental Mastery|Energy Recharge) (?:is )?increased/i,
  },
]

const scalingStats: { stat: NonNullable<Classification['scalingStat']>; zh: RegExp; en: RegExp }[] = [
  { stat: 'atk', zh: /攻击力/, en: /\bATK\b/ },
  { stat: 'hp', zh: /生命值/, en: /\b(?:Max )?HP\b/ },
  { stat: 'def', zh: /防御力/, en: /\bDEF\b/ },
  { stat: 'eleMas', zh: /元素精通/, en: /Elemental Mastery|\bEM\b/ },
]

function extractValue(text: string): { value?: number; isPercent?: boolean } {
  const m = text.match(/([\d][\d,]*(?:\.\d+)?)\s*(%)?/)
  if (!m) return {}
  return { value: Number(m[1].replace(/,/g, '')), isPercent: m[2] === '%' }
}

function classifyOne(text: string, lang: 'zh' | 'en'): Template | undefined {
  return templates.find((t) => t[lang]?.test(text))
}

/**
 * Classify one coefficient description. Chinese is the primary source;
 * English is the cross-check. Disagreement => `unknown` + conflict flag,
 * so the sync report surfaces it instead of silently guessing a bucket.
 */
export function classifyDescription(textZh?: string, textEn?: string): Classification {
  const zh = textZh ? classifyOne(textZh, 'zh') : undefined
  const en = textEn ? classifyOne(textEn, 'en') : undefined
  const primary = zh ?? en
  const sourceText = textZh ?? textEn ?? ''
  const { value, isPercent } = extractValue(sourceText)
  const scaling = scalingStats.find(
    (s) => (textZh && s.zh.test(textZh)) || (textEn && s.en.test(textEn))
  )?.stat

  if (!primary) {
    return {
      type: 'unknown',
      matchedTemplate: 'none',
      confidence: 'low',
      value,
      isPercent,
      scalingStat: scaling,
    }
  }
  const damageTypes = new Set([
    'talent-scaling',
    'flat-dmg-inc',
    'dmg-bonus',
    'independent-multi',
    'crit-rate',
    'crit-dmg',
    'res-shred',
    'def-shred',
    'def-ignore',
    'reaction-bonus',
  ])
  if (
    zh &&
    en &&
    zh.type !== en.type &&
    damageTypes.has(zh.type) &&
    damageTypes.has(en.type)
  ) {
    return {
      type: 'unknown',
      matchedTemplate: `${zh.name} != ${en.name}`,
      confidence: 'low',
      value,
      isPercent,
      scalingStat: scaling,
      conflict: true,
    }
  }
  return {
    type: primary.type,
    matchedTemplate: primary.name,
    // English-only classification is never high confidence: the whole point
    // of the ZH cross-check is that EN phrasing can blur bucket boundaries.
    confidence: zh ? primary.confidence : 'medium',
    value,
    isPercent,
    scalingStat: scaling,
  }
}

/**
 * Damage multiplier from DMG Bonus + independent multipliers, kept as
 * separate buckets. Regression anchor: (300% bonus, [150% independent])
 * must be 10, not 5.5.
 */
export function combinedDmgMultiplier(
  dmgBonusPercent: number,
  independentPercents: number[]
): number {
  return (
    (1 + dmgBonusPercent / 100) *
    independentPercents.reduce((acc, p) => acc * (1 + p / 100), 1)
  )
}
