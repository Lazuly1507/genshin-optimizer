import {
  isMultiTagField,
  isTagField,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey, WeaponKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { theme } from '@genshin-optimizer/gi/theme'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'
import { createInstance } from 'i18next'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isValidElement, type ReactNode } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { WeaponCondName } from '../weapon/weaponCondLabel'
import { CharCondListValue, CharCondName } from './charCondLabel'
import { humanizeCharCondName } from './charCondI18n'
import { collectConditionalNames, collectFieldRefs } from './charUiAudit'
import { uiSheets } from './sheets'

/**
 * Chặng 7-2 label oracle. `charUiSheets.test.ts` proves every conditional has
 * a document, but a document whose label falls through to
 * `humanizeCharCondName` still passes it — that is exactly how Ganyu's and
 * Xiao's pre-existing conds shipped as "A 4" / "in Burst". So this renders
 * the real `CharCondName` / `CharCondListValue` / `WeaponCondName`
 * components (candidate order, `i18n.exists` probing, list-value shadowing,
 * the `sheet_gen` element branch and `Translate` interpolation all included)
 * against the real locale files, and requires the rendered text to be the
 * intended string, not merely some non-empty string.
 *
 * Scope is the 56 Beta 7.3.50 character conditionals (41 from Chặng 7-2 plus
 * pure-beta Pingmo's 8 and Qingping's 7 from Chặng 7-3), the 3 beta polearm
 * ticks, their list values, the 9 pre-existing Ganyu/Xiao conds mapped in
 * 7-2, and every Pingmo/Qingping formula label (23 + 18 nodes, taken in
 * reverse from the engine, so a node with no field or a field whose title
 * key is missing in a locale fails here). Xianyun's pre-existing `a1Stacks` /
 * `a4HasStacks` / `c2AfterSkill` / `c6SkyladderUses` are NOT guarded: they
 * still humanize, and fixing them needs new strings (`c2AfterSkill` has no
 * key in any locale, and chs `char_Xianyun` has none of `a1Cond` / `a4Cond` /
 * `c6Cond`), so it is a separate decision, not a mapping.
 */

const LOCALES = ['en', 'vi', 'chs'] as const

/** [character, conditional, namespace, key] — the label that must win. */
const BETA_CONDS = [
  ['Ganyu', 'iceLotusNearby', 'char_Ganyu', 'betaUi.iceLotusCond'],
  ['Ganyu', 'codexConsumed', 'char_Ganyu', 'betaUi.codexCond'],
  ['Ganyu', 'burstRampStacks', 'char_Ganyu', 'betaUi.burstRampCond'],
  ['Ganyu', 'c1EnemyInBurstField', 'char_Ganyu', 'betaUi.c1EnemyFieldCond'],
  ['Ganyu', 'c2Discernment', 'char_Ganyu', 'betaUi.c2Cond'],
  ['Ganyu', 'c6FirstArrow', 'char_Ganyu', 'betaUi.c6Cond'],
  ['Ganyu', 'grandAccordActive', 'char_Ganyu', 'beta.grandAccordName'],
  ['Xiao', 'accordFeatheredFight', 'char_Xiao', 'betaUi.featheredFightCond'],
  ['Xiao', 'c2DamageTaken', 'char_Xiao', 'betaUi.c2DamageTakenPandoCond'],
  ['HuTao', 'umbraStacks', 'char_HuTao', 'betaUi.umbraPandoCond'],
  ['HuTao', 'bloodBlossomHit', 'char_HuTao', 'betaUi.bloodBlossomPandoCond'],
  ['HuTao', 'burstSingleTarget', 'char_HuTao', 'betaUi.burstSingleTargetCond'],
  ['HuTao', 'grandAccordActive', 'char_HuTao', 'beta.grandAccordName'],
  ['Chongyun', 'accordC6', 'char_Chongyun', 'betaUi.c6Cond'],
  ['Chongyun', 'grandAccord', 'char_Chongyun', 'beta.grandAccordName'],
  ['Yanfei', 'sealedVerdict', 'char_Yanfei', 'betaUi.sealedVerdictCond'],
  [
    'Yanfei',
    'accordSealsConsumed',
    'char_Yanfei',
    'betaUi.c6SealsConsumedCond',
  ],
  ['Yanfei', 'grandAccordActive', 'char_Yanfei', 'beta.grandAccordName'],
  [
    'Yelan',
    'breakthroughConsumed',
    'char_Yelan',
    'betaUi.breakthroughConsumedCond',
  ],
  ['Yelan', 'c1AfterSkillHit', 'char_Yelan', 'betaUi.c1Cond'],
  ['Yelan', 'c2AccordStacks', 'char_Yelan', 'betaUi.c2AccordHitsCond'],
  ['Yelan', 'grandAccordActive', 'char_Yelan', 'beta.grandAccordName'],
  ['Zhongli', 'lithicUnity', 'char_Zhongli', 'betaUi.lithicUnityCond'],
  [
    'Zhongli',
    'empyrean_resonance_icd',
    'char_Zhongli',
    'betaUi.empyreanResonanceCond',
  ],
  ['Zhongli', 'c1_two_steles', 'char_Zhongli', 'betaUi.c1StelePairCond'],
  ['Zhongli', 'jade_shielded', 'char_Zhongli', 'betaUi.jadeShieldedCond'],
  ['Zhongli', 'c4AfterBurst', 'char_Zhongli', 'betaUi.c4Cond'],
  [
    'Zhongli',
    'splendorous_heavens',
    'char_Zhongli',
    'betaUi.splendorousHeavensCond',
  ],
  ['Zhongli', 'grandAccordActive', 'char_Zhongli', 'beta.grandAccordName'],
  ['Keqing', 'thunderbranded', 'char_Keqing', 'betaUi.thunderbrandedCond'],
  ['Keqing', 'c1ThunderbrandBuff', 'char_Keqing', 'betaUi.c1Cond'],
  ['Keqing', 'c4MarkedHit', 'char_Keqing', 'betaUi.c4MarkedHitCond'],
  ['Keqing', 'grandAccordActive', 'char_Keqing', 'beta.grandAccordName'],
  ['Shenhe', 'shenhe_skill_variant', 'char_Shenhe', 'betaUi.c2AccordCond'],
  [
    'Shenhe',
    'c6_quill_triggered',
    'char_Shenhe',
    'betaUi.c6QuillTriggeredCond',
  ],
  ['Shenhe', 'c6_quill_window', 'char_Shenhe', 'betaUi.c6QuillWindowCond'],
  ['Shenhe', 'grand_accord_active', 'char_Shenhe', 'beta.grandAccordName'],
  ['Xianyun', 'c2AccordAtk', 'char_Xianyun', 'betaUi.c2AccordAtkCond'],
  ['Xianyun', 'c6DefShred', 'char_Xianyun', 'betaUi.c6DefShredCond'],
  ['Xianyun', 'activeElement', 'char_Xianyun', 'betaUi.activeElementCond'],
  ['Xianyun', 'grandAccordActive', 'char_Xianyun', 'beta.grandAccordName'],
  // Chặng 7-3 pure-beta characters: every engine conditional they have.
  ['Pingmo', 'cleansing', 'char_Pingmo', 'betaUi.cleansingPandoCond'],
  ['Pingmo', 'offField', 'char_Pingmo', 'betaUi.offFieldPandoCond'],
  ['Pingmo', 'panorama', 'char_Pingmo', 'betaUi.panoramaPandoCond'],
  ['Pingmo', 'c1VistaStacks', 'char_Pingmo', 'betaUi.c1VistaPandoCond'],
  ['Pingmo', 'c4Vista', 'char_Pingmo', 'betaUi.c4Cond'],
  ['Pingmo', 'c6CleansingCrit', 'char_Pingmo', 'betaUi.c6CritPandoCond'],
  ['Pingmo', 'c6AfterBurst', 'char_Pingmo', 'betaUi.c6BurstPandoCond'],
  ['Pingmo', 'grandAccordActive', 'char_Pingmo', 'beta.grandAccordName'],
  ['Qingping', 'a1CritStacks', 'char_Qingping', 'betaUi.a1CritPandoCond'],
  ['Qingping', 'a1DmgStacks', 'char_Qingping', 'betaUi.a1DmgPandoCond'],
  ['Qingping', 'a1ErStacks', 'char_Qingping', 'betaUi.a1ErPandoCond'],
  ['Qingping', 'a4Capture', 'char_Qingping', 'betaUi.a4CapturePandoCond'],
  ['Qingping', 'blackStone', 'char_Qingping', 'betaUi.blackStonePandoCond'],
  ['Qingping', 'c2Stacks', 'char_Qingping', 'betaUi.c2PandoCond'],
  ['Qingping', 'grandAccordActive', 'char_Qingping', 'beta.grandAccordName'],
] as const satisfies readonly (readonly [
  CharacterKey,
  string,
  string,
  string,
])[]

/** Pre-existing conds mapped in 7-2; `values` only where the string interpolates. */
const OLD_CONDS = [
  ['Ganyu', 'A1', 'char_Ganyu', 'a1.condName', undefined],
  ['Ganyu', 'A4', 'char_Ganyu', 'betaUi.a4FieldCond', undefined],
  ['Ganyu', 'C1', 'char_Ganyu', 'c1.condName', undefined],
  ['Ganyu', 'C4', 'char_Ganyu', 'betaUi.c4StacksCond', undefined],
  ['Xiao', 'inBurst', 'char_Xiao', 'burst.inBurst', undefined],
  ['Xiao', 'a1BurstStack', 'char_Xiao', 'burst.stack', undefined],
  ['Xiao', 'a4SkillStack', 'char_Xiao', 'skillStack', undefined],
  ['Xiao', 'offField', 'char_Xiao', 'betaUi.offFieldPandoCond', undefined],
  ['Xiao', 'c4BelowHP', 'sheet', 'lessPercentHP', { percent: 50 }],
] as const satisfies readonly (readonly [
  CharacterKey,
  string,
  string,
  string,
  Record<string, number> | undefined,
])[]

const WEAPON_CONDS = [
  [
    'BetaPoleCarpio',
    'adeptalMelody',
    'weapon_BetaPoleCarpio',
    'betaUi.melodyCond',
  ],
  [
    'BetaPoleCarpio',
    'adeptalCadence',
    'weapon_BetaPoleCarpio',
    'betaUi.cadenceCond',
  ],
  [
    'BetaPoleJiegui',
    'geoContract',
    'weapon_BetaPoleJiegui',
    'betaUi.contractCond',
  ],
] as const satisfies readonly (readonly [WeaponKey, string, string, string])[]

/** Every locale key 7-2 and 7-3 added, field/note strings included. */
const NEW_KEYS: Record<string, string[]> = {
  char_Ganyu: [
    'betaUi.a4EnlightenedNoteText',
    'betaUi.a4FieldCond',
    'betaUi.bloomSoloPandoField',
    'betaUi.burstBetaNoteText',
    'betaUi.burstRampCond',
    'betaUi.c1EnemyFieldCond',
    'betaUi.c4StacksCond',
    'betaUi.codexCond',
    'betaUi.giantIciclePandoField',
    'betaUi.iceLotusCond',
  ],
  char_HuTao: [
    'betaUi.bloodBlossomPandoCond',
    'betaUi.burstSingleTargetCond',
    'betaUi.c1DmgNoteText',
    'betaUi.c4BurstNoteText',
    'betaUi.umbraPandoCond',
  ],
  char_Keqing: ['betaUi.c4MarkedHitCond', 'betaUi.thunderbrandedCond'],
  char_Pingmo: [
    'betaUi.a1PandoNoteText',
    'betaUi.accordPandoNoteText',
    'betaUi.burstLotusField',
    'betaUi.burstPavilionField',
    'betaUi.burstTreeField',
    'betaUi.burstTreeIntervalField',
    'betaUi.c1PandoNoteText',
    'betaUi.c1VistaPandoCond',
    'betaUi.c6BurstPandoCond',
    'betaUi.c6CritPandoCond',
    'betaUi.cleansingOffFieldField',
    'betaUi.cleansingOnFieldField',
    'betaUi.cleansingPandoCond',
    'betaUi.offFieldPandoCond',
    'betaUi.panoramaPandoCond',
  ],
  char_Qingping: [
    'betaUi.a1CritPandoCond',
    'betaUi.a1DmgPandoCond',
    'betaUi.a1ErPandoCond',
    'betaUi.a1NoteText',
    'betaUi.a4CaptureNoteText',
    'betaUi.a4CapturePandoCond',
    'betaUi.accordGrandNoteText',
    'betaUi.blackStonePandoCond',
    'betaUi.burstNoteText',
    'betaUi.c2NoteText',
    'betaUi.c2PandoCond',
    'betaUi.captureNoteText',
    'betaUi.capturePandoField',
  ],
  char_Shenhe: [
    'betaUi.c2AccordCond',
    'betaUi.c2AccordHold',
    'betaUi.c2AccordTap',
    'betaUi.c6QuillTriggeredCond',
    'betaUi.c6QuillWindowCond',
  ],
  char_Xianyun: [
    'betaUi.activeElementCond',
    'betaUi.c2AccordAtkCond',
    'betaUi.c6DefShredCond',
  ],
  char_Xiao: [
    'betaUi.c1EnergyPandoText',
    'betaUi.c2DamageTakenPandoCond',
    'betaUi.c6FeatheredTotalField',
    'betaUi.featheredFightCond',
    'betaUi.featheredFightPandoField',
    'betaUi.offFieldPandoCond',
  ],
  char_Yanfei: ['betaUi.c6SealsConsumedCond', 'betaUi.sealedVerdictCond'],
  char_Yelan: ['betaUi.breakthroughConsumedCond', 'betaUi.c2AccordHitsCond'],
  char_Zhongli: [
    'betaUi.c1StelePairCond',
    'betaUi.empyreanResonanceCond',
    'betaUi.jadeShieldedCond',
    'betaUi.lithicUnityCond',
    'betaUi.splendorousHeavensCond',
  ],
}

const ACCORD_ROSTER = [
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

/**
 * The 10 Beta 7.3.50 damage formulas added to pre-existing characters that
 * need a sheet field. Pingmo/Qingping are not listed node by node here:
 * `PURE_BETA` below takes their whole engine formula set in reverse.
 */
const BETA_FIELDS = [
  ['Chongyun', 'accord_coordinated_blade'],
  ['Ganyu', 'burst_giant_icicle'],
  ['Ganyu', 'accord_bloom_single_cryo'],
  ['Ganyu', 'accord_bloom_codex'],
  ['Keqing', 'accord_sublime_starslash'],
  ['Xiao', 'accord_feathered_fight'],
  ['Xiao', 'accord_c6_feathered_fight'],
  ['Yelan', 'accord_exquisite_barb'],
  ['Zhongli', 'accord_empyrean_resonance'],
  ['Zhongli', 'accord_c6_splendorous_spear'],
] as const satisfies readonly (readonly [CharacterKey, string])[]

/** Chặng 7-3 pure-beta characters: [character, engine formulas, conds]. */
const PURE_BETA = [
  ['Pingmo', 23, 8],
  ['Qingping', 18, 7],
] as const satisfies readonly (readonly [CharacterKey, number, number])[]

const NAMESPACES = [
  'sheet',
  'sheet_gen',
  'ui',
  'weapon_BetaPoleCarpio',
  'weapon_BetaPoleJiegui',
  ...ACCORD_ROSTER.map((key) => `char_${key}`),
  // Pingmo/Qingping field titles also read `_gen` skillParams.
  ...PURE_BETA.map(([key]) => `char_${key}_gen`),
]

function localeFile(loc: string, ns: string): Record<string, unknown> {
  // `_gen` namespaces live in dm-localization, authored ones in localization.
  for (const lib of ['localization', 'dm-localization']) {
    const path = join(
      __dirname,
      `../../../${lib}/assets/locales/${loc}/${ns}.json`
    )
    if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'))
  }
  throw new Error(`no locale file for ${loc}/${ns}`)
}

const bundles = Object.fromEntries(
  LOCALES.map((loc) => [
    loc,
    Object.fromEntries(NAMESPACES.map((ns) => [ns, localeFile(loc, ns)])),
  ])
) as Record<string, Record<string, Record<string, unknown>>>

function lookup(loc: string, ns: string, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined,
      bundles[loc]![ns]
    )
}

/** What the locale string must look like once rendered: tags gone, values in. */
function renderedText(
  loc: string,
  ns: string,
  key: string,
  values?: Record<string, string | number>
): string {
  const raw = lookup(loc, ns, key)
  expect(raw, `${loc} ${ns}:${key}`).toBeTypeOf('string')
  return (raw as string)
    .replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      expect(values, `${loc} ${ns}:${key} placeholder ${name}`).toHaveProperty(
        name
      )
      return String(values![name])
    })
    .replace(/<\/?[A-Za-z][^>]*>/g, '')
}

async function renderIn(loc: string, children: ReactNode) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: loc,
    fallbackLng: false,
    ns: NAMESPACES,
    defaultNS: 'sheet',
    resources: { [loc]: bundles[loc] },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
  return render(
    <ThemeProvider theme={theme}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </ThemeProvider>
  )
}

/** Renders labelled rows in one pass and returns their text by id. */
async function renderRows(loc: string, rows: [string, ReactNode][]) {
  const { container } = await renderIn(
    loc,
    <>
      {rows.map(([id, node]) => (
        <div key={id} data-row={id}>
          {node}
        </div>
      ))}
    </>
  )
  return Object.fromEntries(
    [...container.querySelectorAll('[data-row]')].map((el) => [
      el.getAttribute('data-row')!,
      el.textContent ?? '',
    ])
  )
}

function expectRealLabel(
  text: string,
  name: string,
  expected: string,
  where: string
) {
  expect(text.trim(), `${where} empty`).not.toBe('')
  expect(text, `${where} humanized`).not.toBe(humanizeCharCondName(name))
  expect(text, `${where} raw name`).not.toBe(name)
  expect(text, `${where} uninterpolated`).not.toContain('{{')
  expect(text, where).toBe(expected)
}

describe('Beta 7.3.50 conditional labels (Chặng 7-2 + 7-3)', () => {
  it('covers 56 beta conds, 3 polearm ticks and 10 damage fields', () => {
    expect(BETA_CONDS).toHaveLength(56)
    expect(new Set(BETA_CONDS.map(([c, n]) => `${c}.${n}`)).size).toBe(56)
    expect(WEAPON_CONDS).toHaveLength(3)
    expect(BETA_FIELDS).toHaveLength(10)
    // Every named conditional is a real engine conditional, not a typo that
    // would render a label for a control nobody has.
    for (const [character, name] of [...BETA_CONDS, ...OLD_CONDS])
      expect(
        (conditionals as unknown as Record<string, Record<string, unknown>>)[character],
        `${character} conditionals`
      ).toHaveProperty(name)
  })

  it.each(LOCALES)(
    'renders the intended %s string for all 56 beta + 9 old conds',
    async (loc) => {
      const rows: [string, ReactNode][] = [
        ...BETA_CONDS.map(
          ([character, name]) =>
            [
              `${character}.${name}`,
              <CharCondName characterKey={character} name={name} />,
            ] as [string, ReactNode]
        ),
        ...OLD_CONDS.map(
          ([character, name]) =>
            [
              `${character}.${name}`,
              <CharCondName characterKey={character} name={name} />,
            ] as [string, ReactNode]
        ),
      ]
      const text = await renderRows(loc, rows)
      for (const [character, name, ns, key] of BETA_CONDS)
        expectRealLabel(
          text[`${character}.${name}`]!,
          name,
          renderedText(loc, ns, key),
          `${loc} ${character}.${name}`
        )
      for (const [character, name, ns, key, values] of OLD_CONDS)
        expectRealLabel(
          text[`${character}.${name}`]!,
          name,
          renderedText(loc, ns, key, values),
          `${loc} ${character}.${name}`
        )
    }
  )

  it.each(LOCALES)('renders the 3 beta polearm ticks in %s', async (loc) => {
    const text = await renderRows(
      loc,
      WEAPON_CONDS.map(
        ([weapon, name]) =>
          [
            `${weapon}.${name}`,
            <WeaponCondName weaponKey={weapon} name={name} />,
          ] as [string, ReactNode]
      )
    )
    for (const [weapon, name, ns, key] of WEAPON_CONDS)
      expectRealLabel(
        text[`${weapon}.${name}`]!,
        name,
        renderedText(loc, ns, key),
        `${loc} ${weapon}.${name}`
      )
  })

  it.each(LOCALES)(
    'renders Shenhe tap/hold and the 7 Xianyun elements in %s',
    async (loc) => {
      const listOf = (character: string, name: string) =>
        (
          conditionals as unknown as Record<
            string,
            Record<string, { type: string; list?: string[] }>
          >
        )[character]![name]!
      // Taken from the engine metadata the sheet badge indexes into, so a
      // renamed or reordered value fails here instead of humanizing quietly.
      const variant = listOf('Shenhe', 'shenhe_skill_variant')
      expect(variant.type).toBe('list')
      expect(variant.list).toEqual(['tap', 'hold'])
      const elements = listOf('Xianyun', 'activeElement')
      expect(elements.type).toBe('list')
      expect(elements.list).toEqual([
        'pyro',
        'hydro',
        'electro',
        'cryo',
        'anemo',
        'geo',
        'dendro',
      ])

      const text = await renderRows(loc, [
        ...variant.list!.map(
          (val) =>
            [
              `Shenhe.${val}`,
              <CharCondListValue characterKey="Shenhe" val={val} />,
            ] as [string, ReactNode]
        ),
        ...elements.list!.map(
          (val) =>
            [
              `Xianyun.${val}`,
              <CharCondListValue characterKey="Xianyun" val={val} />,
            ] as [string, ReactNode]
        ),
      ])
      // Tap vs Hold is duration only (10s/15s), never a different number.
      expectRealLabel(
        text['Shenhe.tap']!,
        'tap',
        renderedText(loc, 'char_Shenhe', 'betaUi.c2AccordTap'),
        `${loc} Shenhe tap`
      )
      expectRealLabel(
        text['Shenhe.hold']!,
        'hold',
        renderedText(loc, 'char_Shenhe', 'betaUi.c2AccordHold'),
        `${loc} Shenhe hold`
      )
      expect(text['Shenhe.tap']).not.toBe(text['Shenhe.hold'])
      for (const val of elements.list!)
        expectRealLabel(
          text[`Xianyun.${val}`]!,
          val,
          renderedText(loc, 'sheet_gen', `element.${val}`),
          `${loc} Xianyun ${val}`
        )
      expect(
        new Set(elements.list!.map((v) => text[`Xianyun.${v}`])).size
      ).toBe(7)
    }
  )

  it('keeps every new key in all three locales with matching placeholders', () => {
    const placeholders = (text: string) =>
      [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
    let checked = 0
    for (const [ns, keys] of Object.entries(NEW_KEYS))
      for (const key of keys) {
        const strings = LOCALES.map((loc) => {
          const raw = lookup(loc, ns, key)
          expect(raw, `${loc} ${ns}:${key}`).toBeTypeOf('string')
          expect((raw as string).trim(), `${loc} ${ns}:${key}`).not.toBe('')
          return raw as string
        })
        expect(strings.map(placeholders), `${ns}:${key} placeholders`).toEqual([
          placeholders(strings[0]!),
          placeholders(strings[0]!),
          placeholders(strings[0]!),
        ])
        checked++
      }
    expect(checked).toBe(68)
    // The one interpolated label in these batches: Xiao's C4 HP threshold.
    for (const loc of LOCALES)
      expect(
        placeholders(lookup(loc, 'sheet', 'lessPercentHP') as string)
      ).toEqual(['percent'])
  })

  it('documents each beta cond exactly once, with its damage field', () => {
    for (const character of ACCORD_ROSTER) {
      const sheet = uiSheets[character]!
      expect(sheet, character).toBeDefined()
      expect(sheet.lockedPassive, `${character} lockedPassive`).toBeDefined()
      const names = collectConditionalNames(sheet)
      for (const [owner, name] of BETA_CONDS)
        if (owner === character)
          expect(
            names.filter((n) => n === name),
            `${character}.${name} documents`
          ).toHaveLength(1)
      const fieldNames = collectFieldRefs(sheet).flatMap((field) =>
        isTagField(field)
          ? [field.fieldRef.name]
          : isMultiTagField(field)
            ? field.fieldRefs.map(({ ref }) => ref.name)
            : []
      )
      for (const [owner, name] of BETA_FIELDS)
        if (owner === character)
          expect(
            fieldNames.filter((n) => n === name),
            `${character}.${name} fields`
          ).toHaveLength(1)
    }
    // Reverse check for the pure-beta sheets: the documented conditionals
    // are exactly the engine's, each once — no missing tick, no duplicate
    // document, no tick the engine does not have.
    for (const [character, , condCount] of PURE_BETA) {
      const engine = Object.keys(
        (conditionals as unknown as Record<string, Record<string, unknown>>)[
          character
        ]!
      )
      expect(engine, `${character} engine conds`).toHaveLength(condCount)
      expect(
        [...collectConditionalNames(uiSheets[character]!)].sort(),
        `${character} conditional documents`
      ).toEqual([...engine].sort())
      expect(
        BETA_CONDS.filter(([owner]) => owner === character),
        `${character} guarded conds`
      ).toHaveLength(condCount)
    }
  })

  it.each(LOCALES)(
    'renders all 23 Pingmo + 18 Qingping formula labels in %s',
    async (loc) => {
      // Taken in reverse from the engine formula set, not a hand list: a
      // node with no sheet field, a second field for one node, or a field
      // for a node the engine does not have all break the sorted equality.
      const rows: [string, ReactNode][] = []
      const titles: [string, string, string, string][] = []
      for (const [character, formulaCount] of PURE_BETA) {
        const engine = Object.keys(
          (formulas as unknown as Record<string, Record<string, unknown>>)[
            character
          ]!
        )
        expect(engine, `${character} engine formulas`).toHaveLength(
          formulaCount
        )
        const fields = collectFieldRefs(uiSheets[character]!)
        // Plain tag fields only, so every node carries its own title.
        expect(
          fields.every(isTagField),
          `${character} tag fields`
        ).toBe(true)
        const tagFields = fields.filter(isTagField)
        expect(
          tagFields.map(({ fieldRef }) => fieldRef.name).sort(),
          `${character} fields vs engine`
        ).toEqual([...engine].sort())
        for (const { title, fieldRef } of tagFields) {
          // Titles are `Translate` elements; a bare string here would be an
          // unlocalized label, and ns/key18 name the intended string.
          expect(isValidElement(title), `${character}.${fieldRef.name} title`)
            .toBe(true)
          const { ns, key18 } = (title as { props: Record<string, string> })
            .props
          expect(ns, `${character}.${fieldRef.name} ns`).toBeTruthy()
          expect(key18, `${character}.${fieldRef.name} key`).toBeTruthy()
          rows.push([`${character}.${fieldRef.name}`, title])
          // `name` is set: the sorted equality above matched it to the engine.
          titles.push([character, fieldRef.name!, ns!, key18!])
        }
      }
      expect(titles).toHaveLength(41)
      const text = await renderRows(loc, rows)
      for (const [character, name, ns, key] of titles) {
        const where = `${loc} ${character}.${name}`
        // Exact locale string, and the negative checks inside: not empty,
        // not the humanized node name, not the raw name, no `{{` left.
        expectRealLabel(
          text[`${character}.${name}`]!,
          name,
          renderedText(loc, ns, key),
          where
        )
        // A missing key renders as the key itself in i18next.
        expect(text[`${character}.${name}`], `${where} raw key`).not.toBe(key)
        expect(text[`${character}.${name}`], `${where} raw ns:key`).not.toBe(
          `${ns}:${key}`
        )
      }
    }
  )
})
