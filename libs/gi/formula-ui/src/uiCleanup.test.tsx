import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { formulas } from '@genshin-optimizer/gi/formula'
import { render } from '@testing-library/react'
import { createInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { charCondI18nCandidates } from './char/charCondI18n'
import { TagDisplay } from './components/TagDisplay'
import { CatalogListingTitle } from './components/TagLabel'
import { tagPlainDisplayTitle } from './tagPlainDisplayTitle'

const locale = (lang: string, ns: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../localization/assets/locales/${lang}/${ns}.json`),
      'utf8'
    )
  )

// Own instance: `gi/i18n` initializes the shared one with an http
// backend through the component imports above, which races a test that
// changes its language.
const i18n = createInstance()
const gen = (ns: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../dm-localization/assets/locales/vi/${ns}.json`),
      'utf8'
    )
  )
const wrap = (node: ReactNode) =>
  render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'vi',
    fallbackLng: 'en',
    ns: ['sheet', 'char_Sandrone_gen', 'char_Ineffa_gen'],
    resources: {
      vi: {
        sheet: locale('vi', 'sheet'),
        char_Sandrone_gen: gen('char_Sandrone_gen'),
        char_Ineffa_gen: gen('char_Ineffa_gen'),
      },
      en: { sheet: locale('en', 'sheet') },
    },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
})

describe('sheet titles are React nodes, never stringified', () => {
  it('no formula-ui source interpolates a Translate helper into a string', () => {
    // Nine sheets built their Normal Attack titles as
    // `${ct.chg(...)} (1)`, stringifying the <Translate> element to
    // "[object Object] (1)" on screen. The suffix belongs in `subtitle`.
    const root = join(__dirname)
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walk(join(dir, e.name))
          : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)
            ? [join(dir, e.name)]
            : []
      )
    const bad: string[] = []
    for (const file of walk(root)) {
      const src = readFileSync(file, 'utf8')
      if (/\$\{[^}]*(?:\.chg|\.ch\(|\bstg\(|\bst\(|statLabel\()/.test(src))
        bad.push(file)
    }
    expect(bad).toEqual([])
  })

  it('split hits keep their (1)/(2) suffix outside the sheet too', () => {
    // Sandrone's two Prism Shots and Ineffa's split 3-hit: the sidebar /
    // tooltip path (TagDisplay) used to drop `subtitle` entirely.
    for (const [tag, suffix] of [
      [formulas.Sandrone.skill_prismDmg1.tag, '(1)'],
      [formulas.Sandrone.skill_prismDmg2.tag, '(2)'],
      [formulas.Ineffa.normal_2.tag, '(1)'],
      [formulas.Ineffa.normal_3.tag, '(2)'],
    ] as const) {
      const { container } = wrap(<TagDisplay tag={tag} />)
      expect(container.textContent).not.toContain('[object Object]')
      expect(container.textContent).toContain(suffix)
      expect(tagPlainDisplayTitle(tag)).toContain(suffix)
    }
  })
})

describe('unauthored catalog listings localize', () => {
  it('renders sheet.listingLabel, not the English fallback string', () => {
    const skill = wrap(<CatalogListingTitle name="skill" />)
    expect(skill.container.textContent).toBe('Kỹ Năng Nguyên Tố')
    const hit = wrap(<CatalogListingTitle name="normal_0" />)
    expect(hit.container.textContent).toBe('Đòn 1')
    const cd = wrap(<CatalogListingTitle name="burst_cd" />)
    expect(cd.container.textContent).toBe('Thời gian hồi')
    // No i18n pattern: the humanized English name is still the last resort.
    const custom = wrap(<CatalogListingTitle name="burst_blossom" />)
    expect(custom.container.textContent).toBe('Burst Blossom')
  })
})

describe('Stellar conditional labels', () => {
  it('maps Odette/Sandrone controls and the Radiance picker', () => {
    const first = (key: 'Odette' | 'Sandrone', name: string) =>
      charCondI18nCandidates(key, name)[0]
    expect(first('Odette', 'burst')).toEqual({
      ns: 'sheet',
      key: 'afterUse.burst',
    })
    expect(first('Odette', 'a1TeamSplendor')?.key).toBe('a1Cond')
    expect(first('Odette', 'c2NearOpponent')?.key).toBe('c2Cond')
    expect(first('Sandrone', 'c2Stacks')?.key).toBe('c2Cond')
    for (const name of ['a0StellarRadiance', 'a0StellarRadianceSc'])
      expect(
        charCondI18nCandidates('Odette', name).map((c) => c.key)
      ).toContain('elementalReaction.stellar.radiance')
    for (const [name, key] of [
      ['sc', 'elementalReaction.stellar.radianceSc'],
      ['ss', 'elementalReaction.stellar.radianceSs'],
    ])
      expect(
        charCondI18nCandidates('Odette', name).map((c) => c.key)
      ).toContain(key)
  })

  it('Odette/Sandrone char labels exist in vi/en/chs with the same keys', () => {
    for (const ns of ['char_Odette', 'char_Sandrone']) {
      const en = Object.keys(locale('en', ns)).sort()
      for (const lang of ['vi', 'chs']) {
        const d = locale(lang, ns)
        expect(Object.keys(d).sort(), `${lang}/${ns}`).toEqual(en)
        expect(Object.values(d).every(Boolean)).toBe(true)
      }
    }
    // Official _gen hit names, not invented ones.
    expect(locale('vi', 'char_Odette').codaStellarconductDmg).toContain(
      'Đoạn Kết Ánh Bình Minh'
    )
    expect(locale('vi', 'char_Sandrone').c6Dmg).toContain('Chùm Tia Ngưng Tụ')
    for (const lang of ['en', 'vi', 'chs']) {
      const stellar = locale(lang, 'sheet').elementalReaction.stellar
      expect(stellar.radianceSc).toBeTruthy()
      expect(stellar.radianceSs).toBeTruthy()
    }
  })
})
