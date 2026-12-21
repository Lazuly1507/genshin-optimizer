import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import {
  isMultiTagField,
  MultiTagFieldDisplay,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type { Tag } from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  charData,
  enemyDebuff,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { theme } from '@genshin-optimizer/gi/theme'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { uiSheets } from './sheets'

/**
 * M3.7c: Nefer `skill_nefer2Dmg` is one hit with two mutually exclusive
 * dims (ordinary Charged DMG below C6, direct Lunar-Bloom at C6), and the
 * inactive half computes a nonzero value through the shared
 * `formula.base`, so zero-hiding cannot tell them apart. The sheet field's
 * `showIf` predicates must leave exactly the half the optimizer lists.
 * Real sheet field, real calc, real `MultiTagFieldDisplay`; only the
 * title/labels are replaced with plain strings so the assertion does not
 * depend on i18n.
 */
function neferCalc(constellation: number) {
  return genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...withMember(
      '0',
      ...charData({
        key: 'Nefer',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation,
      }),
      ...weaponData({
        key: 'FavoniusCodex',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: 'Nefer',
        lock: false,
      }),
      ...artifactsData([])
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('nonCrit'),
    ...pandoContextEntries({ memberKeys: ['0'] }),
  ])
}

function nefer2Field() {
  const fields = (uiSheets.Nefer?.skill?.documents ?? []).flatMap((doc) =>
    doc.type === 'fields' ? doc.fields : []
  )
  const field = fields
    .filter(isMultiTagField)
    .find((f) =>
      f.fieldRefs.some(({ ref }) => ref['name'] === 'skill_nefer2Dmg')
    )
  if (!field) throw new Error('no skill_nefer2Dmg MultiTagField in Nefer sheet')
  return field
}

describe('Nefer skill_nefer2Dmg sheet gating (M3.7c)', () => {
  it('carries both dims, each gated', () => {
    const field = nefer2Field()
    expect(field.fieldRefs.map(({ ref }) => ref['q'])).toEqual([
      'dmg',
      'special',
    ])
    expect(field.fieldRefs.every(({ showIf }) => !!showIf)).toBe(true)
  })

  it.each([
    [0, 'DIM:dmg', 'DIM:special'],
    [5, 'DIM:dmg', 'DIM:special'],
    [6, 'DIM:special', 'DIM:dmg'],
  ])('C%s shows only the active half', (constellation, shown, hidden) => {
    const field = nefer2Field()
    const { container } = render(
      <ThemeProvider theme={theme}>
        <CalcContext.Provider
          // GI Calculator vs the game-opt context's generic one: the same
          // mismatch charStatsDisplay.test.tsx carries in tsconfig.spec.
          value={neferCalc(constellation) as never}
        >
          <TagContext.Provider value={{ src: '0' } as Tag}>
            <MultiTagFieldDisplay
              field={{
                title: 'nefer2',
                fieldRefs: field.fieldRefs.map(({ ref, showIf }) => ({
                  label: `DIM:${ref['q']}`,
                  ref,
                  showIf,
                })),
              }}
            />
          </TagContext.Provider>
        </CalcContext.Provider>
      </ThemeProvider>
    )
    expect(container.textContent).toContain(shown)
    expect(container.textContent).not.toContain(hidden)
    // A real nonzero number next to the one label, not an empty row.
    expect(container.textContent).toMatch(/DIM:\w+[\d,]+/)
  })
})
