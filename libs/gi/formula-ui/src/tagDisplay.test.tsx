import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FormulaText } from '@genshin-optimizer/game-opt/sheet-ui'
import {
  artifactsData,
  charData,
  conditionalEntries,
  enemy,
  enemyDebuff,
  formulas,
  genshinCalculatorWithEntries,
  own,
  ownBuff,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { hitMoves } from '@genshin-optimizer/gi/keymap'
import { render, waitFor } from '@testing-library/react'
import i18n from 'i18next'
import type { ReactNode } from 'react'
import { isValidElement } from 'react'
import { initReactI18next } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { tagFieldSubset } from './char/tagFieldMap'
import { talentSheetElement, talentSheetElementIcon } from './char/util'
import { FullTagDisplay, TagDisplay } from './components/TagDisplay'
import { TagLabel } from './components/TagLabel'
import { formulaText } from './formulaText'
import {
  catalogListingDisplayTitle,
  formulaListingLabel,
  getTagLabel,
  isGrowCurveKey,
  listingLabelI18n,
  tagLabelStr,
  tagTitleColor,
  warnUnresolvedTagLabel,
} from './tagLabel'

// M1.5a: stat labels come from the localized `statKey_gen`, not the
// English-only KeyMap, so the test i18n must carry the real en bundle
// (assertions below stay the en strings; vi/chs render their own).
beforeAll(async () => {
  const statKey_gen = JSON.parse(
    readFileSync(
      join(
        __dirname,
        '../../dm-localization/assets/locales/en/statKey_gen.json'
      ),
      'utf8'
    )
  )
  // M1.6b: extra Pando stat labels live in `sheet.extraStatLabel`.
  const sheet = JSON.parse(
    readFileSync(
      join(__dirname, '../../localization/assets/locales/en/sheet.json'),
      'utf8'
    )
  )
  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    ns: ['statKey_gen', 'sheet'],
    resources: { en: { statKey_gen, sheet } },
    interpolation: { escapeValue: false },
    react: { useSuspense: false },
  })
})

describe('catalogListingDisplayTitle', () => {
  it('humanizes custom listing names without a dedicated label', () => {
    expect(catalogListingDisplayTitle('burst_blossom')).toBe('Burst Blossom')
    expect(catalogListingDisplayTitle('freezeBombDmg')).toBe('Freeze Bomb Dmg')
  })
})

describe('formulaListingLabel', () => {
  it('labels common auto hit and charged listing names', () => {
    expect(formulaListingLabel('normal_0')).toBe('Hit 1')
    expect(formulaListingLabel('normal_2')).toBe('Hit 3')
    expect(formulaListingLabel('charged_cyclic')).toBe(
      'Cyclic Charged Attack DMG'
    )
    expect(formulaListingLabel('charged_final')).toBe(
      'Final Charged Attack DMG'
    )
    expect(tagLabelStr('normal_0')).toBe('Hit 1')
  })
})

describe('getTagLabel', () => {
  it('uses listing name for heal/param, not formula.base', () => {
    expect(getTagLabel(formulas.Noelle.skill_heal.tag)).toBe('skill_heal')
    expect(getTagLabel(formulas.Noelle.burst_cd.tag)).toBe('burst_cd')
    expect(getTagLabel(formulas.Noelle.burst.tag)).toBe('burst')
  })

  it('keeps percent() dummy q as "_" for callers that must detect it', () => {
    expect(getTagLabel({ qt: 'misc', q: '_' })).toBe('_')
  })

  it('maps level / DEF / RES pipeline queries onto display keys', () => {
    expect(getTagLabel(own.char.lvl.tag)).toBe('char_lvl')
    expect(getTagLabel(own.weapon.lvl.tag)).toBe('weapon_lvl')
    expect(getTagLabel(enemy.common.lvl.tag)).toBe('enemyLevel')
    expect(getTagLabel(own.dmg.def_mult_.tag)).toBe('enemyDef_multi_')
    expect(getTagLabel(own.final.def.tag)).toBe('def')
    expect(getTagLabel({ ...own.final.atk.tag, ele: 'geo' })).toBe('atk')
    expect(getTagLabel({ ...own.premod.def.tag, ele: 'geo' })).toBe('def')
    expect(getTagLabel({ ...enemy.common.postRes.tag, ele: 'geo' })).toBe(
      'geo_resMulti_'
    )
  })

  it('composes KeyMap reaction keys for trans nodes (M3.7a)', () => {
    const at = (read: { tag: object }, trans: string, ele = 'electro') =>
      getTagLabel({ ...read.tag, trans, ele } as never)
    // Buckets KeyMap already names; the element dealt must not win.
    expect(at(own.trans.baseDmg_, 'lunarcharged')).toBe('lunarcharged_baseDmg_')
    expect(at(own.trans.specialDmg_, 'stellarswirl', 'anemo')).toBe(
      'stellarswirl_specialDmg_'
    )
    expect(at(own.trans.directDmgInc, 'lunarbloom', 'dendro')).toBe(
      'lunarbloom_directDmgInc'
    )
    expect(at(own.trans.reactionDmgInc, 'lunarcharged')).toBe(
      'lunarcharged_reactionDmgInc'
    )
    expect(at(own.trans.dmgInc, 'bloom', 'dendro')).toBe('bloom_dmgInc')
    expect(at(own.final.dmg_, 'lunarcharged')).toBe('lunarcharged_dmg_')
    // Pipeline nodes without a KeyMap stat take the WR factor name.
    expect(at(own.trans.indirectFlat, 'lunarcharged')).toBe(
      'lunarcharged_dmgInc'
    )
    expect(at(own.trans.directMulti, 'lunarcrystallize', 'geo')).toBe(
      'lunarcrystallize_multi_'
    )
    expect(at(own.trans.multi, 'bloom', 'dendro')).toBe('bloom_multi_')
    expect(at(own.reaction.transMulti, 'lunarcharged')).toBe(
      'base_transformative_multi_'
    )
    // No trans in context: ordinary element labels are untouched.
    expect(getTagLabel({ ...own.final.dmg_.tag, ele: 'electro' })).toBe(
      'electro_dmg_'
    )
  })
})

describe('formulaText', () => {
  it('inlines percent() constants instead of listing them as "_"', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const text = formulaText({
      val: 1,
      meta: {
        tag: { qt: 'misc', q: '_' },
        op: 'const',
        ops: [],
        usedCats: new Set(),
        conds: {},
      },
    })
    expect(text.name).toBeUndefined()
    expect(text.formula).toBe('100%')
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('labels char/enemy level, DEF, and Geo RES on a Sweeping Time NA hit', () => {
    const char: ICharacter = {
      key: 'Noelle',
      level: 90,
      talent: { auto: 8, skill: 8, burst: 8 },
      ascension: 6,
      constellation: 6,
    }
    const weapon: IWeapon = {
      key: 'RedhornStonethresher',
      level: 90,
      ascension: 6,
      refinement: 5,
      location: 'Noelle',
      lock: false,
    }
    const calc = genshinCalculatorWithEntries([
      ...teamData(['0']),
      ...withMember(
        '0',
        ...charData(char),
        ...weaponData(weapon),
        ...artifactsData([])
      ),
      conditionalEntries('Noelle', '0', null)('SweepingTime', 1),
      enemyDebuff.reaction.cata.add(''),
      enemyDebuff.reaction.amp.add(''),
      enemyDebuff.common.lvl.add(100),
      enemyDebuff.common.preRes.add(0.1),
      ownBuff.common.critMode.add('avg'),
    ]).withTag({ src: '0' })
    const hitRead = calc
      .listFormulas(own.listing.formulas)
      .find((x) => x.tag.sheet === 'Noelle' && x.tag.name === 'normal_0')
    expect(hitRead).toBeTruthy()
    const blob = flattenFormula(formulaText(calc.compute(hitRead!)))
    expect(blob).toContain('Character Level')
    expect(blob).toContain('Enemy Level')
    expect(blob).toContain('Enemy DEF Multiplier')
    expect(blob).toContain('Enemy Geo DMG RES Multiplier')
    expect(blob).toContain('ATK')
    expect(blob).toContain('DEF')
  })
})

function flattenFormula(text: FormulaText): string {
  const parts = [nodeText(text.name), nodeText(text.formula)]
  for (const dep of text.deps) parts.push(flattenFormula(dep))
  return parts.join('\n')
}

function nodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  const { container } = render(<>{node}</>)
  return container.textContent ?? ''
}

describe('TagLabel', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('errors instead of rendering "_" as a title', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<TagLabel tag={{ qt: 'misc', q: '_' }} />)
    expect(container.textContent).not.toContain('_')
    expect(spy).toHaveBeenCalled()
    expect(spy.mock.calls[0]?.[0]).toMatch(/Unresolved tag label/)
  })

  it('renders Character Level, Enemy Level, DEF, and Geo RES multiplier', () => {
    const charLvl = render(<TagLabel tag={own.char.lvl.tag} />)
    expect(charLvl.container.textContent).toContain('Character Level')
    const enemyLvl = render(<TagLabel tag={enemy.common.lvl.tag} />)
    expect(enemyLvl.container.textContent).toContain('Enemy Level')
    const def = render(<TagLabel tag={own.final.def.tag} />)
    expect(def.container.textContent).toContain('DEF')
    const defMulti = render(<TagLabel tag={own.dmg.def_mult_.tag} />)
    expect(defMulti.container.textContent).toContain('Enemy DEF Multiplier')
    const geoRes = render(
      <TagLabel tag={{ ...enemy.common.postRes.tag, ele: 'geo' }} />
    )
    expect(geoRes.container.textContent).toContain(
      'Enemy Geo DMG RES Multiplier'
    )
  })

  it('errors when warnUnresolvedTagLabel is given a dummy q', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    warnUnresolvedTagLabel({ qt: 'misc', q: '_' }, '_')
    expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe('tagTitleColor', () => {
  it('geo-colors burst from listing ele; infusion autos stay uncolored until compute', () => {
    expect(formulas.Noelle.burst.tag.ele).toBe('geo')
    expect(tagTitleColor(formulas.Noelle.burst.tag)).toBe('geo')
    expect(formulas.Noelle.normal_0.tag.ele).toBeFalsy()
    expect(tagTitleColor(formulas.Noelle.normal_0.tag)).toBeUndefined()
  })
})

describe('tagFieldSubset', () => {
  it('matches authored heal and param fields by listing q', () => {
    expect(tagFieldSubset(formulas.Noelle.skill_heal.tag)[0]?.fieldRef.q).toBe(
      'heal'
    )
    expect(tagFieldSubset(formulas.Noelle.burst_cd.tag)[0]?.fieldRef.q).toBe(
      'param'
    )
  })
})

describe('TagDisplay', () => {
  it('does not title heal or CD tooltips as Base DMG', async () => {
    const heal = render(<TagDisplay tag={formulas.Noelle.skill_heal.tag} />)
    const cd = render(<TagDisplay tag={formulas.Noelle.burst_cd.tag} />)
    await waitFor(() => {
      expect(heal.container.textContent).not.toContain('Base DMG')
      expect(cd.container.textContent).not.toContain('Base DMG')
    })
  })
})

describe('FullTagDisplay', () => {
  it('adds move and element badges from the listing tag', () => {
    const { container } = render(
      <FullTagDisplay tag={formulas.Noelle.burst.tag} />
    )
    expect(container.textContent).toContain(hitMoves.burst)
    expect(container.textContent).toContain('Geo')
  })
})

describe('talentSheetElement', () => {
  it('uses char_gen talent names rather than generic English categories', () => {
    const passive1 = talentSheetElement('Noelle', 'passive1')
    expect(isValidElement(passive1.title)).toBe(true)
    expect(passive1.title).not.toBe('Ascension 1')
    expect(talentSheetElementIcon('Noelle', 'burst')).toBeTruthy()
    expect(talentSheetElementIcon('Noelle', 'auto')).toBeTruthy()
  })
})

describe('M3a tooltip labels', () => {
  it('never surfaces raw GROW_CURVE_* ids as display text', () => {
    for (const id of [
      'GROW_CURVE_HP_S5',
      'GROW_CURVE_ATTACK_S4',
      'GROW_CURVE_ATTACK_305',
      'GROW_CURVE_CRITICAL_201',
    ]) {
      expect(isGrowCurveKey(id)).toBe(true)
      expect(getTagLabel({ qt: 'static', q: id } as never)).toBe('levelCurve')
      expect(tagLabelStr(id)).not.toContain('GROW_CURVE')
      const { container } = render(
        <TagLabel tag={{ qt: 'static', q: id } as never} />
      )
      expect(container.textContent).not.toContain('GROW_CURVE')
      expect(container.textContent).toContain('Level growth multiplier')
    }
  })
  it('localizes move/element badges and listing labels via sheet keys', () => {
    expect(listingLabelI18n('normal_0')).toEqual({
      key: 'hit',
      values: { n: 1 },
    })
    expect(listingLabelI18n('burst_cd')).toEqual({ key: 'cd' })
    // 2026-12-22 audit: generic + element-suffixed listings must not
    // humanize to English (Yelan burst_press/burst_throw).
    expect(listingLabelI18n('burst_press')).toEqual({ key: 'burst_press' })
    expect(listingLabelI18n('burst_throw')).toEqual({ key: 'burst_throw' })
    // Reverse audit 2026-12-22: weapon `dmg_` listings (FilletBlade,
    // SwordOfDescension, TheFlute, EyeOfPerception) stayed "DMG Bonus"
    // because KeyMap names `dmg_` as a stat and shadowed the generic map.
    expect(listingLabelI18n('dmg_')).toEqual({ key: 'dmg_' })
    expect(listingLabelI18n('normal_0_pyro')).toEqual({
      key: 'hit',
      values: { n: 1 },
      ele: 'pyro',
    })
    expect(listingLabelI18n('plunging_low_electro')).toEqual({
      key: 'plunging_low',
      ele: 'electro',
    })
    expect(listingLabelI18n('skill_hold2')).toEqual({
      key: 'skillHold',
      values: { n: 2 },
    })
    for (const lang of ['en', 'vi', 'chs']) {
      const sheet = JSON.parse(
        readFileSync(
          join(
            __dirname,
            `../../localization/assets/locales/${lang}/sheet.json`
          ),
          'utf8'
        )
      )
      for (const k of ['burst_press', 'burst_throw', 'skill_press', 'c6'])
        expect(sheet.listingLabel[k], `${lang}.${k}`).toBeTruthy()
    }
    for (const lang of ['en', 'vi', 'chs']) {
      const sheet = JSON.parse(
        readFileSync(
          join(
            __dirname,
            `../../localization/assets/locales/${lang}/sheet.json`
          ),
          'utf8'
        )
      )
      expect(Object.keys(sheet.moveBadge)).toContain('normal')
      expect(Object.keys(sheet.elementBadge)).toContain('physical')
      expect(sheet.extraStatLabel.levelCurve).toBeTruthy()
      expect(JSON.stringify(sheet.moveBadge)).not.toContain('GROW_CURVE')
    }
    const vi = JSON.parse(
      readFileSync(
        join(__dirname, '../../localization/assets/locales/vi/sheet.json'),
        'utf8'
      )
    )
    expect(vi.moveBadge.normal).toBe('Đánh Thường')
    expect(vi.elementBadge.physical).toBe('Vật Lý')
  })
})
