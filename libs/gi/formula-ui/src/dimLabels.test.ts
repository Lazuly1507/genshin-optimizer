import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DIM_LABEL_KEYS } from './dimLabels'
import { extraStatLabelKeys } from './tagLabel'

/** M1.6b: dim + extra stat labels are i18n, complete in vi/en/chs. */
const sheet = (l: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../localization/assets/locales/${l}/sheet.json`),
      'utf8'
    )
  ) as Record<string, Record<string, string>>

describe('dimLabel / extraStatLabel locales', () => {
  it('covers every dim and extra stat key in vi/en/chs', () => {
    for (const l of ['vi', 'en', 'chs']) {
      const s = sheet(l)
      expect(Object.keys(s.dimLabel!).sort(), l).toEqual(
        [...DIM_LABEL_KEYS].sort()
      )
      expect(Object.keys(s.extraStatLabel!).sort(), l).toEqual(
        [...extraStatLabelKeys].sort()
      )
      for (const v of [
        ...Object.values(s.dimLabel!),
        ...Object.values(s.extraStatLabel!),
      ])
        expect(v.trim()).toBeTruthy()
    }
  })
  it('vi/chs are not the English strings', () => {
    const en = sheet('en')
    for (const l of ['vi', 'chs'])
      for (const group of ['dimLabel', 'extraStatLabel'])
        for (const [k, v] of Object.entries(en[group]!))
          expect(sheet(l)[group]![k], `${l}:${group}.${k}`).not.toBe(v)
  })
})
