import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import {
  DatabaseContext,
  useCharacter,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import { enemy, own } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { EnemyStatsSection } from './EnemyStats'

// M1b golden, production wiring end to end short of the page shell: a real
// ArtCharDatabase, the real EnemyStats inputs, and the production
// CharCalcProvider calc (the same calc the optimizer consumes, so preview
// and Generate share the RES). `custom('res')` in gi/formula is the game
// curve, checked here through real Xiangling DMG, not restated:
//   RES < 0:        1 - RES/2      (shred below 0 is halved)
//   0 <= RES < .75: 1 - RES
//   RES >= .75:     1 / (1 + 4*RES)
// Viridescent Venerer 4pc is -40% RES to the swirled element only.

const locale = (l: string) =>
  JSON.parse(
    readFileSync(
      join(
        __dirname,
        `../../localization/assets/locales/${l}/page_optimize.json`
      ),
      'utf8'
    )
  ) as Record<string, string>

function setupDatabase() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['Xiangling', 'Sucrose'] as const)
    database.chars.getWithInitWeapon(key)
  ;(
    [
      { slotKey: 'flower', mainStatKey: 'hp' },
      { slotKey: 'plume', mainStatKey: 'atk' },
      { slotKey: 'sands', mainStatKey: 'enerRech_' },
      { slotKey: 'goblet', mainStatKey: 'hp_' },
    ] as const
  ).forEach(({ slotKey, mainStatKey }, i) =>
    database.arts.set(`artifact_Sucrose_${i}`, {
      setKey: 'ViridescentVenerer',
      rarity: 5,
      level: 0,
      slotKey,
      mainStatKey,
      substats: [],
      location: 'Sucrose',
      lock: false,
    } as never)
  )
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['Sucrose', '', ''],
    activeMember: '0',
    beta7350: false,
    critMode: 'nonCrit',
  })
  return database
}

/** Enemy RES and real formula DMG straight from the production calc. */
function Stats() {
  const calc = useContext(CalcContext)! as unknown as Calculator
  const formulas = calc.listFormulas(own.listing.formulas)
  const dmg = (name: string) =>
    calc.compute(formulas.find((x) => x.tag.name === name)!).val as number
  const v = (node: never) => calc.compute(node).val as number
  return (
    <div data-testid="stats">
      {[
        v(enemy.common.preRes.pyro as never),
        v(enemy.common.postRes.pyro as never),
        v(enemy.common.preRes.hydro as never),
        v(enemy.common.postRes.hydro as never),
        dmg('skill'), // Pyro
        dmg('normal_0'), // Physical
      ].join('|')}
    </div>
  )
}

function Harness() {
  const team = usePandoTeam('Xiangling')!
  const character = useCharacter('Xiangling')!
  return (
    <CharCalcProvider character={character} pandoTeam={team}>
      <EnemyStatsSection characterKey="Xiangling" pandoTeam={team} />
      <Stats />
    </CharCalcProvider>
  )
}

async function renderIn(lng: string, database: ArtCharDatabase) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng,
    fallbackLng: false,
    ns: ['page_optimize'],
    defaultNS: 'page_optimize',
    resources: { [lng]: { page_optimize: locale(lng) } },
    react: { useSuspense: false },
  })
  return render(
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider
        value={{ database, databases: [database], setDatabase: () => {} }}
      >
        <Harness />
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

const stats = () =>
  screen.getByTestId('stats').textContent!.split('|').map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
/** NumberInputLazy commits on blur. */
const setInput = (label: string, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}

// Real calc rebuilds on every input; 5s is not enough under parallel load.
describe('per-element enemy RES (M1b)', { timeout: 60_000 }, () => {
  test('three RES thresholds, element independence and immunity through the real inputs and calc', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    const team = () => database.pandoTeams.get('Xiangling')!

    // Fully localized: eight RES inputs, no leftover hard-coded English.
    for (const label of [
      'Cấp Địch',
      'Giảm Phòng Ngự (%)',
      'Bỏ Qua Phòng Ngự (%)',
      'Kháng Vật Lý (%)',
      'Kháng Phong (%)',
      'Kháng Nham (%)',
      'Kháng Lôi (%)',
      'Kháng Thủy (%)',
      'Kháng Hỏa (%)',
      'Kháng Băng (%)',
      'Kháng Thảo (%)',
      'Phản ứng khuếch đại',
      'Phản ứng Sinh Trưởng',
    ])
      expect(screen.getByLabelText(label), label).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Miễn Nhiễm' })).toHaveLength(
      8
    )
    for (const hard of ['Enemy Lvl', 'RES', 'DEF shred', 'DEF ignore', 'Amp'])
      expect(screen.queryByLabelText(hard)).toBeNull()

    const [, , , , skill0, normal0] = stats()
    expect(stats().slice(0, 4)).toEqual([0.1, 0.9, 0.1, 0.9])
    expect(skill0).toBeGreaterThan(0)
    expect(normal0).toBeGreaterThan(0)
    // Percent in the input, fraction in the DB.
    expect(
      (screen.getByLabelText('Kháng Hỏa (%)') as HTMLInputElement).value
    ).toBe('10')

    // Independence by configuration: Hydro 10% -> 50% moves Hydro only;
    // Pyro skill and Physical normal are bit-for-bit unchanged.
    setInput('Kháng Thủy (%)', '50')
    expect(team().enemyRes).toMatchObject({ hydro: 0.5, pyro: 0.1 })
    expect(stats()).toEqual([0.1, 0.9, 0.5, 0.5, skill0, normal0])

    // Independence by shred: Sucrose VV swirls Hydro (-40%): 0.5 -> 0.1,
    // Pyro DMG still untouched.
    const vv = (condKey: string, on: number) =>
      act(() =>
        database.pandoTeams.setConditional(
          'Xiangling',
          'ViridescentVenerer',
          condKey,
          '1',
          null,
          on
        )
      )
    vv('swirlhydro', 1)
    expect(stats()[2]).toBeCloseTo(0.1, 12)
    expect(stats()[4]).toBe(skill0)
    vv('swirlhydro', 0)

    // Below 0, halved: VV swirls Pyro, 0.1 - 0.4 = -0.3 -> 1 + 0.15 = 1.15.
    vv('swirlpyro', 1)
    expect(stats()[0]).toBeCloseTo(-0.3, 12)
    expect(stats()[1]).toBeCloseTo(1.15, 12)
    expect(stats()[4]).toBeCloseTo((skill0 * 1.15) / 0.9, 6)
    expect(stats()[5]).toBe(normal0)

    // 0-75%: base 70% - 40% VV = 0.3 -> 0.7.
    setInput('Kháng Hỏa (%)', '70')
    expect(team().enemyRes.pyro).toBe(0.7)
    expect(stats()[0]).toBeCloseTo(0.3, 12)
    expect(stats()[1]).toBeCloseTo(0.7, 12)
    expect(stats()[4]).toBeCloseTo((skill0 * 0.7) / 0.9, 6)

    // The 75% seam: base 115% - 40% = 0.75 -> 1/(1+3) = 0.25.
    setInput('Kháng Hỏa (%)', '115')
    expect(stats()[0]).toBeCloseTo(0.75, 12)
    expect(stats()[1]).toBeCloseTo(0.25, 12)

    // Above 75%: base 150% - 40% = 1.1 -> 1/(1+4.4) = 1/5.4.
    setInput('Kháng Hỏa (%)', '150')
    expect(stats()[0]).toBeCloseTo(1.1, 12)
    expect(stats()[1]).toBeCloseTo(1 / 5.4, 12)
    expect(stats()[4]).toBeCloseTo(skill0 / 5.4 / 0.9, 6)
    expect(stats()[5]).toBe(normal0)

    // Physical has its own RES: 70% (a Ruin Guard) -> normal * 0.3/0.9,
    // Pyro skill untouched.
    const skillHighRes = stats()[4]
    setInput('Kháng Vật Lý (%)', '70')
    expect(stats()[5]).toBeCloseTo((normal0 * 0.3) / 0.9, 6)
    expect(stats()[4]).toBe(skillHighRes)
    setInput('Kháng Vật Lý (%)', '10')

    // Immunity (Pyro is the 6th element): 0 Pyro DMG even with VV on,
    // Physical unaffected; unticking restores the 10% default.
    fireEvent.click(screen.getAllByRole('button', { name: 'Miễn Nhiễm' })[5]!)
    expect(team().enemyRes.pyro).toBe(Number.MAX_VALUE)
    expect(stats()[1]).toBe(0)
    expect(stats()[4]).toBe(0)
    expect(stats()[5]).toBe(normal0)
    fireEvent.click(screen.getAllByRole('button', { name: 'Miễn Nhiễm' })[5]!)
    expect(team().enemyRes.pyro).toBe(0.1)
    expect(stats()[1]).toBeCloseTo(1.15, 12)

    // DEF inputs are percent too, stored as fractions.
    setInput('Giảm Phòng Ngự (%)', '30')
    setInput('Bỏ Qua Phòng Ngự (%)', '60')
    expect(team()).toMatchObject({ enemyDefRed_: 0.3, enemyDefIgn: 0.6 })
  })

  test('labels render from the real en and chs locales, reaction names included', async () => {
    const en = await renderIn('en', setupDatabase())
    for (const label of [
      'Enemy Level',
      'Physical RES (%)',
      'Pyro RES (%)',
      'Dendro RES (%)',
      'Amplifying reaction',
      'Catalyze reaction',
    ])
      expect(screen.getByLabelText(label), label).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Immunity' })).toHaveLength(8)
    en.unmount()

    await renderIn('chs', setupDatabase())
    for (const label of [
      '敌人等级',
      '物理抗性 (%)',
      '火抗性 (%)',
      '草抗性 (%)',
    ])
      expect(screen.getByLabelText(label), label).toBeTruthy()
    expect(screen.getAllByRole('button', { name: '免疫' })).toHaveLength(8)

    // Reaction option names exist in all three locales (no raw keys).
    for (const l of ['vi', 'en', 'chs']) {
      const d = locale(l)
      for (const k of [
        'reaction_vaporize',
        'reaction_melt',
        'reaction_spread',
        'reaction_aggravate',
        'enemyReactionNone',
      ])
        expect(d[k], `${l}.${k}`).toBeTruthy()
    }
    expect(locale('vi').reaction_vaporize).toBe('Bốc Hơi')
    expect(locale('chs').reaction_aggravate).toBe('超激化')
  })
})
