import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext } from '@genshin-optimizer/game-opt/formula-ui'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  DatabaseContext,
  PandoOptConfigProvider,
  useCharacter,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { Calculator } from '@genshin-optimizer/gi/formula'
import { own } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { BuildEditorModal } from './BuildEditorModal'
import {
  OptimizePageProvider,
  useOptimizePage,
} from './context/OptimizePageContext'
import { useOptSignature } from './Optimize/useOptSignature'
import { TeammatesSection } from './Teammates'

// Real DB, real TeammatesSection / BuildEditorModal / OptimizePageContext,
// the production CharCalcProvider calc and the production stale signature.
// Only the sheet displays (none of them decides editing) and the editor's
// own innards are stubbed: the stub records exactly what the modal was
// asked to open -- characterKey and the member tag its stats gather under
// -- and exposes the real onClose. The editor's DB writes are replayed
// verbatim (TalentSelect's `database.chars.set` updater) rather than
// driven through MUI dropdowns jsdom cannot lay out.
vi.mock('@genshin-optimizer/gi/formula-ui', async (importOriginal) => {
  const { useContext: useCtx } = await import('react')
  const { TagContext } = await import('@genshin-optimizer/game-opt/formula-ui')
  return {
    ...(await importOriginal<object>()),
    ArtSheetDisplay: () => null,
    TeammateBuffSheetDisplay: () => null,
    WeaponSheetDisplay: () => null,
    CharacterEditor: ({
      characterKey,
      onClose,
    }: {
      characterKey?: string
      onClose: () => void
    }) => {
      const tag = useCtx(TagContext) as { src?: string }
      return characterKey ? (
        <div data-testid="editor" data-key={characterKey} data-src={tag.src}>
          <button type="button" onClick={onClose}>
            close-editor
          </button>
        </div>
      ) : null
    },
  }
})
vi.mock('@genshin-optimizer/gi/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  CharacterSingleSelectionModal: () => null,
}))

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

const json = (path: string) =>
  JSON.parse(readFileSync(join(__dirname, path), 'utf8'))
const locale = (l: string) =>
  json(`../../localization/assets/locales/${l}/page_optimize.json`) as Record<
    string,
    string
  >

let optConfigId = ''

function setupDatabase() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['Xiangling', 'Bennett'] as const)
    database.chars.getWithInitWeapon(key)
  database.chars.set('Bennett', {
    level: 90,
    ascension: 6,
    talent: { auto: 1, skill: 1, burst: 8 },
  })
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['Bennett', '', ''],
    activeMember: '0',
    beta7350: false,
  })
  // Bennett's Burst ticked on, Xiangling on-field in the area: his talent
  // level is then a real input to her ATK, not a cosmetic field.
  database.pandoTeams.setConditional(
    'Xiangling',
    'Bennett',
    'activeInArea',
    '1',
    null,
    1
  )
  optConfigId = database.pandoTeams.get('Xiangling')!.optConfigId!
  return database
}

/** Main character's live ATK + the stale-build signature, as displayed. */
function Probe() {
  const calc = useContext(CalcContext) as unknown as Calculator
  const { openBuildEditor } = useOptimizePage()
  return (
    <div>
      <div data-testid="atk">
        {String(calc.compute(own.final.atk as never).val)}
      </div>
      <div data-testid="signature">{useOptSignature()}</div>
      <button type="button" onClick={() => openBuildEditor('Xiangling')}>
        open-main
      </button>
    </div>
  )
}

function Root() {
  const character = useCharacter('Xiangling')!
  const team = usePandoTeam('Xiangling')!
  return (
    <PandoOptConfigProvider optConfigId={optConfigId}>
      <CharacterContext.Provider value={{ character }}>
        <CharCalcProvider character={character} pandoTeam={team}>
          <TeammatesSection />
          <BuildEditorModal />
          <Probe />
        </CharCalcProvider>
      </CharacterContext.Provider>
    </PandoOptConfigProvider>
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
        page_optimize: locale(lng),
        charNames_gen: json(
          `../../dm-localization/assets/locales/${lng}/charNames_gen.json`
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
        <OptimizePageProvider>
          <Root />
        </OptimizePageProvider>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

const editor = () => screen.queryByTestId('editor')
const note = () => screen.queryByTestId('teammateSharedProfileNote')
const atk = () => Number(screen.getByTestId('atk').textContent)
const signature = () => screen.getByTestId('signature').textContent

describe('teammate quick-edit', () => {
  test('only occupied slots get a button; it opens that teammate under their member tag, with the shared-profile note', async () => {
    const vi_ = locale('vi')
    await renderIn('vi', setupDatabase())

    // One occupied slot, two empty ones: exactly one edit button, and the
    // empty slots are still just add buttons.
    expect(screen.getAllByTestId(/^editTeammate-/)).toHaveLength(1)
    expect(
      screen.getByText(vi_.addTeammate!.replace('{{n}}', '2'))
    ).toBeTruthy()
    const button = screen.getByTestId('editTeammate-Bennett')
    expect(button.getAttribute('aria-label')).toBe(
      vi_.editTeammate!.replace('{{name}}', 'Bennett')
    )

    fireEvent.click(button)
    // The teammate, not the main character -- and src '1', so the editor's
    // stats table gathers Bennett's rows, not Xiangling's.
    expect(editor()?.dataset).toMatchObject({ key: 'Bennett', src: '1' })
    expect(note()?.textContent).toContain(vi_.editTeammateSharedNote)

    fireEvent.click(screen.getByText('close-editor'))
    expect(editor()).toBeNull()
    expect(note()).toBeNull()
  })

  test('editing the main character shows no shared-profile note', async () => {
    await renderIn('vi', setupDatabase())
    fireEvent.click(screen.getByText('open-main'))
    expect(editor()?.dataset).toMatchObject({ key: 'Xiangling', src: '0' })
    expect(note()).toBeNull()
  })

  test('a teammate edit writes the shared record, moves the main character calc and stales the builds signature', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    fireEvent.click(screen.getByTestId('editTeammate-Bennett'))
    const [atkBefore, sigBefore] = [atk(), signature()]

    // TalentSelect's exact write for Burst 8 -> 10.
    act(() =>
      database.chars.set('Bennett', (char) => {
        char.talent.burst = 10
      })
    )
    expect(database.chars.get('Bennett')?.talent.burst).toBe(10)
    // No remount, editor still open: CharCalcProvider re-reads the teammate
    // record, so Xiangling's ATK (Bennett Q) rises immediately, and the
    // M2.5d signature -- which covers teammate level/constellation/
    // talents/weapon/artifacts -- changes, so the stale banner fires.
    expect(atk()).toBeGreaterThan(atkBefore)
    expect(signature()).not.toBe(sigBefore)
    expect(editor()?.dataset.key).toBe('Bennett')
  })

  test('clearing the slot or deleting the record under an open editor closes it without losing the team', async () => {
    const database = setupDatabase()
    await renderIn('vi', database)
    fireEvent.click(screen.getByTestId('editTeammate-Bennett'))
    expect(editor()).toBeTruthy()

    act(() => database.pandoTeams.setTeammate('Xiangling', 0, ''))
    expect(editor()).toBeNull()
    expect(note()).toBeNull()
    expect(database.pandoTeams.get('Xiangling')?.teammates).toEqual([
      '',
      '',
      '',
    ])
    expect(screen.queryAllByTestId(/^editTeammate-/)).toHaveLength(0)

    // Re-add, reopen, then delete the shared record elsewhere (the slim
    // editor has no delete button of its own).
    act(() => database.pandoTeams.setTeammate('Xiangling', 0, 'Bennett'))
    fireEvent.click(screen.getByTestId('editTeammate-Bennett'))
    expect(editor()?.dataset.key).toBe('Bennett')
    act(() => database.chars.remove('Bennett'))
    expect(editor()).toBeNull()
    expect(database.pandoTeams.get('Xiangling')).toBeTruthy()
    // The orphaned slot offers no dead edit button.
    expect(screen.queryAllByTestId(/^editTeammate-/)).toHaveLength(0)
  })

  test('i18n keys exist in vi/en/chs', () => {
    for (const lng of ['vi', 'en', 'chs']) {
      const l = locale(lng)
      expect(l.editTeammate, lng).toContain('{{name}}')
      expect(l.editTeammateSharedNote, lng).toBeTruthy()
    }
  })
})
