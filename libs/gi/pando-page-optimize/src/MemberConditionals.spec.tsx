import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  SetConditionalContext,
  SrcDstDisplayContext,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type { ArtifactSetKey, CharacterKey } from '@genshin-optimizer/gi/consts'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import {
  DatabaseContext,
  useCharacter,
  usePandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { enemy, own } from '@genshin-optimizer/gi/formula'
import { CharCalcProvider } from '@genshin-optimizer/gi/formula-ui'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createInstance } from 'i18next'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import {
  EquippedConditionals,
  MemberConditionalProvider,
} from './MemberConditionals'

// M1a golden, real wiring end to end short of the page shell: a real
// ArtCharDatabase (equipped weapons/artifacts, PandoTeam conditionals), the
// production CharCalcProvider calc, and the production equipment cards.
// Clicking a teammate tick must write `src` = that teammate into the
// existing `conditionals` state and move the main character's numbers by
// exactly the hand-computed amount.
//
// Live numbers cross-checked 2026-12-20 against the Genshin Impact Wiki
// artifact-set list (https://genshin-impact.fandom.com/wiki/Artifact/Sets,
// live game; VV there also lists Stellar Swirl +20% / Cryo shred, which the
// formula covers via its stellarswirl node and the manual swirlcryo tick):
// Noblesse Oblige 4pc +20% ATK party, cannot stack; Viridescent Venerer 4pc
// -40% RES to the swirled element only; Tenacity of the Millelith 4pc
// +20% ATK / +30% Shield Strength, triggers off-field. Thrilling Tales
// R5 +48% ATK to the swapped-in (active) character, from the formula data.
// No beta 7.3.50 content is involved; the team gate is set official so
// Accord deltas cannot pollute the hand-computed deltas.

const slots = [
  { slotKey: 'flower', mainStatKey: 'hp' },
  { slotKey: 'plume', mainStatKey: 'atk' },
  { slotKey: 'sands', mainStatKey: 'enerRech_' },
  { slotKey: 'goblet', mainStatKey: 'hp_' },
] as const

function equipSet(
  database: ArtCharDatabase,
  char: CharacterKey,
  setKey: ArtifactSetKey
) {
  slots.forEach(({ slotKey, mainStatKey }, i) =>
    database.arts.set(`artifact_${char}_${i}`, {
      setKey,
      rarity: 5,
      level: 0,
      slotKey,
      mainStatKey,
      substats: [],
      location: char,
      lock: false,
    } as never)
  )
}

function setupDatabase() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['Xiangling', 'Bennett', 'Sucrose', 'Fischl'] as const)
    database.chars.getWithInitWeapon(key)
  // Main and Bennett both wear Noblesse: the scoping case.
  equipSet(database, 'Xiangling', 'NoblesseOblige')
  equipSet(database, 'Bennett', 'NoblesseOblige')
  equipSet(database, 'Sucrose', 'ViridescentVenerer')
  equipSet(database, 'Fischl', 'TenacityOfTheMillelith')
  database.weapons.set('weapon_ttds', {
    key: 'ThrillingTalesOfDragonSlayers',
    level: 90,
    ascension: 6,
    refinement: 5,
    location: 'Sucrose',
    lock: false,
  } as never)
  database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    teammates: ['Bennett', 'Sucrose', 'Fischl'],
    activeMember: '0',
    beta7350: false,
    // M1b: per-element RES defaults to 0.1 on every element.
  })
  return database
}

/** Main character's numbers straight from the production calc. */
function Stats() {
  const calc = useContext(CalcContext)!
  const v = (node: never) => (calc.compute(node).val as number).toFixed(6)
  return (
    <div data-testid="stats">
      {[
        v(own.premod.atk_ as never),
        v(own.premod.shield_ as never),
        v(enemy.common.preRes.pyro as never),
        v(enemy.common.preRes.hydro as never),
      ].join('|')}
    </div>
  )
}

function MemberGear({
  member,
  charKey,
}: {
  member: '0' | '1' | '2' | '3'
  charKey: CharacterKey
}) {
  const character = useCharacter(charKey)!
  return (
    <div data-testid={`gear-${member}`}>
      <MemberConditionalProvider member={member} characterKey={charKey}>
        <TagContext.Provider
          value={{ src: member, dst: '0', preset: 'preset0' } as never}
        >
          <EquippedConditionals character={character} layout="stack" />
        </TagContext.Provider>
      </MemberConditionalProvider>
    </div>
  )
}

function Harness({ database }: { database: ArtCharDatabase }) {
  const team = usePandoTeam('Xiangling')!
  const character = useCharacter('Xiangling')!
  return (
    <SrcDstDisplayContext.Provider
      value={{
        srcDisplay: {
          '0': 'Xiangling',
          '1': 'Bennett',
          '2': 'Sucrose',
          '3': 'Fischl',
        },
        dstDisplay: {
          '0': 'Xiangling',
          '1': 'Bennett',
          '2': 'Sucrose',
          '3': 'Fischl',
        },
      }}
    >
      <ConditionalValuesContext.Provider value={[...team.conditionals]}>
        <SetConditionalContext.Provider
          value={(sheet, condKey, src, dst, condValue) =>
            database.pandoTeams.setConditional(
              'Xiangling',
              sheet,
              condKey,
              src,
              dst,
              condValue
            )
          }
        >
          <CharCalcProvider character={character} pandoTeam={team}>
            <Stats />
            <MemberGear member="0" charKey="Xiangling" />
            <MemberGear member="1" charKey="Bennett" />
            <MemberGear member="2" charKey="Sucrose" />
            <MemberGear member="3" charKey="Fischl" />
          </CharCalcProvider>
        </SetConditionalContext.Provider>
      </ConditionalValuesContext.Provider>
    </SrcDstDisplayContext.Provider>
  )
}

const stats = () =>
  screen.getByTestId('stats').textContent!.split('|').map(Number) as [
    number,
    number,
    number,
    number,
  ]
const tick = (member: string, name: RegExp) =>
  within(screen.getByTestId(`gear-${member}`)).getByRole('button', { name })

describe('teammate equipment conditionals (M1a)', () => {
  test('Noblesse/VV/Tenacity/TTDS ticks from teammates move the main character by the hand-computed amounts', async () => {
    const database = setupDatabase()
    const i18n = createInstance()
    await i18n.use(initReactI18next).init({
      lng: 'en',
      fallbackLng: false,
      ns: ['page_optimize'],
      defaultNS: 'page_optimize',
      resources: { en: { page_optimize: {} } },
      react: { useSuspense: false },
    })
    render(
      <I18nextProvider i18n={i18n}>
        <DatabaseContext.Provider
          value={{ database, databases: [database], setDatabase: () => {} }}
        >
          <Harness database={database} />
        </DatabaseContext.Provider>
      </I18nextProvider>
    )
    const conds = () => database.pandoTeams.get('Xiangling')!.conditionals
    const [atk0, shield0, pyro0, hydro0] = stats()
    expect(pyro0).toBeCloseTo(0.1, 6)
    expect(hydro0).toBeCloseTo(0.1, 6)

    // Bennett Noblesse 4pc: +20% ATK to the party, stored as src '1'.
    fireEvent.click(tick('1', /set ?4/i))
    expect(conds()).toEqual([
      {
        sheet: 'NoblesseOblige',
        src: '1',
        dst: null,
        condKey: 'set4',
        condValue: 1,
      },
    ])
    expect(stats()[0]).toBeCloseTo(atk0 + 0.2, 6)

    // Scoping: the main character's own Noblesse tick is still available
    // (not swallowed by Bennett's), and Noblesse cannot stack with itself.
    fireEvent.click(tick('0', /set ?4/i))
    expect(conds()).toHaveLength(2)
    expect(conds()[1]).toMatchObject({ sheet: 'NoblesseOblige', src: '0' })
    expect(stats()[0]).toBeCloseTo(atk0 + 0.2, 6)
    fireEvent.click(tick('0', /set ?4/i))
    fireEvent.click(tick('1', /set ?4/i))
    expect(conds()).toEqual([])
    expect(stats()[0]).toBeCloseTo(atk0, 6)

    // Sucrose VV 4pc, pyro swirled: pyro RES 0.10 -> -0.30, hydro untouched.
    fireEvent.click(tick('2', /swirl ?pyro/i))
    expect(conds()).toEqual([
      {
        sheet: 'ViridescentVenerer',
        src: '2',
        dst: null,
        condKey: 'swirlpyro',
        condValue: 1,
      },
    ])
    expect(stats()[2]).toBeCloseTo(-0.3, 6)
    expect(stats()[3]).toBeCloseTo(0.1, 6)
    // Wrong element for a pyro main: hydro tick alone leaves pyro at 0.10.
    fireEvent.click(tick('2', /swirl ?pyro/i))
    fireEvent.click(tick('2', /swirl ?hydro/i))
    expect(stats()[2]).toBeCloseTo(0.1, 6)
    expect(stats()[3]).toBeCloseTo(-0.3, 6)
    fireEvent.click(tick('2', /swirl ?hydro/i))

    // Sucrose Thrilling Tales R5: +48% ATK to the active main character.
    fireEvent.click(tick('2', /heritage/i))
    expect(conds()).toEqual([
      {
        sheet: 'ThrillingTalesOfDragonSlayers',
        src: '2',
        dst: null,
        condKey: 'Heritage',
        condValue: 1,
      },
    ])
    expect(stats()[0]).toBeCloseTo(atk0 + 0.48, 6)
    fireEvent.click(tick('2', /heritage/i))
    expect(stats()[0]).toBeCloseTo(atk0, 6)

    // Fischl Tenacity 4pc (off-field skill): +20% ATK, +30% Shield Strength.
    fireEvent.click(tick('3', /skill/i))
    expect(conds()).toEqual([
      {
        sheet: 'TenacityOfTheMillelith',
        src: '3',
        dst: null,
        condKey: 'skill',
        condValue: 1,
      },
    ])
    expect(stats()[0]).toBeCloseTo(atk0 + 0.2, 6)
    expect(stats()[1]).toBeCloseTo(shield0 + 0.3, 6)
    fireEvent.click(tick('3', /skill/i))
    expect(stats()).toEqual([atk0, shield0, pyro0, hydro0])
  })
})
