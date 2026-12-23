import { SandboxStorage } from '@genshin-optimizer/common/database'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { DatabaseContext } from '@genshin-optimizer/gi/db-ui'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'fs'
import { createInstance } from 'i18next'
import { join } from 'path'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { vi } from 'vitest'
import { optConfigSignature } from './Optimize/optSignature'
import { TeammateQuickEditDialog } from './TeammateQuickEditDialog'

vi.mock('@genshin-optimizer/gi/ui', () => ({
  CharacterName: ({ characterKey }: { characterKey: string }) => (
    <span>{characterKey}</span>
  ),
}))
vi.mock('@genshin-optimizer/common/ui', () => ({
  DropdownButton: ({ title }: { title: string }) => <button>{title}</button>,
  NumberInputLazy: ({
    label,
    onChange,
  }: {
    label: string
    onChange: (n: number) => void
  }) => (
    <>
      {[1, 80, 90, 95, 100].map((lv) => (
        <button key={lv} onClick={() => onChange(lv)}>
          {label}:setLevel{lv}
        </button>
      ))}
    </>
  ),
}))
vi.mock('@genshin-optimizer/gi/assets', () => ({
  characterAsset: () => '',
}))

const locale = JSON.parse(
  readFileSync(
    join(__dirname, '../../localization/assets/locales/vi/page_optimize.json'),
    'utf8'
  )
) as Record<string, string>
const uiLocale = JSON.parse(
  readFileSync(
    join(__dirname, '../../localization/assets/locales/vi/ui.json'),
    'utf8'
  )
)

async function setup() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  database.chars.getWithInitWeapon('Xiangling')
  const bennett = database.chars.getWithInitWeapon('Bennett')
  database.chars.set('Bennett', {
    level: 90,
    ascension: 6,
    constellation: 5,
    talent: { auto: 1, skill: 8, burst: 9 },
  })
  const team = database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', { teammates: ['Bennett', '', ''] })
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'vi',
    fallbackLng: false,
    ns: ['page_optimize', 'ui'],
    defaultNS: 'page_optimize',
    resources: { vi: { page_optimize: locale, ui: uiLocale } },
    react: { useSuspense: false },
  })
  const onClose = vi.fn()
  const onOpenTab = vi.fn()
  const sig = () => {
    const c = database.chars.get('Bennett')!
    return optConfigSignature({
      characterKey: 'Xiangling',
      team: database.pandoTeams.get(team.id)!,
      optConfig: database.pandoOptConfigs.get(team.optConfigId!)!,
      members: [
        null,
        {
          key: c.key,
          level: c.level,
          ascension: c.ascension,
          constellation: c.constellation,
          talent: { ...c.talent },
          weapon: null,
          arts: [],
        },
      ],
    })
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DatabaseContext.Provider
        value={{ database, databases: [database], setDatabase: () => {} }}
      >
        <TeammateQuickEditDialog
          teammateKey="Bennett"
          onClose={onClose}
          onOpenTab={onOpenTab}
        />
      </DatabaseContext.Provider>
    </I18nextProvider>
  )
  return { database, bennett, onClose, onOpenTab, sig, view }
}

describe('TeammateQuickEditDialog', () => {
  test('edits level/constellation/talent in shared DB, stale signature flips, inline note, no delete/snackbar', async () => {
    const { database, sig } = await setup()
    // Inline shared-DB note, no delete button, no snackbar.
    expect(screen.getByText(/dùng chung giữa các đội/)).toBeTruthy()
    expect(screen.queryByText(/Xóa nhân vật/)).toBeNull()
    expect(document.querySelector('.MuiSnackbar-root')).toBeNull()
    // Bennett C5: burst +3 shown (base 9 -> 12).
    expect(screen.getByText(/\+3 từ C5 → 12/)).toBeTruthy()

    const before = sig()
    // Talent burst select first (ascension 6 caps at 10): pick 10.
    const selects = screen.getAllByRole('combobox')
    fireEvent.mouseDown(selects[2]!)
    fireEvent.click(screen.getByRole('option', { name: '10' }))
    expect(database.chars.get('Bennett')?.talent.burst).toBe(10)
    fireEvent.click(screen.getByText('Cấp:setLevel80'))
    expect(database.chars.get('Bennett')?.level).toBe(80)
    fireEvent.click(screen.getByLabelText('C6'))
    expect(database.chars.get('Bennett')?.constellation).toBe(6)
    expect(sig()).not.toBe(before)
  })

  test('typing level 95/100 keeps ascension 6; boundaries keep old ascension', async () => {
    const { database } = await setup()
    for (const [lv, asc] of [
      [95, 6],
      [100, 6],
      [1, 0],
      [80, 5],
      [90, 6],
    ] as const) {
      fireEvent.click(screen.getByText(`Cấp:setLevel${lv}`))
      expect(database.chars.get('Bennett')?.level).toBe(lv)
      expect(database.chars.get('Bennett')?.ascension).toBe(asc)
    }
  })

  test('open-tab footer closes then navigates; removal while open closes cleanly', async () => {
    const { onClose, onOpenTab } = await setup()
    // Real whitespace in textContent, localized level label/button.
    const openTab = screen.getByRole('button', { name: 'Mở tab Bennett' })
    expect(openTab.textContent).toContain('Mở tab Bennett')
    expect(document.body.textContent).not.toContain('Mở tabBennett')
    expect(screen.getByText('Chọn cấp')).toBeTruthy()
    fireEvent.click(openTab)
    expect(onClose).toHaveBeenCalled()
    expect(onOpenTab).toHaveBeenCalledWith('Bennett')

    cleanup()
    const second = await setup()
    act(() => {
      second.database.chars.remove('Bennett' as never)
    })
    expect(second.onClose).toHaveBeenCalled()
  })
})
