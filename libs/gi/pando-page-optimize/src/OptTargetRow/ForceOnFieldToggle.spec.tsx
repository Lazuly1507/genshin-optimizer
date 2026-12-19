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
import { ForceOnFieldToggle } from './ForceOnFieldToggle'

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

// Real wiring short of CharCalcProvider itself: a real ArtCharDatabase team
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

async function renderToggle(lng: string, activeMember: Member) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['Bennett', 'Yelan', 'Ganyu'],
    activeMember,
    ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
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
              <ForceOnFieldToggle />
              {/* The production notes StatFilterCard and BuildDetail
                  render; their host cards (opt config, a generated build)
                  are not mounted here. */}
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

const filterNote = () => screen.queryByTestId('forceOnFieldStatFilterNote')
const buildNote = () => screen.queryByTestId('forceOnFieldBuildDetailNote')
const preview = () => screen.getByTestId('forceOnFieldPreview').textContent!
const previewValue = () => Number(preview().replace(/[^0-9.]/g, ''))

describe('forceOnField toggle UI', () => {
  test('toggling on moves the equipped preview to the on-field value and writes the DB', async () => {
    const vi = locale('vi')
    const { database } = await renderToggle('vi', '1')
    const button = screen.getByRole('button', { name: vi.forceOnField })
    expect((button as HTMLButtonElement).disabled).toBe(false)
    expect(button.getAttribute('aria-pressed')).toBe('false')
    const offText = preview()
    const off = previewValue()
    expect(off).toBeGreaterThan(0)
    expect(filterNote()).toBeNull()
    expect(buildNote()).toBeNull()

    fireEvent.click(button)
    expect(database.pandoTeams.get('Xiangling')?.forceOnField).toBe(true)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    // Bennett Q ATK + the full Yelan A4 ramp instead of its 60% share.
    expect(previewValue()).toBeGreaterThan(off * 1.3)
    // Same click, no remount: the stat-filter label and the build-detail
    // note appear with the real locale strings.
    expect(filterNote()?.textContent).toBe(vi.forceOnFieldStatFilterNote)
    expect(buildNote()?.textContent).toBe(vi.forceOnFieldBuildDetailNote)

    fireEvent.click(button)
    expect(database.pandoTeams.get('Xiangling')?.forceOnField).toBe(false)
    expect(preview()).toBe(offText)
    expect(filterNote()).toBeNull()
    expect(buildNote()).toBeNull()
  })

  test('making the optimized character the active member hides both notes while the flag stays on', async () => {
    const chs = locale('chs')
    const { database } = await renderToggle('chs', '1')
    fireEvent.click(screen.getByRole('button', { name: chs.forceOnField }))
    expect(filterNote()?.textContent).toBe(chs.forceOnFieldStatFilterNote)
    expect(buildNote()?.textContent).toBe(chs.forceOnFieldBuildDetailNote)

    // The DB write the team active-member picker makes. Forcing is now a
    // no-op, so neither context label may stay up.
    act(() => database.pandoTeams.set('Xiangling', { activeMember: '0' }))
    expect(database.pandoTeams.get('Xiangling')?.forceOnField).toBe(true)
    expect(filterNote()).toBeNull()
    expect(buildNote()).toBeNull()

    act(() => database.pandoTeams.set('Xiangling', { activeMember: '1' }))
    expect(filterNote()).not.toBeNull()
    expect(buildNote()).not.toBeNull()
  })

  test('forced preview equals the really-on-field preview; already on-field is disabled', async () => {
    const en = locale('en')
    const forced = await renderToggle('en', '1')
    fireEvent.click(screen.getByRole('button', { name: en.forceOnField }))
    const forcedText = preview()
    forced.unmount()

    await renderToggle('en', '0')
    const button = screen.getByRole('button', { name: en.forceOnField })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    // Effective state reads as on, and the number is the same one forcing
    // produced from off-field.
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(preview()).toBe(forcedText)
  })

  test('vi/en/chs carry every forceOnField key, no English leftovers', () => {
    const keys = Object.keys(locale('en')).filter((k) =>
      k.startsWith('forceOnField')
    )
    expect(keys).toHaveLength(6)
    // Whole-namespace parity: same keys, same order, in all three locales.
    for (const l of ['vi', 'chs'])
      expect(Object.keys(locale(l))).toEqual(Object.keys(locale('en')))
    for (const l of ['vi', 'chs'])
      for (const k of keys) {
        expect(locale(l)[k], `${l}:${k}`).toBeTruthy()
        expect(locale(l)[k]).not.toBe(locale('en')[k])
      }
    // The manual off-field tick warning is part of the tooltip everywhere.
    expect(locale('en').forceOnFieldTooltip).toContain('Golden Troupe')
    expect(locale('vi').forceOnFieldTooltip).toContain('Đoàn Kịch Hoàng Kim')
    expect(locale('chs').forceOnFieldTooltip).toContain('黄金剧团')
    // The tooltip must say the stat filters follow the flag too, and must
    // not keep the old claim that they stay in the team context.
    expect(locale('en').forceOnFieldTooltip).toContain(
      'this target and the stat filters'
    )
    expect(locale('vi').forceOnFieldTooltip).toContain(
      'mục tiêu này và bộ lọc chỉ số'
    )
    expect(locale('chs').forceOnFieldTooltip).toContain('此目标与属性筛选')
    expect(locale('en').forceOnFieldTooltip).not.toContain('stat filters stay')
    expect(locale('vi').forceOnFieldTooltip).not.toContain(
      'bộ lọc chỉ số giữ nguyên'
    )
    expect(locale('chs').forceOnFieldTooltip).not.toContain('属性筛选保持不变')
  })
})
