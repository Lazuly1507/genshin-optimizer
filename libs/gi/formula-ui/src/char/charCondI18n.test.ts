import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { charCondI18nCandidates } from './charCondI18n'

describe('charCondI18nCandidates', () => {
  it('maps Kaeya CryoC1 to enemyAffected.cryo', () => {
    expect(charCondI18nCandidates('Kaeya', 'CryoC1')).toEqual(
      expect.arrayContaining([{ ns: 'sheet', key: 'enemyAffected.cryo' }])
    )
  })

  it('maps Amber C6 to char overlay key', () => {
    expect(charCondI18nCandidates('Amber', 'C6')).toEqual(
      expect.arrayContaining([{ ns: 'char_Amber', key: 'c6CondName' }])
    )
  })
})

// Hu Tao's A4 numbers themselves (old save 1 = low, 2 = mid; 44/33 with
// Beta 7.3.50 on, 33/0 official) are already oracled in the engine by
// `accordBeta6.spec.ts` ("HuTao SanguineRouge list keeps 1 = low"). This
// only covers the label layer that spec cannot see: the list title and
// each tier must resolve to a real localized string stating those same
// numbers, not the old `lessEqPercentHP` 60% title or a humanized
// `low`/`mid` badge.
describe('HuTao SanguineRouge list labels', () => {
  const locale = (loc: string) =>
    JSON.parse(
      readFileSync(
        join(
          __dirname,
          `../../../localization/assets/locales/${loc}/char_HuTao.json`
        ),
        'utf8'
      )
    ) as Record<string, unknown>

  const resolve = (json: Record<string, unknown>, key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) =>
          node && typeof node === 'object'
            ? (node as Record<string, unknown>)[part]
            : undefined,
        json
      )

  const expected: Record<string, Record<string, string>> = {
    en: {
      SanguineRouge: 'HP tier (Pyro DMG Bonus)',
      low: 'Beta 7.3.50: HP below 50%, Pyro DMG Bonus +44%; Official: HP ≤50%, +33%',
      mid: 'Only with Beta 7.3.50 on: HP ≤75%, Pyro DMG Bonus +33% (beta off: 0%)',
    },
    chs: {
      SanguineRouge: '生命值档位（火元素伤害加成）',
      low: 'Beta 7.3.50：生命值低于50%，火元素伤害加成+44%；正式版：生命值≤50%，+33%',
      mid: '仅在开启 Beta 7.3.50 时：生命值≤75%，火元素伤害加成+33%（关闭 Beta 时为0%）',
    },
    vi: {
      SanguineRouge: 'Mức HP (Tăng Sát Thương Nguyên Tố Hỏa)',
      low: 'Beta 7.3.50: HP dưới 50%, Tăng Sát Thương Nguyên Tố Hỏa +44%; Chính thức: HP ≤50%, +33%',
      mid: 'Chỉ khi bật Beta 7.3.50: HP ≤75%, Tăng Sát Thương Nguyên Tố Hỏa +33% (tắt beta: 0%)',
    },
  }

  it('maps the title and both tiers to Pando-only keys, with no 60% left', () => {
    const keys = {
      SanguineRouge: 'sanguineRouge.name',
      low: 'sanguineRouge.low',
      mid: 'sanguineRouge.mid',
    }
    for (const [name, key] of Object.entries(keys)) {
      const candidates = charCondI18nCandidates('HuTao', name)
      // First, so it wins over the generic name/condName/sheet fallbacks.
      expect(candidates[0]).toEqual({ ns: 'char_HuTao', key })
      expect(candidates.map((c) => c.key)).not.toContain('lessEqPercentHP')
      expect(
        candidates.flatMap((c) => Object.values(c.values ?? {}))
      ).not.toContain(60)
    }
  })

  it.each(
    Object.keys(expected)
  )('resolves real %s strings for the title and both tiers', (loc) => {
    const json = locale(loc)
    for (const [name, text] of Object.entries(expected[loc])) {
      const [first] = charCondI18nCandidates('HuTao', name)
      expect(resolve(json, first.key)).toBe(text)
      expect(text).not.toContain('60%')
    }
    // `CharCondListValue` probes `low`/`condLow` (and mid) in the char
    // namespace before the mapping, so nothing may shadow the tiers.
    for (const shadow of ['low', 'condLow', 'mid', 'condMid'])
      expect(json).not.toHaveProperty(shadow)
    // The WR sheet's own strings stay put and separate.
    expect(resolve(json, 'betaUi.p2LowCond')).toBeTypeOf('string')
    expect(resolve(json, 'betaUi.p2Cond')).toBeTypeOf('string')
  })
})
