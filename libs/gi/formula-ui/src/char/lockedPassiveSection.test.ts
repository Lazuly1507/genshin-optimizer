import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { formulaCatalog } from '@genshin-optimizer/gi/formula'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isValidElement } from 'react'
import { describe, expect, it } from 'vitest'
import { groupJoinedRows } from '../catalogListing'
import { weaponCondI18nCandidates } from '../weapon/weaponCondI18n'
import { allTalentSheetElementKey } from './consts'
import { charTemplates, talentSheetElement } from './util'

/**
 * Beta 7.3.50 Enlightened roster whose Accord text is the 4th passive,
 * including the pure-beta Pingmo/Qingping (Chặng 7-3), whose kit is ungated
 * but whose Accord/Grand Accord text is still the `_gen` lockedPassive.
 */
const accordKeys = [
  'Chongyun',
  'Ganyu',
  'HuTao',
  'Keqing',
  'Pingmo',
  'Qingping',
  'Shenhe',
  'Xianyun',
  'Xiao',
  'Yanfei',
  'Yelan',
  'Zhongli',
] as const satisfies readonly CharacterKey[]

const props = (node: unknown) =>
  isValidElement(node)
    ? (node.props as { ns?: string; key18?: string })
    : undefined

describe('lockedPassive (Accord) sheet section', () => {
  it('orders after the utility passive and before constellations', () => {
    const keys = allTalentSheetElementKey as readonly string[]
    expect(keys.indexOf('lockedPassive')).toBe(keys.indexOf('passive3') + 1)
    expect(keys.indexOf('lockedPassive')).toBe(
      keys.indexOf('constellation1') - 1
    )
  })

  it.each(accordKeys)(
    '%s has a real icon and a _gen lockedPassive title/description',
    (key) => {
      const { img, title } = talentSheetElement(key, 'lockedPassive')
      expect(img, `${key} lockedPassive icon`).toBeTruthy()
      expect(props(title)).toMatchObject({
        ns: `char_${key}_gen`,
        key18: 'lockedPassive.name',
      })
      const element = charTemplates(key).talentTem('lockedPassive', [])
      expect(element.img).toBe(img)
      // talentTem prepends the _gen description, i.e. the full Accord /
      // Grand Accord text, so sheets must not repeat it as a text document.
      expect(element.documents).toHaveLength(1)
      expect(element.documents[0].type).toBe('text')
      expect(
        props((element.documents[0] as { text?: unknown }).text)
      ).toMatchObject({
        ns: `char_${key}_gen`,
        key18: 'lockedPassive.description',
      })
      for (const loc of ['en', 'vi', 'chs']) {
        const gen = JSON.parse(
          readFileSync(
            join(
              __dirname,
              `../../../dm-localization/assets/locales/${loc}/char_${key}_gen.json`
            ),
            'utf8'
          )
        )
        expect(gen.lockedPassive.name, `${loc} ${key} name`).toBeTruthy()
        expect(
          Object.keys(gen.lockedPassive.description).length,
          `${loc} ${key} description`
        ).toBeGreaterThan(0)
        // passive3 is the utility passive, never the Accord section.
        expect(gen.passive3.name).not.toBe(gen.lockedPassive.name)
      }
    }
  )

  it('routes category-less Accord hits to lockedPassive, keeps move categories', () => {
    const row = (sheet: string, name: string) => ({
      entry: (formulaCatalog as Record<string, Record<string, never>>)[sheet]![
        name
      ]!,
      reads: new Map(),
    })
    const { otherRows, categorySections } = groupJoinedRows([
      row('Chongyun', 'accord_coordinated_blade'),
      row('Zhongli', 'accord_empyrean_resonance'),
      row('Zhongli', 'accord_c6_splendorous_spear'),
      row('Ganyu', 'accord_bloom_codex'),
      row('Ganyu', 'burst_giant_icicle'),
      row('Xiao', 'accord_feathered_fight'),
    ] as never)
    expect(otherRows).toEqual([])
    const byCategory = Object.fromEntries(
      categorySections.map(({ category, rows }) => [
        category,
        rows.map((r) => r.entry.name),
      ])
    )
    // Only the category-less Zhongli hits route to lockedPassive. Chongyun's
    // coordinated blade is Skill DMG (`move: 'skill'`), so the optimizer
    // listing keeps it under Skill; his character sheet still shows it in
    // the lockedPassive section via an explicit fieldRef.
    expect(byCategory.lockedPassive).toEqual([
      'accord_empyrean_resonance',
      'accord_c6_splendorous_spear',
    ])
    expect(byCategory.skill).toEqual(['accord_coordinated_blade'])
    expect(byCategory.auto).toEqual([
      'accord_bloom_codex',
      'accord_feathered_fight',
    ])
    expect(byCategory.burst).toEqual(['burst_giant_icicle'])
  })
})

describe('beta polearm conditional labels', () => {
  it.each([
    ['BetaPoleCarpio', 'adeptalMelody', 'betaUi.melodyCond'],
    ['BetaPoleCarpio', 'adeptalCadence', 'betaUi.cadenceCond'],
    ['BetaPoleJiegui', 'geoContract', 'betaUi.contractCond'],
  ] as const)('%s %s maps to %s in en/vi/chs', (weapon, name, key) => {
    expect(weaponCondI18nCandidates(weapon, name)[0]).toEqual({
      ns: `weapon_${weapon}`,
      key,
    })
    for (const loc of ['en', 'vi', 'chs']) {
      const json = JSON.parse(
        readFileSync(
          join(
            __dirname,
            `../../../localization/assets/locales/${loc}/weapon_${weapon}.json`
          ),
          'utf8'
        )
      )
      expect(json.betaUi[key.split('.')[1]!], `${loc} ${weapon}`).toBeTruthy()
    }
  })
})
