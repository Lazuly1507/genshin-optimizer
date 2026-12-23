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
import { render, screen } from '@testing-library/react'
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
  ArtifactSetName: ({ setKey }: { setKey: string }) => <span>{setKey}</span>,
  ArtifactSlotName: ({ slotKey }: { slotKey: string }) => (
    <span>{slotKey}</span>
  ),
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

async function renderPanel(withCandidate: boolean) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  const character = database.chars.getWithInitWeapon('Xiangling')
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['', '', ''],
    activeMember: '0',
    ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
  })
  if (withCandidate)
    database.arts.set('artifact_elixir_flower', {
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 0,
      slotKey: 'flower',
      mainStatKey: 'hp',
      location: '',
      lock: false,
      elixirCrafted: true,
      substats: [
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
      'P(vượt)'
    )
    // ΔEV is on the row by default, not only under the ΔEV sort.
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain('ΔEV:')
    expect(
      screen.getByTestId('upgradeOptExactBadge').textContent
    ).toBeTruthy()
  })

  test('empty state when no candidate matches', async () => {
    await renderPanel(false)
    expect(screen.queryByTestId('upgradeOptRow')).toBeNull()
    expect(screen.getByTestId('upgradeOptPanel').textContent).toContain(
      'Không có phôi'
    )
  })
})
