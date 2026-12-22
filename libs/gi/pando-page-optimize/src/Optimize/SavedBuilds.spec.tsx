import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { ICachedCharacter } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { CharacterContext, DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import { fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { BuildActionsProvider, SaveBuildButton } from './buildActions'
import SavedBuildsDisplay from './SavedBuildsDisplay'

vi.mock('@genshin-optimizer/gi/ui', () => ({
  ArtifactSetName: ({ setKey }: { setKey: string }) => <span>{setKey}</span>,
}))
vi.mock('../CompactBuildEquipGrid', () => ({
  CompactBuildEquipGrid: () => <div data-testid="compactGrid" />,
}))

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

describe('saved builds UI flow', () => {
  test('save from a generated row, equip shows Đang mặc, rename, delete', async () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    database.chars.getWithInitWeapon('HuTao')
    const flower = database.arts.new({
      setKey: 'CrimsonWitchOfFlames',
      rarity: 5,
      level: 20,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [],
      location: 'Yelan' as never,
      lock: false,
    })
    const build = {
      artIds: {
        flower,
        plume: undefined,
        sands: undefined,
        goblet: undefined,
        circlet: undefined,
      },
      weaponId: undefined,
    }
    const i18n = createInstance()
    await i18n.use(initReactI18next).init({
      lng: 'vi',
      fallbackLng: false,
      ns: ['page_optimize'],
      defaultNS: 'page_optimize',
      resources: { vi: { page_optimize: locale('vi') } },
      react: { useSuspense: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider
          value={{ database, databases: [database], setDatabase: () => {} }}
        >
          <CharacterContext.Provider
            value={{ character: { key: 'HuTao' } as ICachedCharacter }}
          >
            <BuildActionsProvider>
              <SaveBuildButton
                build={build}
                score={12345}
                targetLabel="Charge ATK"
                testId="saveBuild-0"
              />
              <SavedBuildsDisplay />
            </BuildActionsProvider>
          </CharacterContext.Provider>
        </DatabaseContext.Provider>
      </I18nextProvider>
    )

    // Save with the suggested name.
    fireEvent.click(screen.getByTestId('saveBuild-0'))
    const nameInput = screen.getByTestId('saveBuildName') as HTMLInputElement
    expect(nameInput.value).toContain('HuTao')
    fireEvent.change(nameInput, { target: { value: 'Build của tôi' } })
    fireEvent.click(screen.getByTestId('saveBuildConfirm'))
    const saved = database.pandoSavedBuilds.forCharacter('HuTao')
    expect(saved).toHaveLength(1)
    expect(saved[0].score).toBe(12345)
    expect(screen.getByText('Build của tôi')).toBeTruthy()

    // A fresh Generate list does not touch the saved build.
    const listId = database.pandoGeneratedBuildList.new({
      builds: [{ value: 1, artIds: build.artIds }],
      buildDate: Date.now(),
    })
    database.pandoGeneratedBuildList.clearGeneratedBuilds(listId)
    expect(database.pandoSavedBuilds.forCharacter('HuTao')).toHaveLength(1)

    // Equip takes the flower from Yelan and flips to the Đang mặc badge.
    fireEvent.click(screen.getByTestId(`equipSaved-${saved[0].id}`))
    expect(database.arts.get(flower)?.location).toBe('HuTao')
    expect(screen.getAllByText('Đang mặc').length).toBeGreaterThan(0)
    expect(screen.getByTestId('buildSnackbar').textContent).toContain('Yelan')

    // Rename, then delete with confirmation.
    fireEvent.click(screen.getByTestId(`renameSaved-${saved[0].id}`))
    fireEvent.change(screen.getByTestId('renameBuildName'), {
      target: { value: 'Tên mới' },
    })
    fireEvent.click(screen.getByTestId('renameBuildConfirm'))
    expect(screen.getByText('Tên mới')).toBeTruthy()
    fireEvent.click(screen.getByTestId(`deleteSaved-${saved[0].id}`))
    fireEvent.click(screen.getByTestId('deleteSavedConfirm'))
    expect(database.pandoSavedBuilds.forCharacter('HuTao')).toHaveLength(0)
  })
})
