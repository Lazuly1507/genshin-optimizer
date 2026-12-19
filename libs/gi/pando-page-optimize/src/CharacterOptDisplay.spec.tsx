import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { ICachedCharacter } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { CharacterContext, DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import { act, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { CharacterOptDisplay } from './CharacterOptDisplay'
import { OptimizePageProvider } from './context/OptimizePageContext'

// CharacterOptDisplay itself, the DB, i18n, the page/section contexts and
// ForceOnFieldContextNote (with its real pandoTeamForceOnFieldPreset
// derivation) are production code. Only the heavy sibling sections and the
// formula-ui displays are stubbed: they need a calc, sheets and generated
// builds, and none of them decides whether the sticky note shows.
vi.mock('@genshin-optimizer/gi/formula-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ArtSheetDisplay: () => null,
  CharacterCard: () => null,
  CharacterEditor: () => null,
  CharSheetDisplay: () => null,
  CharStatsDisplay: () => <div data-testid="stickyStatsTable" />,
  EquippedGrid: () => null,
  WeaponSheetDisplay: () => null,
}))
vi.mock('@genshin-optimizer/gi/db-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWeapon: () => undefined,
  useArtifacts: () => ({}),
}))
vi.mock('./Optimize', () => ({ default: () => null }))
vi.mock('./Optimize/GeneratedBuildsDisplay', () => ({ default: () => null }))
vi.mock('./Optimize/MobileOptimizeBar', () => ({
  MobileOptimizeBar: () => null,
  MobileOptimizeBarSpacer: () => null,
}))
vi.mock('./OptTargetHero', () => ({ OptTargetHero: () => null }))
vi.mock('./OptTargetRow', () => ({ OptTargetRow: () => null }))
vi.mock('./Teammates', () => ({ TeammatesSection: () => null }))
vi.mock('./EnemyStats', () => ({ EnemyStatsSection: () => null }))
vi.mock('./nav/SectionRail', () => ({
  DesktopSectionRail: () => null,
  MobileSectionTabs: () => null,
}))

// jsdom has neither; MUI useMediaQuery and the section nav need them.
window.matchMedia ??= ((query: string) => ({
  matches: true,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
} as unknown as typeof IntersectionObserver

const locale = (l: string) =>
  JSON.parse(
    readFileSync(
      join(
        __dirname,
        `../../localization/assets/locales/${l}/page_optimize.json`,
      ),
      'utf8',
    ),
  ) as Record<string, string>

const note = () => screen.queryByTestId('forceOnFieldStickyStatsNote')

describe('sticky stats forceOnField note', () => {
  test('hidden with the flag off, shown while effective, hidden again once the character is the active member', async () => {
    const vi_ = locale('vi')
    const database = new ArtCharDatabase(1, new SandboxStorage())
    database.pandoTeams.getOrCreate('Xiangling')
    database.pandoTeams.set('Xiangling', {
      teammates: ['Bennett', 'Yelan', 'Ganyu'],
      activeMember: '1',
      ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
    })
    const i18n = createInstance()
    await i18n.use(initReactI18next).init({
      lng: 'vi',
      fallbackLng: false,
      ns: ['page_optimize'],
      defaultNS: 'page_optimize',
      resources: { vi: { page_optimize: vi_ } },
      react: { useSuspense: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider
          value={{ database, databases: [database], setDatabase: () => {} }}
        >
          <CharacterContext.Provider
            value={{ character: { key: 'Xiangling' } as ICachedCharacter }}
          >
            <OptimizePageProvider>
              <CharacterOptDisplay />
            </OptimizePageProvider>
          </CharacterContext.Provider>
        </DatabaseContext.Provider>
      </I18nextProvider>,
    )
    const table = screen.getByTestId('stickyStatsTable')

    // Flag off: the sticky table is exactly as before.
    expect(note()).toBeNull()

    // The DB write the toggle chip makes, no remount. The sticky table
    // reuses the build-detail wording verbatim.
    act(() => database.pandoTeams.set('Xiangling', { forceOnField: true }))
    expect(note()?.textContent).toBe(vi_.forceOnFieldBuildDetailNote)
    // Above the table it describes, in the same sticky box.
    expect(
      note()!.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(note()!.parentElement).toBe(table.parentElement)

    // Forcing is a no-op once she is really on-field, flag still on.
    act(() => database.pandoTeams.set('Xiangling', { activeMember: '0' }))
    expect(database.pandoTeams.get('Xiangling')?.forceOnField).toBe(true)
    expect(note()).toBeNull()

    act(() => database.pandoTeams.set('Xiangling', { activeMember: '1' }))
    expect(note()).not.toBeNull()
    act(() => database.pandoTeams.set('Xiangling', { forceOnField: false }))
    expect(note()).toBeNull()
  })
})
