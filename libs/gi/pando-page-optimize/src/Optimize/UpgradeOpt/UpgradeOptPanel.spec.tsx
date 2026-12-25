import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { CharacterContext, DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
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
import { vi } from 'vitest'
import UpgradeOptPanel from './UpgradeOptPanel'

vi.mock('@genshin-optimizer/gi/ui', () => ({
  ArtifactCard: ({ artifactId }: { artifactId: string }) => (
    <div data-testid="artCard">{artifactId}</div>
  ),
  ArtifactCardObj: ({ artifact }: { artifact: { substats: Array<{key:string;value:number}> } }) => (
    <div data-testid="artCardPreview">{artifact.substats.map(s=>`${s.key}:${s.value.toFixed(1)}`).join(' ')}</div>
  ),
  ArtifactSetName: ({ setKey }: { setKey: string }) => <span>{setKey}</span>,
  ArtifactSlotName: ({ slotKey }: { slotKey: string }) => (
    <span>{slotKey}</span>
  ),
  ArtifactStatWithUnit: ({ statKey }: { statKey: string }) => <span>{statKey}</span>,
}))

const calc = genshinCalculatorWithEntries([
  ...teamData(['0']),
  ...withMember(
    '0',
    ...charData({
      key: 'Xiangling' as never,
      level: 90,
      talent: { auto: 10, skill: 10, burst: 10 },
      ascension: 6,
      constellation: 0,
    }),
    ...weaponData({
      key: 'FavoniusLance' as never,
      level: 90,
      ascension: 6,
      refinement: 1,
      location: '',
      lock: false,
    }),
    ...artifactsData([])
  ),
  enemyDebuff.common.lvl.add(100),
  enemyDebuff.common.preRes.add(0.1),
  enemyDebuff.common.defRed_.add(0),
  enemyDebuff.common.defIgn.add(0),
  enemyDebuff.reaction.amp.add(''),
  enemyDebuff.reaction.cata.add(''),
  ownBuff.common.critMode.add('avg'),
  ...pandoContextEntries({
    memberKeys: ['0'],
    activeMember: '0',
    presetActives: true,
  }),
  beta7350Entry(true),
  ...resonanceEntries({}),
]).withTag({ src: '0', dst: null, preset: TEAM_PRESET })

// Manual requestIdleCallback queue: exact scoring only advances when
// a test flushes it, so DP-first rendering and cancellation are
// observable deterministically.
type IdleCb = (deadline: { timeRemaining: () => number }) => void
let idleQueue = new Map<number, IdleCb>()
let idleSeq = 0
const cancelledIdle: number[] = []
function flushIdle(timeRemaining = 0) {
  const queued = [...idleQueue.values()]
  idleQueue.clear()
  act(() => queued.forEach((cb) => cb({ timeRemaining: () => timeRemaining })))
}
beforeEach(() => {
  idleQueue = new Map()
  cancelledIdle.length = 0
  vi.stubGlobal(
    'requestIdleCallback',
    (cb: IdleCb) => {
      const id = ++idleSeq
      idleQueue.set(id, cb)
      return id
    }
  )
  vi.stubGlobal('cancelIdleCallback', (id: number) => {
    cancelledIdle.push(id)
    idleQueue.delete(id)
  })
})
afterEach(() => vi.unstubAllGlobals())

async function renderPanel(withCandidate: boolean, candidateCount = 1, reshape = false) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  const character = database.chars.getWithInitWeapon('Xiangling')
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['', '', ''],
    activeMember: '0',
    ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
  })
  for (let i = 0; withCandidate && i < candidateCount; i++)
    database.arts.set(i === 0 ? 'artifact_elixir_flower' : `artifact_${i}`, {
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: reshape ? 20 : 0,
      slotKey: 'flower',
      mainStatKey: 'hp',
      location: '',
      lock: false,
      elixirCrafted: true,
      substats: reshape
        ? [
            { key: 'critRate_', value: 10.5 },
            { key: 'critDMG_', value: 14 },
            { key: 'atk_', value: 10.5 },
            { key: 'eleMas', value: 42 },
          ]
        : [
            { key: 'critRate_', value: 3.9 },
            { key: 'critDMG_', value: 7.8 },
            { key: 'atk_', value: 5.8 },
            { key: 'eleMas', value: 23 },
          ],
    } as never)
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'vi',
    fallbackLng: false,
    ns: ['page_optimize'],
    defaultNS: 'page_optimize',
    resources: {
      vi: {
        page_optimize: JSON.parse(
          readFileSync(
            join(
              __dirname,
              '../../../../localization/assets/locales/vi/page_optimize.json'
            ),
            'utf8'
          )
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
        <CharacterContext.Provider value={{ character }}>
          <CalcContext.Provider value={calc as unknown as Calculator}>
            <TagContext.Provider
              value={{ src: '0', dst: null, preset: TEAM_PRESET }}
            >
              <UpgradeOptPanel />
            </TagContext.Provider>
          </CalcContext.Provider>
        </CharacterContext.Provider>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

describe('UpgradeOptPanel', () => {
  test('renders ranked row with rolls + elixir badges and numbers', async () => {
    await renderPanel(true)
    expect(screen.getByTestId('upgradeOptPanel')).toBeTruthy()
    expect(screen.getAllByTestId('upgradeOptRow')).toHaveLength(1)
    expect(screen.getByTestId('upgradeOptElixirBadge').textContent).toContain(
      'Elixir'
    )
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'Còn 5 roll'
    )
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'Kỳ vọng (EV)'
    )
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'P(vượt build đang mặc)'
    )
    // ΔEV is on the row by default, not only under the ΔEV sort.
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain('ΔEV so build đang mặc:')
    // DP renders first: estimate badge + exact progress, before any
    // idle slice runs.
    expect(screen.getByTestId('upgradeOptExactBadge').textContent).toContain(
      'Ước lượng DP'
    )
    expect(
      screen.getByTestId('upgradeOptExactProgress').textContent
    ).toContain('0/1')
    flushIdle()
    expect(screen.getByTestId('upgradeOptExactBadge').textContent).toContain(
      'Chấm chính xác'
    )
    expect(screen.queryByTestId('upgradeOptExactProgress')).toBeNull()
  })

  test('exact advances in chunks of 1-2 with progress', async () => {
    await renderPanel(true, 3)
    expect(screen.getAllByTestId('upgradeOptRow')).toHaveLength(3)
    expect(
      screen.getByTestId('upgradeOptExactProgress').textContent
    ).toContain('0/3')
    // Idle time to spare: 2 in one slice.
    flushIdle(50)
    expect(
      screen
        .getAllByTestId('upgradeOptExactBadge')
        .filter((b) => b.textContent?.includes('Chấm chính xác'))
    ).toHaveLength(2)
    expect(
      screen.getByTestId('upgradeOptExactProgress').textContent
    ).toContain('2/3')
    flushIdle()
    expect(
      screen
        .getAllByTestId('upgradeOptExactBadge')
        .filter((b) => b.textContent?.includes('Chấm chính xác'))
    ).toHaveLength(3)
    expect(screen.queryByTestId('upgradeOptExactProgress')).toBeNull()
  })

  test('input change cancels in-flight exact; stale chunk cannot overwrite', async () => {
    await renderPanel(true)
    const stale = [...idleQueue.entries()][0]!
    // Toggling a filter rebuilds the DP result.
    fireEvent.click(screen.getByLabelText('Bỏ đồ đang mặc'))
    expect(cancelledIdle).toContain(stale[0])
    expect(
      screen.getByTestId('upgradeOptExactProgress').textContent
    ).toContain('0/1')
    // Invoking the stale chunk directly must not mark anything exact.
    act(() => stale[1]({ timeRemaining: () => 50 }))
    expect(screen.getByTestId('upgradeOptExactBadge').textContent).toContain(
      'Ước lượng DP'
    )
    expect(
      screen.getByTestId('upgradeOptExactProgress').textContent
    ).toContain('0/1')
    // The fresh chunk still completes.
    flushIdle()
    expect(screen.getByTestId('upgradeOptExactBadge').textContent).toContain(
      'Chấm chính xác'
    )
  })

  test('unmount cancels in-flight exact', async () => {
    const { unmount } = await renderPanel(true)
    const stale = [...idleQueue.entries()][0]!
    unmount()
    expect(cancelledIdle).toContain(stale[0])
    expect(() =>
      act(() => stale[1]({ timeRemaining: () => 50 }))
    ).not.toThrow()
  })

  test('empty state when no candidate matches', async () => {
    await renderPanel(false)
    expect(screen.queryByTestId('upgradeOptRow')).toBeNull()
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'Không có phôi'
    )
  })
})

describe('UpgradeOptPanel reshape mode', () => {
  test('reshape +20 estimated: dust/pair/estimated badges, 6 pairs expand', async () => {
    await renderPanel(true, 1, true)
    fireEvent.mouseDown(screen.getByTestId('upgradeOptMode').querySelector('[role="combobox"]')!)
    fireEvent.click(await screen.findByText('Đập lại +20 (Dust)'))
    expect(screen.getAllByTestId('upgradeOptRow')).toHaveLength(1)
    expect(screen.getByTestId('upgradeOptDustBadge').textContent).toContain(
      '1 Dust'
    )
    expect(screen.getByTestId('upgradeOptPairBadge')).toBeTruthy()
    expect(
      screen.getByTestId('upgradeOptEstimatedBadge').textContent
    ).toContain('Ước lượng thiếu dữ liệu gốc')
    expect(screen.getByTestId('upgradeOptElixirBadge').textContent).toContain(
      'cặp khóa không rõ'
    )
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'P(vượt bản gốc)'
    )
    fireEvent.click(screen.getByTestId('upgradeOptPairsToggle'))
    const pairs = screen.getByTestId('upgradeOptPairs')
    // DP-estimate note + 6 pair rows; no row starts with a stray ':'.
    expect(pairs.querySelectorAll(':scope > *')).toHaveLength(7)
    expect(pairs.textContent).toContain('ước lượng DP')
    expect(pairs.textContent).not.toContain(': Kỳ vọng')
  }, 30000)
})
