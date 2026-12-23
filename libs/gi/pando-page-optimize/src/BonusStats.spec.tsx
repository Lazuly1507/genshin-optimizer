import { SandboxStorage } from '@genshin-optimizer/common/database'
import { objKeyMap } from '@genshin-optimizer/common/util'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import {
  DatabaseContext,
  useCharacter,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import { own } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import {
  createSolverConfig,
  StatFilterTagToTag,
} from '@genshin-optimizer/gi/pando-solver'
import { compile } from '@genshin-optimizer/pando/engine'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { BonusStatsSection } from './BonusStats'

// M1c golden, production wiring end to end short of the page shell: a real
// ArtCharDatabase, the real BonusStats inputs, and the production
// CharCalcProvider calc. Hand math on Xiangling (no gear DMG bonus, so the
// DMG Bonus bucket starts at 0, base ATK 410.567, EM 96, CRIT DMG 50%):
// ATK% scales base ATK, element/move DMG% land in the one DMG Bonus bucket
// for matching hits only, CRIT DMG feeds the crit multiplier. The solver
// half detaches real Generate nodes from this same calc.
let liveCalc: Calculator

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
  database.chars.getWithInitWeapon('Xiangling')
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['', '', ''],
    activeMember: '0',
    beta7350: false,
    critMode: 'nonCrit',
  })
  return database
}

/** Stats and real formula DMG straight from the production calc. */
function Stats() {
  const calc = useContext(CalcContext)! as unknown as Calculator
  liveCalc = calc
  const formulas = calc.listFormulas(own.listing.formulas)
  const dmg = (name: string) =>
    calc.compute(formulas.find((x) => x.tag.name === name)!).val as number
  const v = (node: never) => calc.compute(node).val as number
  return (
    <div data-testid="stats">
      {[
        v(own.base.atk as never),
        v(own.final.atk as never),
        v(own.premod.atk_ as never),
        v(own.final.eleMas as never),
        v(own.final.critDMG_ as never),
        calc.withTag({ move: 'skill' }).compute(own.final.dmg_.pyro as never)
          .val as number,
        dmg('skill'),
        dmg('normal_0'),
        dmg('overloaded'),
        dmg('burning'),
        calc
          .withTag({ move: 'skill', ele: 'pyro' })
          .compute(own.formula.base as never).val as number,
        calc
          .withTag({ move: 'normal', ele: 'physical' })
          .compute(own.formula.base as never).val as number,
        calc.withTag({ ele: 'pyro' }).compute(own.formula.shield as never)
          .val as number,
        v(own.trans.critRate_.burning as never),
        v(own.final.critRate_.burning as never),
        calc
          .withTag({ trans: 'lunarcharged', ele: 'electro' })
          .compute(own.formula.transCrit as never).val as number,
      ].join('|')}
    </div>
  )
}

function Harness() {
  const team = usePandoTeam('Xiangling')!
  const character = useCharacter('Xiangling')!
  return (
    <CharCalcProvider character={character} pandoTeam={team}>
      <BonusStatsSection characterKey="Xiangling" pandoTeam={team} />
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
  screen.getByTestId('stats').textContent!.split('|').map(Number) as number[]
/** NumberInputLazy commits on blur. */
const setInput = (label: string, value: string) => {
  const input = screen.getByLabelText(label)
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
}

const [
  B_ATK,
  F_ATK,
  ATK_,
  EM,
  CD,
  DMG_,
  SKILL,
  NORMAL,
  OVERLOADED,
  BURNING,
  BASE_SKILL,
  BASE_NORMAL,
  SHIELD_PYRO,
  TRANS_CR_BURNING,
  ,
  LUNARCHARGED,
] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const

/** One Generate score: real detached solver nodes from the live calc. */
function solverScore(tag: object): number {
  const art = (slotKey: ArtifactSlotKey): ICachedArtifact =>
    ({
      id: `${slotKey}-a`,
      slotKey,
      setKey: 'GladiatorsFinale',
      mainStatKey:
        slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
      mainStatVal: 100,
      substats: [{ key: 'eleMas', value: 0 }],
      level: 20,
      rarity: 5,
      location: '',
      lock: false,
    }) as ICachedArtifact
  const cfg = createSolverConfig({
    calc: liveCalc,
    frames: [{ tag: tag as never, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: 'FavoniusLance',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      } as ICachedWeapon,
    ],
    artsBySlot: objKeyMap(allArtifactSlotKeys, (s) => [art(s)]),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
  const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
  return evaluate(cfg.candidates.map((c) => c[0]))[0]!
}

// Real calc rebuilds on every input; 5s is not enough under parallel load.
describe('manual bonus stats (M1c)', { timeout: 60_000 }, () => {
  test('UI add/edit/remove, hand-math goldens, element independence, solver once', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    const team = () => database.pandoTeams.get('Xiangling')!
    const set = (k: never, v: number | undefined) =>
      act(() => database.pandoTeams.setBonusStat('Xiangling', k, v))
    const base = stats()
    expect(base[B_ATK]).toBeCloseTo(410.56718152, 6)
    expect(base.slice(2, 6)).toEqual([0, 96, 0.5, 0])
    expect(base[SKILL]).toBeCloseTo(340.5506966523053, 6)
    expect(screen.getByText('Buff Khác')).toBeTruthy()
    expect(screen.getByText(/thức ăn, chúc phúc La Hoàn/)).toBeTruthy()

    // Add ATK% through the real select, then type 20 (percent points).
    fireEvent.mouseDown(screen.getByLabelText('Thêm chỉ số'))
    fireEvent.click(screen.getByRole('option', { name: 'Tấn Công (%)' }))
    expect(team().bonusStats).toEqual({ atk_: 0 })
    expect(stats()).toEqual(base) // zero row injects nothing
    setInput('Tấn Công (%)', '20')
    expect(team().bonusStats).toEqual({ atk_: 20 })
    // 410.567 * 1.2 = 492.681; ATK-scaling DMG x1.2 exactly.
    expect(stats()[F_ATK]).toBeCloseTo(base[B_ATK]! * 1.2, 6)
    expect(stats()[ATK_]).toBe(0.2)
    expect(stats()[SKILL]! / base[SKILL]!).toBeCloseTo(1.2, 9)
    expect(stats()[NORMAL]! / base[NORMAL]!).toBeCloseTo(1.2, 9)

    // Base ATK +100 under ATK% 20: +120 final, not +100 (base tier).
    set('base_atk' as never, 100)
    expect(stats()[B_ATK]).toBeCloseTo(base[B_ATK]! + 100, 6)
    expect(stats()[F_ATK]).toBeCloseTo((base[B_ATK]! + 100) * 1.2, 6)
    set('base_atk' as never, undefined)
    set('atk_' as never, undefined)
    expect(stats()).toEqual(base)

    // Flat ATK / EM: exact stats; EM alone moves no non-reaction DMG.
    set('atk' as never, 311)
    expect(stats()[F_ATK]).toBeCloseTo(base[F_ATK]! + 311, 6)
    set('atk' as never, undefined)
    set('eleMas' as never, 100)
    expect(stats()[EM]).toBe(196)
    expect(stats()[SKILL]).toBe(base[SKILL])

    // Solver: EM frame from the same calc gains exactly 100 — the custom
    // sheet is neither detached away nor applied twice in Generate.
    const emTag = StatFilterTagToTag({ qt: 'final', q: 'eleMas' })
    const solverEm = solverScore(emTag)
    set('eleMas' as never, undefined)
    expect(solverEm - solverScore(emTag)).toBe(100)
    expect(stats()).toEqual(base)

    // Pyro DMG% 30: Pyro skill x1.30, Physical normal bit-for-bit same.
    // Hydro DMG% 30: nothing moves at all.
    set('pyro_dmg_' as never, 30)
    expect(stats()[DMG_]).toBe(0.3)
    expect(stats()[SKILL]).toBeCloseTo(442.7159056479969, 6)
    expect(stats()[SKILL]! / base[SKILL]!).toBeCloseTo(1.3, 9)
    expect(stats()[NORMAL]).toBe(base[NORMAL])
    const pyroTag = StatFilterTagToTag({
      qt: 'final',
      q: 'dmg_',
      ele: 'pyro',
    } as never)
    const solverPyro = solverScore(pyroTag)
    set('pyro_dmg_' as never, undefined)
    // Detached Generate node: Pyro DMG bucket +0.30 exactly, once. (A
    // full DMG frame on this dummy candidate set is NaN — missing gear
    // stat keys — so the bucket node is the honest solver check here;
    // preview DMG above already proves the x1.30.)
    expect(solverPyro - solverScore(pyroTag)).toBeCloseTo(0.3, 9)
    set('hydro_dmg_' as never, 30)
    expect(stats()).toEqual(base)
    set('hydro_dmg_' as never, undefined)

    // Move and all DMG%: skill-only x1.25; all x1.10 on both hits.
    set('skill_dmg_' as never, 25)
    expect(stats()[SKILL]! / base[SKILL]!).toBeCloseTo(1.25, 9)
    expect(stats()[NORMAL]).toBe(base[NORMAL])
    set('skill_dmg_' as never, undefined)
    set('all_dmg_' as never, 10)
    expect(stats()[SKILL]! / base[SKILL]!).toBeCloseTo(1.1, 9)
    expect(stats()[NORMAL]! / base[NORMAL]!).toBeCloseTo(1.1, 9)
    set('all_dmg_' as never, undefined)

    // CRIT DMG +50 in crit mode: (1+1.0)/(1+0.5) = 4/3.
    act(() => database.pandoTeams.set('Xiangling', { critMode: 'crit' }))
    const crit = stats()
    set('critDMG_' as never, 50)
    expect(stats()[CD]).toBe(1)
    expect(stats()[SKILL]).toBeCloseTo(681.1013933046106, 6)
    expect(stats()[SKILL]! / crit[SKILL]!).toBeCloseTo(4 / 3, 9)

    // Remove through the real button: back to the crit baseline exactly.
    fireEvent.click(
      screen.getByRole('button', { name: 'Xóa Sát Thương Bạo Kích (%)' })
    )
    expect(team().bonusStats).toEqual({})
    expect(stats()).toEqual(crit)
  })

  test('scoped groups: dmgInc, reaction DMG%, scoped CRIT, no leak/double', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    const team = () => database.pandoTeams.get('Xiangling')!
    const set = (k: never, v: number | undefined) =>
      act(() => database.pandoTeams.setBonusStat('Xiangling', k, v))
    const base = stats()
    expect(base[OVERLOADED]).toBeGreaterThan(0)
    expect(base[BURNING]).toBeGreaterThan(0)

    // Picker: pattern labels + group headers, no per-stat locale keys.
    fireEvent.mouseDown(screen.getByLabelText('Thêm chỉ số'))
    for (const name of [
      'Sát Thương Cộng Phẳng Kỹ Năng Nguyên Tố',
      'Sát Thương Cộng Phẳng Quá Tải',
      'Tăng Sát Thương Quá Tải (%)',
      'Tỷ Lệ Bạo Kích Hỏa (%)',
      'Tỷ Lệ Bạo Kích Sum Suê (%)',
    ])
      expect(screen.getByRole('option', { name })).toBeTruthy()
    expect(screen.getByText('Sát Thương Cộng Phẳng')).toBeTruthy()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })

    // Move flat: formula.base in skill context +1000 exactly, the
    // physical normal base and listing bit-for-bit unchanged.
    set('skill_dmgInc' as never, 1000)
    expect(stats()[BASE_SKILL]).toBeCloseTo(base[BASE_SKILL]! + 1000, 6)
    expect(stats()[BASE_NORMAL]).toBe(base[BASE_NORMAL])
    expect(stats()[SKILL]).toBeGreaterThan(base[SKILL]!)
    expect(stats()[NORMAL]).toBe(base[NORMAL])
    expect(stats()[OVERLOADED]).toBe(base[OVERLOADED])
    set('skill_dmgInc' as never, undefined)
    expect(stats()).toEqual(base)

    // Element flat: Pyro skill base +500; pinned leak — the Pyro shield
    // formula carries the ele tag, so it rises by the same flat 500
    // (shield_ is 0). Physical normal untouched.
    set('pyro_dmgInc' as never, 500)
    expect(stats()[BASE_SKILL]).toBeCloseTo(base[BASE_SKILL]! + 500, 6)
    expect(stats()[SHIELD_PYRO]).toBeCloseTo(base[SHIELD_PYRO]! + 500, 6)
    expect(stats()[BASE_NORMAL]).toBe(base[BASE_NORMAL])
    expect(stats()[NORMAL]).toBe(base[NORMAL])
    set('pyro_dmgInc' as never, undefined)
    expect(stats()).toEqual(base)

    // Transformative flat: after the EM curve, before RES (10%):
    // +1000 x 0.9 on Overloaded only.
    set('overloaded_dmgInc' as never, 1000)
    expect(stats()[OVERLOADED]).toBeCloseTo(base[OVERLOADED]! + 900, 6)
    expect(stats()[BURNING]).toBe(base[BURNING])
    expect(stats()[SKILL]).toBe(base[SKILL])
    set('overloaded_dmgInc' as never, undefined)
    expect(stats()).toEqual(base)

    // Reaction DMG% (transformative): additive with the EM curve
    // 16x96/2096, and the DMG Bonus bucket stays 0 — no double count.
    const emCurve = (16 * 96) / 2096
    set('overloaded_dmg_' as never, 50)
    expect(stats()[OVERLOADED]! / base[OVERLOADED]!).toBeCloseTo(
      (1 + emCurve + 0.5) / (1 + emCurve),
      9
    )
    expect(stats()[DMG_]).toBe(0)
    expect(stats()[SKILL]).toBe(base[SKILL])
    // Solver: detached final.dmg_ in trans context gains exactly 0.5.
    const transTag = {
      et: 'own',
      sheet: 'agg',
      src: '0',
      qt: 'final',
      q: 'dmg_',
      trans: 'overloaded',
    }
    const solverTrans = solverScore(transTag)
    set('overloaded_dmg_' as never, undefined)
    expect(solverTrans - solverScore(transTag)).toBeCloseTo(0.5, 9)
    expect(stats()).toEqual(base)

    // Reaction DMG% (amplifying): Vaporize bonus additive with the amp
    // EM curve (25/9)x96/1496 on the Pyro skill, bucket still 0.
    act(() => database.pandoTeams.set('Xiangling', { amp: 'vaporize' }))
    const vap = stats()
    const ampCurve = ((25 / 9) * 96) / 1496
    set('vaporize_dmg_' as never, 50)
    expect(stats()[SKILL]! / vap[SKILL]!).toBeCloseTo(
      (1 + ampCurve + 0.5) / (1 + ampCurve),
      9
    )
    expect(stats()[DMG_]).toBe(0)
    set('vaporize_dmg_' as never, undefined)
    act(() => database.pandoTeams.set('Xiangling', { amp: '' }))
    expect(stats()).toEqual(base)

    // Scoped CRIT Rate in avg mode (base CR 5%, CD 50%): element and
    // move scope move only the Pyro skill, by (1+0.25x0.5)/(1+0.05x0.5).
    act(() => database.pandoTeams.set('Xiangling', { critMode: 'avg' }))
    const avg = stats()
    const critRatio = (1 + 0.25 * 0.5) / (1 + 0.05 * 0.5)
    for (const key of ['pyro_critRate_', 'skill_critRate_']) {
      set(key as never, 20)
      expect(stats()[SKILL]! / avg[SKILL]!).toBeCloseTo(critRatio, 9)
      expect(stats()[NORMAL]).toBe(avg[NORMAL])
      set(key as never, undefined)
      expect(stats()).toEqual(avg)
    }
    // Crittable transformative CRIT: Burning base trans CRIT Rate is 0
    // (classic reactions ignore the character's own CRIT, rate and DMG
    // alike), so the +50 lands in the bucket exactly and the skill is
    // untouched; the avg hit itself needs a reaction CRIT DMG writer
    // (kit-side) before it can move.
    expect(avg[TRANS_CR_BURNING]).toBe(0)
    set('burning_critRate_' as never, 50)
    expect(stats()[TRANS_CR_BURNING]).toBe(0.5)
    expect(stats()[SKILL]).toBe(avg[SKILL])
    set('burning_critRate_' as never, undefined)
    expect(stats()).toEqual(avg)
    // Lunar/Stellar take standard CRIT, so their scoped rate moves the
    // avg hit by the same ratio as the skill above.
    expect(avg[LUNARCHARGED]).toBeGreaterThan(0)
    set('lunarcharged_critRate_' as never, 20)
    expect(stats()[LUNARCHARGED]! / avg[LUNARCHARGED]!).toBeCloseTo(
      critRatio,
      9
    )
    expect(stats()[SKILL]).toBe(avg[SKILL])
    set('lunarcharged_critRate_' as never, undefined)
    expect(stats()).toEqual(avg)

    // all_dmgInc is rejected even when cast past the type: the DB drops
    // it on write and the calc never sees it.
    set('all_dmgInc' as never, 500)
    expect(team().bonusStats).toEqual({})
    expect(stats()).toEqual(avg)
  })

  test('labels localized in en/chs', async () => {
    for (const [lng, title, add] of [
      ['en', 'Other Buffs', 'Add stat'],
      ['chs', '其他增益', '添加属性'],
    ] as const) {
      const database = setupDatabase()
      database.pandoTeams.setBonusStat('Xiangling', 'pyro_dmg_', 30)
      database.pandoTeams.setBonusStat('Xiangling', 'pyro_critRate_', 20)
      const { unmount } = await renderIn(lng, database)
      expect(screen.getByText(title)).toBeTruthy()
      expect(screen.getByLabelText(add)).toBeTruthy()
      expect(
        screen.getByLabelText(lng === 'en' ? 'Pyro DMG (%)' : '火伤害 (%)')
      ).toBeTruthy()
      expect(
        screen.getByLabelText(
          lng === 'en' ? 'Pyro CRIT Rate (%)' : '火暴击率 (%)'
        )
      ).toBeTruthy()
      unmount()
    }
  })
})
