import { SandboxStorage } from '@genshin-optimizer/common/database'
import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  DatabaseContext,
  PandoOptConfigContext,
  PandoOptConfigProvider,
  useCharacter,
  useDatabase,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import {
  createOptimizeConfig,
  StatFilterTagToTag,
} from '@genshin-optimizer/gi/pando-solver'
import { compile } from '@genshin-optimizer/pando/engine'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { ArtFilter } from './ArtFilter'
import { filterArtsBySlot } from './artSearchSet'
import { ArtExclusionButton, ExcludeArtsSection } from './ExcludeArts'

// M1d golden, production wiring short of the Web Worker: a real
// ArtCharDatabase, the real exclusion controls, the production
// CharCalcProvider calc, and the production createOptimizeConfig. The
// Worker class is not exported and jsdom has no Web Workers, so the
// returned config is solved exhaustively in the test — every candidate
// combination the filter groups allow, scored by the compiled solver
// nodes — which is strictly stronger than sampling worker results:
// an excluded id is absent from candidates, groups and the best build.
let liveCalc: Calculator
let optConfigId = ''

const json = (path: string) =>
  JSON.parse(readFileSync(join(__dirname, path), 'utf8'))

const MAIN: Record<ArtifactSlotKey, string> = {
  flower: 'hp',
  plume: 'atk',
  sands: 'atk_',
  goblet: 'atk_',
  circlet: 'critRate_',
}

function setupDatabase() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['Xiangling', 'Bennett', 'Nahida'] as const)
    database.chars.getWithInitWeapon(key)
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['', '', ''],
    activeMember: '0',
    beta7350: false,
  })
  optConfigId = database.pandoTeams.get('Xiangling')!.optConfigId!
  const art = (
    id: string,
    slotKey: ArtifactSlotKey,
    location: string,
    substats: { key: string; value: number }[] = []
  ) =>
    database.arts.set(id, {
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 20,
      slotKey,
      mainStatKey: MAIN[slotKey],
      substats,
      location,
      lock: false,
    } as never)
  for (const slot of allArtifactSlotKeys) art(`artifact_base_${slot}`, slot, '')
  // Bennett wears the best flower and circlet, Nahida the second flower,
  // Xiangling a middling plume, and the best plume sits unequipped.
  art('artifact_bennett_flower', 'flower', 'Bennett', [
    { key: 'atk', value: 90 },
  ])
  art('artifact_bennett_circlet', 'circlet', 'Bennett', [
    { key: 'atk', value: 50 },
  ])
  art('artifact_nahida_flower', 'flower', 'Nahida', [{ key: 'atk', value: 30 }])
  art('artifact_self_plume', 'plume', 'Xiangling', [{ key: 'atk_', value: 5 }])
  art('artifact_strong_plume', 'plume', '', [{ key: 'atk_', value: 20 }])
  return database
}

function Harness() {
  const database = useDatabase()
  const character = useCharacter('Xiangling')!
  const { optConfig } = useContext(PandoOptConfigContext)
  const arts = useDataManagerValues(database.arts)
  liveCalc = useContext(CalcContext)! as unknown as Calculator
  return (
    <CharacterContext.Provider value={{ character }}>
      <ArtFilter artsBySlot={filterArtsBySlot(arts, optConfig, 'Xiangling')} />
      <ExcludeArtsSection />
      <div data-testid="build">
        <ArtExclusionButton artifactId="artifact_strong_plume" />
      </div>
    </CharacterContext.Provider>
  )
}

function Root() {
  const team = usePandoTeam('Xiangling')!
  const character = useCharacter('Xiangling')!
  return (
    <CharCalcProvider character={character} pandoTeam={team}>
      <PandoOptConfigProvider optConfigId={optConfigId}>
        <Harness />
      </PandoOptConfigProvider>
    </CharCalcProvider>
  )
}

async function renderIn(lng: string, database: ArtCharDatabase) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng,
    fallbackLng: false,
    ns: ['page_optimize', 'charNames_gen'],
    defaultNS: 'page_optimize',
    resources: {
      [lng]: {
        page_optimize: json(
          `../../../localization/assets/locales/${lng}/page_optimize.json`
        ),
        charNames_gen: json(
          `../../../dm-localization/assets/locales/${lng}/charNames_gen.json`
        ),
      },
    },
    react: { useSuspense: false },
  })
  return render(
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider
        value={{ database, databases: [database], setDatabase: () => {} }}
      >
        <Root />
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

describe('artifact exclusions (M1d)', { timeout: 60_000 }, () => {
  test('location locks, per-art exclusion, empty set, exact restore', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    const config = () => database.pandoOptConfigs.get(optConfigId)!
    const arts = () => [...database.arts.values]
    const searchIds = () =>
      Object.fromEntries(
        Object.entries(filterArtsBySlot(arts(), config(), 'Xiangling')).map(
          ([slot, list]) => [slot, list.map((a) => a.id)]
        )
      )
    const weapon = database.weapons.get(
      database.chars.get('Xiangling')!.equippedWeapon
    )!
    const cfg = (allowRainbow: boolean) =>
      createOptimizeConfig({
        calc: liveCalc,
        frames: [
          {
            tag: StatFilterTagToTag({ qt: 'final', q: 'atk' }),
            multiplier: 1,
          },
        ],
        statFilters: [],
        setFilter2: [],
        setFilter4: [],
        allowRainbow,
        weapons: [weapon],
        artsBySlot: filterArtsBySlot(arts(), config(), 'Xiangling'),
        numWorkers: 1,
        numOfBuilds: 5,
        setProgress: () => {},
      })
    /** Exhaustive best build of the production config. */
    const best = () => {
      const c = cfg(true)!
      const evaluate = compile(c.nodes, 'q', c.candidates.length)
      let top: { ids: string[]; value: number } | undefined
      const walk = (i: number, picked: (typeof c.candidates)[0]) => {
        if (i === c.candidates.length) {
          const value = evaluate(picked)[0]!
          if (!top || value > top.value)
            top = { ids: picked.map((x) => x.id as string), value }
          return
        }
        for (const cnd of c.candidates[i]!) walk(i + 1, [...picked, cnd])
      }
      walk(0, [])
      return top!
    }
    const setConfig = (patch: object) =>
      act(() => database.pandoOptConfigs.set(optConfigId, patch as never))

    // Pre-M1d default: useEquipped off, no exclusions. Other characters'
    // pieces are out, own and unequipped are in; the UI says locks are
    // inert until useEquipped is on.
    expect(config().excludedLocations).toEqual([])
    expect(
      screen.getByText(/khóa ở đây sẽ có tác dụng khi bật lại/)
    ).toBeTruthy()
    expect(searchIds().flower).toEqual(['artifact_base_flower'])
    expect(searchIds().plume).toContain('artifact_self_plume')
    expect(best().ids).toContain('artifact_strong_plume')
    expect(best().ids).toContain('artifact_base_flower')

    // useEquipped on: Bennett's pieces win flower and circlet.
    setConfig({ useEquipped: true })
    const unlocked = searchIds()
    const unlockedBest = best()
    expect(unlockedBest.ids).toContain('artifact_bennett_flower')
    expect(unlockedBest.ids).toContain('artifact_bennett_circlet')
    expect(unlockedBest.ids).toContain('artifact_strong_plume')

    // Lock Bennett through the real chip: both his pieces leave the
    // search, candidates and rainbow-off filter groups; Nahida's flower
    // becomes best and total ATK drops by exactly his flat-ATK substats
    // minus hers (accurate roll values, as the solver reads them).
    fireEvent.click(screen.getByRole('button', { name: /Bennett/ }))
    expect(config().excludedLocations).toEqual(['Bennett'])
    expect(searchIds().flower).toEqual([
      'artifact_base_flower',
      'artifact_nahida_flower',
    ])
    expect(searchIds().circlet).toEqual(['artifact_base_circlet'])
    const lockedCfg = cfg(false)!
    const candidateIds = lockedCfg.candidates.flat().map((c) => c.id)
    expect(candidateIds).not.toContain('artifact_bennett_flower')
    expect(candidateIds).not.toContain('artifact_bennett_circlet')
    for (const group of lockedCfg.filter ?? []) {
      expect(group.has('artifact_bennett_flower')).toBe(false)
      expect(group.has('artifact_bennett_circlet')).toBe(false)
    }
    const lockedBest = best()
    expect(lockedBest.ids).toContain('artifact_nahida_flower')
    const flatAtk = (id: string) =>
      database.arts
        .get(id)!
        .substats.filter((x) => x.key === 'atk')
        .reduce((sum, x) => sum + (x.accurateValue || x.value), 0)
    expect(unlockedBest.value - lockedBest.value).toBeCloseTo(
      flatAtk('artifact_bennett_flower') +
        flatAtk('artifact_bennett_circlet') -
        flatAtk('artifact_nahida_flower'),
      6
    )
    expect(unlockedBest.value - lockedBest.value).toBeCloseTo(109.5, 6)

    // Exclude the strong plume from the build button: it leaves the
    // search even though it is unequipped, own plume wins instead.
    fireEvent.click(
      within(screen.getByTestId('build')).getByRole('button', {
        name: 'Loại trừ thánh di vật này',
      })
    )
    expect(config().artExclusion).toEqual(['artifact_strong_plume'])
    expect(config().useExcludedArts).toBe(false)
    expect(searchIds().plume).not.toContain('artifact_strong_plume')
    expect(
      cfg(true)!
        .candidates.flat()
        .map((c) => c.id)
    ).not.toContain('artifact_strong_plume')
    expect(best().ids).toContain('artifact_self_plume')
    expect(screen.getByText('Thánh Di Vật Bị Loại Trừ (1)')).toBeTruthy()

    // Temporary use-excluded: the plume returns, Bennett stays locked.
    fireEvent.click(
      screen.getByRole('button', { name: /Tạm dùng cả thánh di vật/ })
    )
    expect(best().ids).toContain('artifact_strong_plume')
    expect(searchIds().flower).not.toContain('artifact_bennett_flower')

    // Clear everything through the UI: search set and best build are
    // exactly the pre-exclusion ones, order included.
    fireEvent.click(screen.getByRole('button', { name: 'Mở khóa tất cả' }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ loại trừ tất cả' }))
    expect(config().excludedLocations).toEqual([])
    expect(config().artExclusion).toEqual([])
    expect(config().useExcludedArts).toBe(false)
    expect(searchIds()).toEqual(unlocked)
    expect(best()).toEqual(unlockedBest)

    // A stale self-lock never locks out the optimized character.
    setConfig({ excludedLocations: ['Xiangling'] })
    expect(searchIds().plume).toContain('artifact_self_plume')
    setConfig({ excludedLocations: [] })

    // Exclude every flower: empty slot, config null (Generate disabled),
    // and the filter card says so instead of crashing or hanging.
    setConfig({
      artExclusion: [
        'artifact_base_flower',
        'artifact_bennett_flower',
        'artifact_nahida_flower',
      ],
    })
    expect(searchIds().flower).toEqual([])
    expect(cfg(true)).toBeNull()
    expect(cfg(false)).toBeNull()
    expect(
      screen.getByText(/không còn món nào sau bộ lọc\/loại trừ/)
    ).toBeTruthy()
  })

  test('labels localized in en/chs', async () => {
    for (const [lng, title, lockAll] of [
      ['en', 'Lock Artifacts by Character', 'Lock all'],
      ['chs', '按角色锁定圣遗物', '全部锁定'],
    ] as const) {
      const database = setupDatabase()
      const { unmount } = await renderIn(lng, database)
      expect(screen.getByText(title)).toBeTruthy()
      expect(screen.getByRole('button', { name: lockAll })).toBeTruthy()
      unmount()
    }
  })
})
