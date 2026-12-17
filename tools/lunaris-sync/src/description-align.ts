export interface AlignedDescriptionClause {
  readonly textZh?: string
  readonly textEn?: string
  readonly alignment: 'matched' | 'zh-only' | 'en-only'
}

const MAX_GROUP_SIZE = 4

function stripMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{LINK#[^}]+\}/g, '')
    .replace(/\{\/LINK\}/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\r/g, '')
    .trim()
}

export function splitDescriptionClauses(text?: string): string[] {
  if (!text) return []
  return stripMarkup(text)
    .split(/(?<=[。！？；;])|\n+|(?<=\.)\s+(?=[A-Z·])/)
    .map((part) => part.trim())
    .filter(Boolean)
}

const semanticAnchors: {
  readonly id: string
  readonly zh: RegExp
  readonly en: RegExp
}[] = [
  { id: 'grand-accord', zh: /大合仪/, en: /\bGrand Accord\b/i },
  { id: 'accord', zh: /小合仪/, en: /(?<!Grand )\bAccord\b/i },
  { id: 'crit-rate', zh: /暴击率/, en: /CRIT Rate/i },
  { id: 'crit-dmg', zh: /暴击伤害/, en: /CRIT DMG/i },
  { id: 'dmg-bonus', zh: /伤害加成|伤害提升|伤害提高/, en: /DMG Bonus|DMG (?:dealt )?(?:is )?(?:increased|increases) by/i },
  { id: 'independent-multi', zh: /原本的?\s*[\d.]+%[^。；;]*伤害/, en: /(?:increased to|deal\w*)\s+[\d.]+%[^.]*original/i },
  { id: 'flat-dmg', zh: /伤害提高值|基础伤害/, en: /DMG is increased by [\d.]+% of/i },
  { id: 'talent-scaling', zh: /造成相当于|元素(?:战技|爆发)伤害\s*[:：]?\s*[\d.]+%/, en: /deals? [\d.]+% of .* as .*DMG/i },
  { id: 'res-shred', zh: /抗性降低/, en: /RES (?:is )?decreased/i },
  { id: 'def-shred', zh: /防御力降低/, en: /DEF (?:is )?decreased/i },
  { id: 'energy', zh: /元素能量/, en: /\bEnergy\b/i },
  { id: 'energy-recharge', zh: /元素充能效率/, en: /Energy Recharge/i },
  { id: 'shield', zh: /护盾|护盾强效/, en: /shield|Shield Strength/i },
  { id: 'skill', zh: /元素战技/, en: /Elemental Skill/i },
  { id: 'burst', zh: /元素爆发/, en: /Elemental Burst/i },
  { id: 'normal-attack', zh: /普通攻击/, en: /Normal Attack/i },
  { id: 'charged-attack', zh: /重击/, en: /Charged Attack/i },
  { id: 'plunging-attack', zh: /下落攻击/, en: /Plunging Attack/i },
  { id: 'stacks', zh: /叠加|层/, en: /stacks?/i },
  { id: 'atk', zh: /攻击力/, en: /\bATK\b/i },
  { id: 'hp', zh: /生命值/, en: /\b(?:Max )?HP\b/i },
  { id: 'liyue', zh: /璃月/, en: /Liyue/i },
  { id: 'radiant-yang', zh: /显阳/, en: /Radiant Yang/i },
  { id: 'profound-yin', zh: /洞阴/, en: /Profound Yin/i },
]

const conflictingBuckets = new Set([
  'crit-rate',
  'crit-dmg',
  'dmg-bonus',
  'independent-multi',
  'flat-dmg',
  'talent-scaling',
  'res-shred',
  'def-shred',
  'energy',
  'energy-recharge',
  'shield',
])

function anchors(text: string, lang: 'zh' | 'en'): Set<string> {
  return new Set(
    semanticAnchors
      .filter((anchor) => anchor[lang].test(text))
      .map((anchor) => anchor.id)
  )
}

function numberSignature(text: string): number[] {
  const arabic = (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((value) =>
    Number(value.replace(/,/g, ''))
  )
  const chinese = text.match(/(?:[一二两三四五六七八九]?十[一二三四五六七八九]?|两|[一二三四五六七八九])/g) ?? []
  const chineseValues = chinese.map((value) => {
    const digits: Record<string, number> = {
      一: 1,
      二: 2,
      两: 2,
      三: 3,
      四: 4,
      五: 5,
      六: 6,
      七: 7,
      八: 8,
      九: 9,
    }
    if (!value.includes('十')) return digits[value]
    const [tens = '', ones = ''] = value.split('十')
    return (tens ? digits[tens] : 1) * 10 + (ones ? digits[ones] : 0)
  })
  return [...arabic, ...chineseValues]
}

function hasLanguageOnlyTag(text: string, lang: 'zh' | 'en'): boolean {
  return lang === 'zh'
    ? /启玄存秘录|成为启玄|显阳与洞阴/.test(text)
    : /Secret Records of/i.test(text)
}

function scorePair(zh: string, en: string): number {
  if (hasLanguageOnlyTag(zh, 'zh') || hasLanguageOnlyTag(en, 'en')) return -Infinity

  const zhAnchors = anchors(zh, 'zh')
  const enAnchors = anchors(en, 'en')
  const commonAnchors = [...zhAnchors].filter((anchor) => enAnchors.has(anchor))
  const zhBuckets = [...zhAnchors].filter((anchor) => conflictingBuckets.has(anchor))
  const enBuckets = [...enAnchors].filter((anchor) => conflictingBuckets.has(anchor))
  if (
    zhBuckets.length > 0 &&
    enBuckets.length > 0 &&
    !zhBuckets.some((bucket) => enBuckets.includes(bucket))
  ) {
    return -Infinity
  }

  const zhNumbers = numberSignature(zh)
  const enNumbers = numberSignature(en)
  const unmatchedEnNumbers = [...enNumbers]
  let commonNumbers = 0
  for (const value of zhNumbers) {
    const index = unmatchedEnNumbers.indexOf(value)
    if (index < 0) continue
    commonNumbers++
    unmatchedEnNumbers.splice(index, 1)
  }
  const anchorCoverage =
    Math.max(zhAnchors.size, enAnchors.size) === 0
      ? 0
      : commonAnchors.length / Math.max(zhAnchors.size, enAnchors.size)
  const numberCoverage =
    Math.max(zhNumbers.length, enNumbers.length) === 0
      ? 0
      : commonNumbers / Math.max(zhNumbers.length, enNumbers.length)
  let score = anchorCoverage * 6 + numberCoverage * 6
  if (/^·/.test(zh.trim()) && /^·/.test(en.trim())) score += 0.5
  return score
}

function groupedText(clauses: readonly string[], start: number, size: number): string {
  return clauses.slice(start, start + size).join(' ')
}

interface PairCandidate {
  readonly zhStart: number
  readonly enStart: number
  readonly zhSize: number
  readonly enSize: number
  readonly score: number
}

/**
 * Aligns descriptions using bilingual mechanic labels, tags, and numeric
 * signatures. Small adjacent groups handle sentence splits/merges, while
 * global score ordering permits translated clauses to move within a block.
 */
export function alignDescriptionClauses(
  descriptionZh?: string,
  descriptionEn?: string
): AlignedDescriptionClause[] {
  const zh = splitDescriptionClauses(descriptionZh)
  const en = splitDescriptionClauses(descriptionEn)
  const candidates: PairCandidate[] = []

  for (let zhStart = 0; zhStart < zh.length; zhStart++) {
    for (let enStart = 0; enStart < en.length; enStart++) {
      for (let zhSize = 1; zhSize <= MAX_GROUP_SIZE && zhStart + zhSize <= zh.length; zhSize++) {
        for (let enSize = 1; enSize <= MAX_GROUP_SIZE && enStart + enSize <= en.length; enSize++) {
          const zhGroup = zh.slice(zhStart, zhStart + zhSize)
          const enGroup = en.slice(enStart, enStart + enSize)
          if (
            zhGroup.some((clause) => hasLanguageOnlyTag(clause, 'zh')) ||
            enGroup.some((clause) => hasLanguageOnlyTag(clause, 'en'))
          ) {
            continue
          }
          const score =
            scorePair(zhGroup.join(' '), enGroup.join(' ')) -
            (zhSize + enSize - 2) * 1.25
          if (score >= 3) {
            candidates.push({ zhStart, enStart, zhSize, enSize, score })
          }
        }
      }
    }
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      a.zhSize + a.enSize - (b.zhSize + b.enSize) ||
      a.zhStart - b.zhStart ||
      a.enStart - b.enStart
  )

  const usedZh = new Set<number>()
  const usedEn = new Set<number>()
  const aligned: { readonly order: number; readonly clause: AlignedDescriptionClause }[] = []
  for (const candidate of candidates) {
    const zhIndices = Array.from(
      { length: candidate.zhSize },
      (_, i) => candidate.zhStart + i
    )
    const enIndices = Array.from(
      { length: candidate.enSize },
      (_, i) => candidate.enStart + i
    )
    if (
      zhIndices.some((i) => usedZh.has(i)) ||
      enIndices.some((i) => usedEn.has(i))
    ) {
      continue
    }
    zhIndices.forEach((i) => usedZh.add(i))
    enIndices.forEach((i) => usedEn.add(i))
    aligned.push({
      order: candidate.zhStart,
      clause: {
        textZh: groupedText(zh, candidate.zhStart, candidate.zhSize),
        textEn: groupedText(en, candidate.enStart, candidate.enSize),
        alignment: 'matched',
      },
    })
  }

  zh.forEach((textZh, index) => {
    if (!usedZh.has(index)) {
      aligned.push({
        order: index,
        clause: { textZh, alignment: 'zh-only' },
      })
    }
  })
  en.forEach((textEn, index) => {
    if (!usedEn.has(index)) {
      aligned.push({
        order: index,
        clause: { textEn, alignment: 'en-only' },
      })
    }
  })

  return aligned
    .sort((a, b) => a.order - b.order || a.clause.alignment.localeCompare(b.clause.alignment))
    .map(({ clause }) => clause)
}

export function isReportableUnmatchedClause(clause: string): boolean {
  return /启玄存秘录|启玄·显阳|显阳与洞阴|Radiant Yang|Profound Yin|Secret Records/i.test(clause)
}
