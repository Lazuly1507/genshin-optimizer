import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Localization files live in the repo; this test guards the beta
// description integration (Pingmo/Qingping + beta-modified characters)
// against regressions like the old Alyosha-template copy.
const repoRoot = join(__dirname, '..', '..', '..')
const localeDir = join(
  repoRoot,
  'libs/gi/dm-localization/assets/locales'
)

function loadChar(lang: string, key: string) {
  const path = join(localeDir, lang, `char_${key}_gen.json`)
  expect(existsSync(path), `${lang}/char_${key}_gen.json exists`).toBe(true)
  return JSON.parse(readFileSync(path, 'utf8'))
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).join(' ')
  if (value && typeof value === 'object')
    return Object.values(value).map(textOf).join(' ')
  return ''
}

function numbersOf(value: unknown): string[] {
  return (textOf(value).match(/\d[\d.,]*/g) ?? [])
    .map((n) => n.replace(/,/g, '').replace(/\.+$/, '').replace(/\.0+$/, ''))
    // Small counts (1-3) are often words in Vietnamese ("một", "ba")
    // or digits from ZH 一/两; ignore them, keep real coefficients.
    .filter((n) => !['1', '2', '3'].includes(n))
    .sort()
}

const betaNew = ['Pingmo', 'Qingping']
const betaOld = [
  'Xiao',
  'Zhongli',
  'Chongyun',
  'Ganyu',
  'Keqing',
  'HuTao',
  'Yanfei',
  'Yelan',
  'Shenhe',
  'Xianyun',
]
const slots = [
  'auto',
  'skill',
  'burst',
  'passive1',
  'passive2',
  'passive3',
  'lockedPassive',
  'constellation1',
  'constellation2',
  'constellation3',
  'constellation4',
  'constellation5',
  'constellation6',
]

describe('beta character descriptions (en/chs/vi)', () => {
  it.each(betaNew)('%s has complete descriptions in en/chs/vi', (key) => {
    for (const lang of ['en', 'chs', 'vi']) {
      const loc = loadChar(lang, key)
      for (const slot of slots) {
        expect(loc[slot], `${lang} ${key} ${slot}`).toBeTruthy()
        expect(loc[slot].name, `${lang} ${key} ${slot}.name`).toBeTruthy()
        const desc =
          slot === 'auto' ? loc[slot].fields : loc[slot].description
        expect(
          textOf(desc).length,
          `${lang} ${key} ${slot} description`
        ).toBeGreaterThan(10)
      }
      // No Alyosha template text may survive in beta characters.
      const whole = textOf(loc)
      for (const marker of ['Alyosha', 'Tugarin', "Hunter's Mark", 'Fulgurite'])
        expect(whole, `${lang} ${key} contains ${marker}`).not.toContain(
          marker
        )
    }
  })

  it.each(betaNew)('%s vi numbers match en or chs numbers per slot', (key) => {
    // Vietnamese follows ZH where EN/ZH diverge, so numbers must match
    // at least one source language exactly.
    const en = loadChar('en', key)
    const chs = loadChar('chs', key)
    const vi = loadChar('vi', key)
    for (const slot of slots) {
      const desc = (loc: any) =>
        slot === 'auto' ? loc[slot].fields : loc[slot].description
      const viNums = numbersOf(desc(vi))
      const matches =
        JSON.stringify(viNums) === JSON.stringify(numbersOf(desc(en))) ||
        JSON.stringify(viNums) === JSON.stringify(numbersOf(desc(chs)))
      expect(matches, `${key} ${slot} numbers ${viNums}`).toBe(true)
    }
  })

  it('vi charNames contains Pingmo and Qingping', () => {
    const names = JSON.parse(
      readFileSync(join(localeDir, 'vi', 'charNames_gen.json'), 'utf8')
    )
    expect(names.Pingmo).toBeTruthy()
    expect(names.Qingping).toBeTruthy()
  })

  it.each(betaOld)(
    '%s has lockedPassive in en/chs/vi and betaDescription parity',
    (key) => {
      const en = loadChar('en', key)
      const chs = loadChar('chs', key)
      const vi = loadChar('vi', key)
      for (const [lang, loc] of [
        ['en', en],
        ['chs', chs],
        ['vi', vi],
      ] as const) {
        expect(loc.lockedPassive?.name, `${lang} ${key} lockedPassive`).toBeTruthy()
        expect(
          textOf(loc.lockedPassive?.description).length,
          `${lang} ${key} lockedPassive description`
        ).toBeGreaterThan(50)
      }
      // Every slot with an en betaDescription must have chs + vi counterparts.
      for (const slot of slots) {
        if (en[slot]?.betaDescription) {
          expect(chs[slot]?.betaDescription, `chs ${key} ${slot}`).toBeTruthy()
          expect(vi[slot]?.betaDescription, `vi ${key} ${slot}`).toBeTruthy()
          const viNums = numbersOf(vi[slot].betaDescription)
          const matches =
            JSON.stringify(viNums) ===
              JSON.stringify(numbersOf(en[slot].betaDescription)) ||
            JSON.stringify(viNums) ===
              JSON.stringify(numbersOf(chs[slot].betaDescription))
          expect(matches, `vi ${key} ${slot} beta numbers ${viNums}`).toBe(
            true
          )
        }
        if (en[slot]?.betaFields) {
          expect(chs[slot]?.betaFields, `chs ${key} ${slot} betaFields`).toBeTruthy()
          expect(vi[slot]?.betaFields, `vi ${key} ${slot} betaFields`).toBeTruthy()
        }
      }
    }
  )
})
