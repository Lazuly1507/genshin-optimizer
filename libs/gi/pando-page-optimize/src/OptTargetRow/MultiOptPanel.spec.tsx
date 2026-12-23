import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { Calculator } from '@genshin-optimizer/game-opt/engine'
import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { ICachedCharacter } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { CharacterContext, DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import type { Member } from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  enemyDebuff,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { ForceOnFieldContextNote } from '../Optimize/ForceOnFieldContextNote'
import { deltaString, MultiOptPanel } from './MultiOptPanel'

const locale = (l: string) =>
  JSON.parse(
    readFileSync(
      join(
        __dirname,
        `../../../localization/assets/locales/${l}/page_optimize.json`
      ),
      'utf8'
    )
  ) as Record<string, string>

// M2c panel on the same real wiring as the forceOnField spec: a real ArtCharDatabase team
// (Xiangling off-field behind Bennett, Bennett Q + Yelan A4 Accord on), the
// calc entries CharCalcProvider assembles for it, the production listing
// read behind useEquippedOptTargetValue, and the DB-writing toggle wrapper.
// CharCalcProvider's own entry assembly is replicated here, not mounted.
const party: CharacterKey[] = ['Xiangling', 'Bennett', 'Yelan', 'Ganyu']
const srcs = ['0', '1', '2', '3'] as const

function buildCalc(activeMember: Member) {
  return genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...party.flatMap((key, i) =>
      withMember(
        srcs[i]!,
        ...charData({
          key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: 0,
        }),
        ...(i === 0
          ? [
              ...weaponData({
                key: 'FavoniusLance',
                level: 90,
                ascension: 6,
                refinement: 1,
                location: '',
                lock: false,
              }),
              ...artifactsData([]),
            ]
          : i === 1
            ? weaponData({
                key: 'FavoniusSword',
                level: 90,
                ascension: 6,
                refinement: 1,
                location: '',
                lock: false,
              })
            : [])
      )
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.reaction.cata.add(''),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({
      memberKeys: srcs,
      activeMember,
      presetActives: true,
    }),
    conditionalEntries('Bennett', '1', null)('activeInArea', 1),
    conditionalEntries('Yelan', '2', null)('a4Stacks', 9),
    beta7350Entry(true),
    ...resonanceEntries({}),
  ]).withTag({ src: '0', preset: TEAM_PRESET })
}

async function renderPanel(lng: string, activeMember: Member) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['Bennett', 'Yelan', 'Ganyu'],
    activeMember,
    ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
    multiOpt: {
      enabled: true,
      rows: [
        {
          id: 'a',
          ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
          weight: 2.5,
          field: 'onField' as const,
          reaction: 'team' as const,
        },
        {
          id: 'b',
          ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
          weight: 1,
          field: 'team' as const,
          reaction: 'team' as const,
        },
      ],
    },
  })
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng,
    fallbackLng: false,
    ns: ['page_optimize'],
    defaultNS: 'page_optimize',
    resources: { [lng]: { page_optimize: locale(lng) } },
    react: { useSuspense: false },
  })
  const calc = buildCalc(activeMember)
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider
        value={{ database, databases: [database], setDatabase: () => {} }}
      >
        <CharacterContext.Provider
          value={{ character: { key: 'Xiangling' } as ICachedCharacter }}
        >
          <CalcContext.Provider value={calc as Calculator}>
            <TagContext.Provider
              value={{ src: '0', dst: null, preset: TEAM_PRESET }}
            >
              <MultiOptPanel />
              <ForceOnFieldContextNote variant="statFilter" />
              <ForceOnFieldContextNote variant="buildDetail" />
            </TagContext.Provider>
          </CalcContext.Provider>
        </CharacterContext.Provider>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
  return { database, ...utils }
}

const num = (s: string) => Number(s.replace(/[^0-9.-]/g, ''))
const preview = (i: number) =>
  screen.getByTestId(`multiOptPreview-${i}`).textContent!
const parts = (i: number) => {
  const [left, contribution] = preview(i).split('=')
  const [value, weight] = left!.split('×')
  return {
    value: num(value!),
    weight: num(weight!),
    contribution: num(contribution!),
  }
}

describe('Multi-Opt panel UI', () => {
  test('mixed rows: forced eats Bennett Q, total is the weighted sum, edits write the DB', async () => {
    const { database } = await renderPanel('vi', '1')
    const forced = parts(0)
    const team = parts(1)
    // Same formula, two contexts: only the forced row has Bennett Q.
    expect(forced.value).toBeGreaterThan(team.value)
    expect(forced.contribution).toBeCloseTo(forced.value * 2.5, -1)
    const total = num(screen.getByTestId('multiOptTotal').textContent!)
    expect(total).toBeCloseTo(forced.contribution + team.contribution, -1)
    // Several frames: filters stay in the team context and say so.
    expect(screen.getByTestId('forceOnFieldStatFilterNote').textContent).toBe(
      locale('vi').multiOptStatFilterTeamNote
    )
    expect(screen.queryByTestId('multiOptError')).toBeNull()

    // Decimal weight edit goes to the DB and moves the preview.
    fireEvent.change(screen.getByTestId('multiOptWeight-1'), {
      target: { value: '0.5' },
    })
    expect(database.pandoTeams.get('Xiangling')?.multiOpt.rows[1]?.weight).toBe(
      0.5
    )
    expect(parts(1).contribution).toBeCloseTo(team.value * 0.5, -1)

    // Toggling the team row on-field raises it to the forced value.
    fireEvent.click(screen.getByTestId('multiOptField-1-onField'))
    expect(database.pandoTeams.get('Xiangling')?.multiOpt.rows[1]?.field).toBe(
      'onField'
    )
    expect(parts(1).value).toBeCloseTo(forced.value, -1)

    // Duplicate, then delete everything: controlled warning, no total.
    fireEvent.click(screen.getByTestId('multiOptDuplicate-0'))
    expect(database.pandoTeams.get('Xiangling')?.multiOpt.rows).toHaveLength(3)
    for (let n = 3; n > 0; n--)
      fireEvent.click(screen.getByTestId('multiOptDelete-0'))
    expect(database.pandoTeams.get('Xiangling')?.multiOpt.rows).toEqual([])
    expect(screen.getByTestId('multiOptError').textContent).toContain(
      locale('vi').multiOptEmpty
    )
    expect(screen.queryByTestId('multiOptTotal')).toBeNull()
  })

  test('M2.5c tri-state: slot 0 active, team=onField, offField drops Bennett Q, labels+note vi', async () => {
    const { database } = await renderPanel('vi', '0')
    const vi = locale('vi')
    for (const [field, label] of [
      ['team', vi.multiOptFieldTeam],
      ['onField', vi.multiOptOnField],
      ['offField', vi.multiOptFieldOff],
    ] as const)
      expect(screen.getByTestId(`multiOptField-1-${field}`).textContent).toBe(
        label
      )
    expect(screen.getByTestId('multiOptOffFieldNote').textContent).toBe(
      vi.multiOptOffFieldNote
    )
    // Already on-field: the team row and the onField row agree exactly,
    // and the control is NOT disabled -- offField still differs.
    expect(parts(1).value).toBe(parts(0).value)
    fireEvent.click(screen.getByTestId('multiOptField-1-offField'))
    expect(database.pandoTeams.get('Xiangling')?.multiOpt.rows[1]?.field).toBe(
      'offField'
    )
    expect(parts(1).value).toBeLessThan(parts(0).value)
    const off = parts(1).value
    fireEvent.click(screen.getByTestId('multiOptField-1-team'))
    expect(parts(1).value).toBe(parts(0).value)
    fireEvent.click(screen.getByTestId('multiOptField-1-offField'))
    expect(parts(1).value).toBe(off)
    // Mixed contexts: filters still say team, never on-field.
    expect(screen.getByTestId('forceOnFieldStatFilterNote').textContent).toBe(
      vi.multiOptStatFilterTeamNote
    )
  })

  test('M4a: row reaction selector present; vaporize row preview rises, other row untouched', async () => {
    const { database } = await renderPanel('vi', '1')
    const vi = locale('vi')
    expect(screen.getByTestId('multiOptReaction-0').textContent).toContain(
      vi.multiOptReaction
    )
    expect(screen.getByTestId('multiOptReaction-1')).toBeTruthy()
    const before0 = parts(0).value
    const before1 = parts(1).value
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r, i) =>
            i === 0 ? { ...r, reaction: 'vaporize' as const } : r
          ),
      })
    )
    // Pyro burst vaporized in the preview (same hook the solver frames
    // come from); the team row is bit-for-bit where it was.
    expect(parts(0).value).toBeGreaterThan(before0)
    expect(parts(1).value).toBe(before1)
    expect(
      database.pandoTeams.get('Xiangling')?.multiOpt.rows[0]?.reaction
    ).toBe('vaporize')
  })

  test('M4a: crit selector on a dmg row, preview follows it; inert row gets neither selector', async () => {
    const { database } = await renderPanel('vi', '1')
    const vi = locale('vi')
    expect(screen.getByTestId('multiOptCritMode-0').textContent).toContain(
      vi.multiOptCritMode
    )
    const before0 = parts(0).value
    const before1 = parts(1).value
    // Team crit mode is avg in this calc; a crit row must rise alone.
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r, i) =>
            i === 0 ? { ...r, critMode: 'crit' as const } : r
          ),
      })
    )
    expect(parts(0).value).toBeGreaterThan(before0)
    expect(parts(1).value).toBe(before1)
    // A stat row reads neither prep.amp/cata nor a crit multiplier: both
    // selectors disappear instead of offering knobs that do nothing.
    // (special keeps crit, drops reaction -- pinned on real catalog tags
    // in gi-pando-solver multiOptReaction.spec.)
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r, i) =>
            i === 1
              ? { ...r, ref: { sheet: 'stat', name: 'atk', dim: 'final' } }
              : r
          ),
      })
    )
    expect(screen.queryByTestId('multiOptReaction-1')).toBeNull()
    expect(screen.queryByTestId('multiOptCritMode-1')).toBeNull()
    expect(screen.getByTestId('multiOptReaction-0')).toBeTruthy()
    expect(screen.getByTestId('multiOptCritMode-0')).toBeTruthy()
  })

  test('Đợt B: infusion selector only on infusion-reading rows; pin moves preview', async () => {
    const { database } = await renderPanel('vi', '1')
    const vi = locale('vi')
    // Burst row is fixed Pyro: no infusion knob.
    expect(screen.queryByTestId('multiOptInfusion-0')).toBeNull()
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r, i) =>
            i === 0
              ? { ...r, reaction: 'vaporize' as const, ref: { sheet: 'Xiangling', name: 'normal_0', dim: 'dmg' } }
              : r
          ),
      })
    )
    expect(screen.getByTestId('multiOptInfusion-0').textContent).toContain(
      vi.multiOptInfusion
    )
    const before0 = parts(0).value
    const before1 = parts(1).value
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r, i) =>
            i === 0 ? { ...r, infusion: 'pyro' as const } : r
          ),
      })
    )
    expect(parts(0).value).toBeGreaterThan(before0)
    expect(parts(1).value).toBe(before1)
  })

  test('zero total weight warns; delta carries absolute and percent', async () => {
    const { database } = await renderPanel('en', '1')
    act(() =>
      database.pandoTeams.setMultiOpt('Xiangling', {
        enabled: true,
        rows: database.pandoTeams
          .get('Xiangling')!
          .multiOpt.rows.map((r) => ({ ...r, weight: 0 })),
      })
    )
    expect(screen.getByTestId('multiOptError').textContent).toContain(
      locale('en').multiOptZeroWeight
    )
    expect(deltaString(1100, 1000)).toBe('+100 (+10%)')
    expect(deltaString(900, 1000)).toBe('-100 (-10%)')
    expect(deltaString(5, 0)).toBe('+5')
    expect(deltaString(5, undefined)).toBe('')
    // Float noise from comparing a build against itself reads as zero
    expect(deltaString(1000 - 4.5e-13, 1000)).toBe('+0 (+0.0%)')
    expect(deltaString(649402 - 4.5e-13, 649402)).toBe('+0 (+0.0%)')
  })

  test('every Multi-Opt key exists in vi/en/chs with no raw key as text', () => {
    const keys = Object.keys(locale('vi')).filter((k) =>
      k.startsWith('multiOpt')
    )
    expect(keys.length).toBeGreaterThan(15)
    for (const lng of ['vi', 'en', 'chs'])
      for (const key of keys) {
        expect(locale(lng)[key], `${lng}.${key}`).toBeTruthy()
        expect(locale(lng)[key]).not.toBe(key)
      }
  })
})
