import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { ArtCharDatabase, projectTeamForMember } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  DatabaseContext,
  PandoTeamProjectionContext,
} from '@genshin-optimizer/gi/db-ui'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { MemberLoadoutBar, TeamLoadoutConflictAlert } from './LoadoutPicker'
import SavedBuildsDisplay from './Optimize/SavedBuildsDisplay'

vi.mock('@genshin-optimizer/gi/ui', () => ({
  CharacterName: ({ characterKey }: { characterKey: string }) => (
    <span>{characterKey}</span>
  ),
  ArtifactSetName: ({ setKey }: { setKey: string }) => <span>{setKey}</span>,
}))
vi.mock('./CompactBuildEquipGrid', () => ({
  CompactBuildEquipGrid: () => <div data-testid="compactGrid" />,
}))

// M5 loadout commit 3 UI: picker attach/clear writes ONLY
// memberConfigs[characterKey].savedBuildId (never database.chars or
// item locations), Đang mặc vs Loadout đội badges stay independent,
// delete-used-build confirm counts teams and the member then shows
// the fallback warning, conflict/missing warnings render inline.

const locale = (ns: string) =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../localization/assets/locales/vi/${ns}.json`),
      'utf8'
    )
  ) as Record<string, unknown>

function addArt(
  database: ArtCharDatabase,
  id: string,
  slotKey: ArtifactSlotKey,
  location = ''
) {
  database.arts.set(id, {
    setKey: 'NoblesseOblige',
    rarity: 5,
    level: 20,
    slotKey,
    mainStatKey: slotKey === 'flower' ? 'hp' : 'atk',
    substats: [],
    location,
    lock: false,
  } as never)
}

function saveBuild(
  database: ArtCharDatabase,
  name: string,
  characterKey: 'HuTao' | 'Yelan',
  artIds: Partial<Record<ArtifactSlotKey, string>>,
  weaponId?: string
) {
  return database.pandoSavedBuilds.saveBuild({
    name,
    characterKey,
    artIds: {
      flower: undefined,
      plume: undefined,
      sands: undefined,
      goblet: undefined,
      circlet: undefined,
      ...artIds,
    },
    weaponId,
    createdAt: 1,
  })!
}

function setup() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  database.chars.getWithInitWeapon('HuTao')
  database.chars.getWithInitWeapon('Yelan')
  addArt(database, 'hutao_flower', 'flower', 'HuTao')
  addArt(database, 'yelan_flower', 'flower', 'Yelan')
  addArt(database, 'loadout_yelan_flower', 'flower')
  addArt(database, 'shared_flower', 'flower')
  const teamId = database.pandoTeams.createTeam('Loadout', ['HuTao', 'Yelan'])
  // Yelan loadout: a real flower, a deleted plume, a deleted weapon.
  const yelanBuildId = saveBuild(
    database,
    'Yelan loadout',
    'Yelan',
    { flower: 'loadout_yelan_flower', plume: 'gone_plume' },
    'gone_weapon'
  )
  // Hu Tao build identical to what she wears (Đang mặc) ...
  const hutaoBuildId = saveBuild(
    database,
    'HuTao worn',
    'HuTao',
    { flower: 'hutao_flower' },
    database.chars.get('HuTao')!.equippedWeapon
  )
  // ... and a pair of builds sharing one flower (conflict).
  const hutaoSharedId = saveBuild(database, 'HuTao shared', 'HuTao', {
    flower: 'shared_flower',
  })
  const yelanSharedId = saveBuild(database, 'Yelan shared', 'Yelan', {
    flower: 'shared_flower',
  })
  return {
    database,
    teamId,
    yelanBuildId,
    hutaoBuildId,
    hutaoSharedId,
    yelanSharedId,
  }
}

/** Everything a loadout attach must NOT touch. */
function equippedSnapshot(database: ArtCharDatabase) {
  return JSON.stringify({
    chars: database.chars.values,
    artLocations: database.arts.values.map((a) => [a.id, a.location]),
    weaponLocations: database.weapons.values.map((w) => [w.id, w.location]),
  })
}

async function renderHarness(
  database: ArtCharDatabase,
  teamId: string,
  children: React.ReactNode
) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'vi',
    fallbackLng: false,
    ns: ['page_optimize', 'artifact'],
    defaultNS: 'page_optimize',
    resources: {
      vi: {
        page_optimize: locale('page_optimize'),
        artifact: locale('artifact'),
      },
    },
    react: { useSuspense: false },
  })
  const record = database.pandoTeams.get(teamId)!
  const projection = projectTeamForMember(record, 'HuTao')!
  return render(
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider
        value={{ database, databases: [database], setDatabase: () => {} }}
      >
        <PandoTeamProjectionContext.Provider
          value={{ teamId, activeCharKey: 'HuTao', team: projection.team }}
        >
          <CharacterContext.Provider
            value={{ character: database.chars.get('HuTao')! }}
          >
            {children}
          </CharacterContext.Provider>
        </PandoTeamProjectionContext.Provider>
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
}

describe('M5 loadout picker UI', () => {
  test('attach via picker writes only savedBuildId; warnings render; clear restores equipped', async () => {
    const { database, teamId, yelanBuildId } = setup()
    await renderHarness(
      database,
      teamId,
      <MemberLoadoutBar characterKey="Yelan" />
    )
    const before = equippedSnapshot(database)

    fireEvent.click(screen.getByTestId('loadoutPick-Yelan'))
    // Lazy dialog chunk.
    fireEvent.click(await screen.findByTestId(`loadoutOption-${yelanBuildId}`))

    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.Yelan?.savedBuildId
    ).toBe(yelanBuildId)
    expect(equippedSnapshot(database)).toBe(before)
    expect(screen.getByTestId('loadoutChip-Yelan').textContent).toContain(
      'Loadout đội: Yelan loadout'
    )
    // Deleted plume slot + deleted weapon warn inline, not Snackbar.
    expect(
      screen.getByTestId('loadoutMissingSlots-Yelan').textContent
    ).toContain('Lông Vũ')
    expect(screen.getByTestId('loadoutMissingWeapon-Yelan')).toBeTruthy()
    expect(document.querySelector('.MuiSnackbar-root')).toBeNull()

    fireEvent.click(screen.getByTestId('loadoutClear-Yelan'))
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.Yelan?.savedBuildId
    ).toBeUndefined()
    expect(equippedSnapshot(database)).toBe(before)
    expect(screen.queryByTestId('loadoutChip-Yelan')).toBeNull()
    expect(screen.queryByTestId('loadoutMissingSlots-Yelan')).toBeNull()
  })

  test('picker equipped option clears an attached loadout', async () => {
    const { database, teamId, yelanBuildId } = setup()
    database.pandoTeams.updateProjectedTeam(teamId, 'Yelan', {
      savedBuildId: yelanBuildId,
    })
    await renderHarness(
      database,
      teamId,
      <MemberLoadoutBar characterKey="Yelan" />
    )
    expect(screen.getByTestId('loadoutChip-Yelan')).toBeTruthy()
    fireEvent.click(screen.getByTestId('loadoutPick-Yelan'))
    fireEvent.click(await screen.findByTestId('loadoutOption-equipped'))
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.Yelan?.savedBuildId
    ).toBeUndefined()
    expect(screen.queryByTestId('loadoutChip-Yelan')).toBeNull()
  })

  test('saved builds: Dùng cho đội này, badge separation, delete-used count, fallback warning', async () => {
    const { database, teamId, hutaoBuildId } = setup()
    // Same build is also the loadout in a second team.
    const team2 = database.pandoTeams.createTeam('Second', ['HuTao'])
    database.pandoTeams.updateProjectedTeam(team2, 'HuTao', {
      savedBuildId: hutaoBuildId,
    })
    await renderHarness(
      database,
      teamId,
      <>
        <MemberLoadoutBar characterKey="HuTao" variant="main" />
        <SavedBuildsDisplay />
      </>
    )
    const before = equippedSnapshot(database)
    // Worn build: Đang mặc badge, no Loadout đội chip yet.
    expect(screen.getAllByText('Đang mặc').length).toBeGreaterThan(0)
    expect(screen.queryByTestId(`loadoutTeamBadge-${hutaoBuildId}`)).toBeNull()

    fireEvent.click(screen.getByTestId(`useLoadout-${hutaoBuildId}`))
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBe(hutaoBuildId)
    expect(equippedSnapshot(database)).toBe(before)
    // Both badges coexist: worn AND this team's loadout.
    expect(screen.getByTestId(`loadoutTeamBadge-${hutaoBuildId}`)).toBeTruthy()
    expect(screen.getAllByText('Đang mặc').length).toBeGreaterThan(0)
    expect(screen.getByTestId('loadoutChip-HuTao').textContent).toContain(
      'Loadout: HuTao worn'
    )

    // Delete confirm states the affected team count (2).
    fireEvent.click(screen.getByTestId(`deleteSaved-${hutaoBuildId}`))
    expect(screen.getByTestId('deleteSavedBody').textContent).toContain('2 đội')
    fireEvent.click(screen.getByTestId('deleteSavedConfirm'))
    expect(database.pandoSavedBuilds.get(hutaoBuildId)).toBeUndefined()
    // Member falls back to equipped with a warning + one-tap clear.
    expect(screen.getByTestId('loadoutFallback-HuTao')).toBeTruthy()
    fireEvent.click(screen.getByTestId('loadoutClear-HuTao'))
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBeUndefined()
    expect(screen.queryByTestId('loadoutFallback-HuTao')).toBeNull()
  })

  test('conflict warning when two members share an item via loadouts', async () => {
    const { database, teamId, hutaoSharedId, yelanSharedId } = setup()
    await renderHarness(database, teamId, <TeamLoadoutConflictAlert />)
    expect(screen.queryByTestId('loadoutConflict')).toBeNull()
    act(() => {
      database.pandoTeams.updateProjectedTeam(teamId, 'HuTao', {
        savedBuildId: hutaoSharedId,
      })
      database.pandoTeams.updateProjectedTeam(teamId, 'Yelan', {
        savedBuildId: yelanSharedId,
      })
    })
    const alert = screen.getByTestId('loadoutConflict')
    expect(alert.textContent).toContain('Trùng đồ trong đội')
    expect(alert.textContent).toContain('HuTao')
    expect(alert.textContent).toContain('Yelan')
  })
})
