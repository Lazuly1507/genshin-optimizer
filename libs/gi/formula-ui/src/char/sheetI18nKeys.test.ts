import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findRawI18nKeys } from '../rawI18nKeys'
import { humanizeCharCondName } from './charCondI18n'

/**
 * M1.5a: the static CI i18n gate cannot see dynamic `char_*` namespaces,
 * so invented sheet keys (`ct.ch('c6_normal_dmgInc')`,
 * `ct.chg('constellation6.skillParams.0')`) rendered verbatim on screen
 * for 99 fields (plus 6 empty Traveler passive3 sections) across 41 sheets. This scans every character sheet
 * source and proves each literal `ct.ch/ct.chg/st/stg/statLabel` key, each
 * `talentTem` section name/description, and each template-key prefix
 * exists in the en locales (en is the i18next fallback, so a key present
 * there can never render raw in any language).
 *
 * Run: `npx nx test gi-formula-ui --testFile=src/char/sheetI18nKeys.test.ts`
 * (also part of the normal `gi-formula-ui` test target / CI).
 */
const sheetsDir = join(__dirname, 'sheets')
const localeRoots = [
  join(__dirname, '../../../localization/assets/locales/en'),
  join(__dirname, '../../../dm-localization/assets/locales/en'),
]

const localeCache = new Map<string, unknown>()
function locale(ns: string): unknown {
  if (!localeCache.has(ns)) {
    const path = localeRoots
      .map((root) => join(root, `${ns}.json`))
      .find((p) => existsSync(p))
    localeCache.set(ns, path ? JSON.parse(readFileSync(path, 'utf8')) : null)
  }
  return localeCache.get(ns)
}

function hasKey(ns: string, key: string): boolean {
  let node = locale(ns)
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object' || !(part in node)) return false
    node = (node as Record<string, unknown>)[part]
  }
  return node !== undefined
}

function sheetProblems(file: string, src: string): string[] {
  const problems: string[] = []
  const keyMatch = /const (?:key|sheetKey)(?::[^=]+)? = '([^']+)'/.exec(src)
  if (!keyMatch) return [`${file}: no character key found`]
  const key = keyMatch[1]
  // `trans()` in ../util.tsx: Somnia has no `_gen` namespace.
  const nsOf = (fn: string) =>
    ({
      'ct.chg': key === 'Somnia' ? `char_${key}` : `char_${key}_gen`,
      'ct.ch': `char_${key}`,
      stg: 'sheet_gen',
      st: 'sheet',
      statLabel: 'statKey_gen',
    })[fn] as string

  for (const m of src.matchAll(
    /\b(ct\.chg|ct\.ch|stg|st|statLabel)\(\s*(['`])([^'`]+)\2/g
  )) {
    const [, fn, , raw] = m
    const ns = nsOf(fn)
    if (raw.includes('${')) {
      // Template key (`auto.skillParams.${i}`): the static prefix must be
      // a real locale object; indices themselves are data-driven.
      const prefix = raw.slice(0, raw.indexOf('${')).replace(/\.$/, '')
      if (prefix && !hasKey(ns, prefix))
        problems.push(`${file}: ${ns}:${raw} (missing prefix ${prefix})`)
    } else if (!hasKey(ns, raw)) {
      problems.push(`${file}: ${ns}:${raw}`)
    }
  }

  // `talentTem('constellation6')` renders `<section>.name` and, except for
  // `auto`, `<section>.description` from the `_gen` namespace.
  for (const m of src.matchAll(/talentTem\('([^']+)'/g)) {
    const section = m[1]
    const ns = nsOf('ct.chg')
    if (!hasKey(ns, `${section}.name`))
      problems.push(`${file}: ${ns}:${section}.name`)
    if (section !== 'auto' && !hasKey(ns, `${section}.description`))
      problems.push(`${file}: ${ns}:${section}.description`)
  }
  return problems
}

describe('character sheet i18n keys', () => {
  it('every literal key in every sheet exists in the en locales', () => {
    const files = readdirSync(sheetsDir).filter((f) => f.endsWith('.tsx'))
    expect(files.length).toBeGreaterThan(100)
    const problems = files.flatMap((file) =>
      sheetProblems(file, readFileSync(join(sheetsDir, file), 'utf8'))
    )
    expect(problems).toEqual([])
  })

  it('negative: invented keys like the M1.5a Furina ones are caught', () => {
    const problems = sheetProblems(
      'Furina.tsx',
      `
      const key: CharacterKey = 'Furina'
      const a = ct.ch('c6_normal_dmgInc')
      const b = ct.chg('constellation6.skillParams.0')
      const c = st('dmgInc.burst')
      const d = statLabel('not_a_stat')
      const e = ct.talentTem('constellation9')
      const ok = statLabel('normal_dmgInc')
      `
    )
    expect(problems).toEqual([
      'Furina.tsx: char_Furina:c6_normal_dmgInc',
      'Furina.tsx: char_Furina_gen:constellation6.skillParams.0',
      'Furina.tsx: sheet:dmgInc.burst',
      'Furina.tsx: statKey_gen:not_a_stat',
      'Furina.tsx: char_Furina_gen:constellation9.name',
      'Furina.tsx: char_Furina_gen:constellation9.description',
    ])
  })
})

describe('findRawI18nKeys (rendered/DOM text)', () => {
  it('negative: catches the exact strings seen on screen', () => {
    expect(
      findRawI18nKeys(
        'char_Furina:c6_normal_dmgInc 954.62\n' +
          'char_Furina_gen:constellation6.skillParams.0\n' +
          'sheet:dmgInc.burst talent.skill.name'
      )
    ).toEqual(
      expect.arrayContaining([
        'char_Furina:c6_normal_dmgInc',
        'char_Furina_gen:constellation6.skillParams.0',
        'skillParams.0',
        'sheet:dmgInc.burst',
        'talent.skill.name',
      ])
    )
  })

  it('clean localized text passes', () => {
    expect(
      findRawI18nKeys(
        'Sát thương cộng thêm Tấn Công Thường 954.62 CD 15s C6 ' +
          'Tinh Thông Nguyên Tố 18.65 Tinh Luyện 4 0 Build'
      )
    ).toEqual([])
  })
})

describe('humanizeCharCondName shorthands', () => {
  it('keeps C1-C6 / A1 / A4 compact instead of "c 6"', () => {
    expect(humanizeCharCondName('c6')).toBe('C6')
    expect(humanizeCharCondName('c1')).toBe('C1')
    expect(humanizeCharCondName('a4')).toBe('A4')
    expect(humanizeCharCondName('c2Overstack')).toBe('C2 Overstack')
    expect(humanizeCharCondName('burstFanfare')).toBe('burst Fanfare')
    expect(humanizeCharCondName('charged')).toBe('charged')
  })
})
