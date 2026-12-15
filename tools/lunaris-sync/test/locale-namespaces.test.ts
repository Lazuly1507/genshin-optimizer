import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..')
const roots = [
  'libs/common/localization/assets/locales',
  'libs/gi/localization/assets/locales',
  'libs/gi/dm-localization/assets/locales',
  'libs/gi/silly-wisher-names/assets/locales',
]
const find = (lang: string, ns: string) =>
  roots
    .map((r) => join(root, r, lang, `${ns}.json`))
    .find((p) => existsSync(p))

// Namespaces the frontend loads via useTranslation/trans (char/weapon are
// per-entity file families, not single namespace files).
const namespaces = [
  'artifact',
  'artifactNames_gen',
  'build',
  'charNames_gen',
  'common',
  'documentation',
  'elementalResonance',
  'loadout',
  'material_gen',
  'page_character',
  'page_character_optimize',
  'page_home',
  'page_newTab',
  'page_optimize',
  'page_scanner',
  'page_team',
  'page_weapon',
  'settings',
  'sheet',
  'sheet_gen',
  'sillyWisher_charNames',
  'statKey_gen',
  'teams_gen',
  'tooltips_gen',
  'ui',
  'weaponNames_gen',
  'languages',
]

// Namespaces completed for vi/chs in this pass: full key + placeholder parity.
const completed = [
  'build',
  'common',
  'documentation',
  'loadout',
  'page_optimize',
  'page_team',
]

type Json = Record<string, unknown>
const flat = (d: Json, p = ''): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(d)) {
    const key = p ? `${p}.${k}` : k
    if (v && typeof v === 'object') Object.assign(out, flat(v as Json, key))
    else out[key] = String(v)
  }
  return out
}
const placeholders = (s: string) =>
  [...s.matchAll(/\{\{[^}]+\}\}|<\/?\d+\/?>/g)].map((m) => m[0]).sort()

describe('locale namespaces vi/chs', () => {
  it('every frontend namespace has a vi and chs file (no locale 404)', () => {
    for (const ns of namespaces)
      for (const lang of ['vi', 'chs'])
        expect(find(lang, ns), `${lang}/${ns}.json`).toBeTruthy()
  })

  for (const ns of completed) {
    it(`${ns}: vi/chs keys and placeholders match en`, () => {
      const en = flat(JSON.parse(readFileSync(find('en', ns)!, 'utf8')))
      for (const lang of ['vi', 'chs']) {
        const t = flat(JSON.parse(readFileSync(find(lang, ns)!, 'utf8')))
        expect(Object.keys(t).sort(), `${lang}/${ns} keys`).toEqual(
          Object.keys(en).sort()
        )
        for (const k of Object.keys(en))
          expect(placeholders(t[k]), `${lang}/${ns} ${k}`).toEqual(
            placeholders(en[k])
          )
      }
    })
  }

  it('vi team labels are Vietnamese, not English fallback', () => {
    const team = JSON.parse(readFileSync(find('vi', 'page_team')!, 'utf8'))
    expect(team.teamSettings.tab.team).toBe('Thiết Lập Đội')
    expect(team.teamComponents.teamBuffs).toBe('Buff Đội Nhận Được')
    const build = JSON.parse(readFileSync(find('vi', 'build')!, 'utf8'))
    expect(build.buildEqCard.name).toBe('Build Đang Trang Bị')
  })
})
