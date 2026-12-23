import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import { SandboxStorage } from '@genshin-optimizer/common/database'
import { CalcContext, TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import {
  ConditionalValuesContext,
  SetConditionalContext,
  SrcDstDisplayContext,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type {
  ArtifactSlotKey,
  CharacterKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ResolvedMemberGear } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase, projectTeamForMember } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  DatabaseContext,
  PandoOptConfigProvider,
  PandoTeamProjectionContext,
  useCharacter,
} from '@genshin-optimizer/gi/db-ui'
import { own } from '@genshin-optimizer/gi/formula'
import { act, render, screen, within } from '@testing-library/react'
import { createInstance } from 'i18next'
import { useContext } from 'react'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { useResolvedMemberGear } from './hooks/useResolvedMemberGear'
import {
  EquippedConditionals,
  MemberConditionalProvider,
} from './MemberConditionals'
import type { OptSignatureMember } from './Optimize/optSignature'
import { buildsAreStale, optConfigSignature } from './Optimize/optSignature'
import { useOptSignature } from './Optimize/useOptSignature'
import { TeamCharCalcProvider } from './TeamCharCalcProvider'

// M5 loadout commit 2: calc + opt signature resolve per-member gear by
// ORIGINAL characterKey against the unprojected record. Real wiring:
// ArtCharDatabase, production TeamCharCalcProvider/CharCalcProvider,
// production useOptSignature and tick cards — mutations go through the
// database managers, so reactivity (saved-build edit, item upgrade /
// delete, build delete) is exercised, not restated.

const slots = [
  { slotKey: 'flower', mainStatKey: 'hp' },
  { slotKey: 'plume', mainStatKey: 'atk' },
  { slotKey: 'sands', mainStatKey: 'enerRech_' },
  { slotKey: 'goblet', mainStatKey: 'hp_' },
] as const

function addArt(
  database: ArtCharDatabase,
  id: string,
  slotKey: ArtifactSlotKey,
  mainStatKey: string,
  setKey: string,
  location = ''
) {
  database.arts.set(id, {
    setKey,
    rarity: 5,
    level: 0,
    slotKey,
    mainStatKey,
    substats: [],
    location,
    lock: false,
  } as never)
}

function setup() {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['HuTao', 'Yelan'] as const) {
    database.chars.getWithInitWeapon(key)
    database.chars.set(key, {
      level: 90,
      ascension: 6,
      talent: { auto: 10, skill: 10, burst: 10 },
    })
  }
  // Yelan equipped: full Noblesse 4pc. Hu Tao equipped: 2 Crimson.
  slots.forEach(({ slotKey, mainStatKey }, i) =>
    addArt(
      database,
      `equipped_yelan_${i}`,
      slotKey,
      mainStatKey,
      'NoblesseOblige',
      'Yelan'
    )
  )
  addArt(
    database,
    'equipped_hutao_flower',
    'flower',
    'hp',
    'CrimsonWitchOfFlames',
    'HuTao'
  )
  addArt(
    database,
    'equipped_hutao_plume',
    'plume',
    'atk',
    'CrimsonWitchOfFlames',
    'HuTao'
  )
  // Unequipped loadout pieces: Yelan 3pc Noblesse (goblet slot left
  // empty), Hu Tao a different Crimson flower.
  slots
    .slice(0, 3)
    .forEach(({ slotKey, mainStatKey }, i) =>
      addArt(
        database,
        `loadout_yelan_${i}`,
        slotKey,
        mainStatKey,
        'NoblesseOblige'
      )
    )
  addArt(
    database,
    'loadout_hutao_flower',
    'flower',
    'hp',
    'CrimsonWitchOfFlames'
  )
  database.weapons.set('weapon_fav_lance', {
    key: 'FavoniusLance',
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  } as never)
  database.weapons.set('weapon_fav_bow', {
    key: 'FavoniusWarbow',
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  } as never)

  const teamId = database.pandoTeams.createTeam('Loadout', ['HuTao', 'Yelan'])
  database.pandoTeams.set(teamId, {
    onField: '0',
    beta7350: false,
    conditionals: [
      {
        sheet: 'NoblesseOblige',
        src: '1',
        dst: null,
        condKey: 'set4',
        condValue: 1,
      },
    ],
  })
  database.pandoTeams.ensureTeamMemberOptConfig(teamId, 'HuTao')
  database.pandoTeams.ensureTeamMemberOptConfig(teamId, 'Yelan')
  return { database, teamId }
}

function saveLoadout(
  database: ArtCharDatabase,
  teamId: string,
  characterKey: CharacterKey,
  artIds: Partial<Record<ArtifactSlotKey, string>>,
  weaponId?: string
) {
  const buildId = database.pandoSavedBuilds.saveBuild({
    name: `${characterKey} loadout`,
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
  expect(
    database.pandoTeams.updateProjectedTeam(teamId, characterKey, {
      savedBuildId: buildId,
    })
  ).toBe(true)
  return buildId
}

type Capture = {
  signature: string
  atk_: number
  memberKeys: Array<CharacterKey | ''>
  gears: Array<ResolvedMemberGear | undefined>
}

function Probe({ capture }: { capture: { current?: Capture } }) {
  const calc = useContext(CalcContext)!
  const { character } = useContext(CharacterContext)
  const projection = useContext(PandoTeamProjectionContext)!
  const signature = useOptSignature()
  const memberKeys = [character.key, ...projection.team.teammates]
  const gears = [
    useResolvedMemberGear(memberKeys[0]!),
    useResolvedMemberGear(memberKeys[1]!),
    useResolvedMemberGear(memberKeys[2]!),
    useResolvedMemberGear(memberKeys[3]!),
  ]
  capture.current = {
    signature,
    atk_: calc.compute(own.premod.atk_ as never).val as number,
    memberKeys,
    gears,
  }
  return null
}

/** Yelan's tick cards the way Teammates.tsx renders them (Hu Tao tab). */
function YelanTicks() {
  const yelan = useCharacter('Yelan')!
  const gear = useResolvedMemberGear('Yelan')
  return (
    <div data-testid="gear-yelan">
      <MemberConditionalProvider member="1" characterKey="Yelan">
        <TagContext.Provider
          value={{ src: '1', dst: '0', preset: 'preset0' } as never}
        >
          <EquippedConditionals character={yelan} layout="stack" gear={gear} />
        </TagContext.Provider>
      </MemberConditionalProvider>
    </div>
  )
}

type HarnessProps = {
  database: ArtCharDatabase
  teamId: string
  activeKey: CharacterKey
  capture: { current?: Capture }
  ticks?: boolean
}

function Harness(props: HarnessProps) {
  return (
    <DatabaseContext.Provider
      value={{
        database: props.database,
        databases: [props.database],
        setDatabase: () => {},
      }}
    >
      <HarnessInner {...props} />
    </DatabaseContext.Provider>
  )
}

function HarnessInner({
  database,
  teamId,
  activeKey,
  capture,
  ticks = false,
}: HarnessProps) {
  const record = useDataManagerBase(database.pandoTeams, teamId)!
  const character = useCharacter(activeKey)!
  const projection = projectTeamForMember(record, activeKey)!
  return (
    <PandoTeamProjectionContext.Provider
      value={{ teamId, activeCharKey: activeKey, team: projection.team }}
    >
      <PandoOptConfigProvider optConfigId={projection.team.optConfigId!}>
        <CharacterContext.Provider value={{ character }}>
          <SrcDstDisplayContext.Provider
            value={{
              srcDisplay: { '0': 'HuTao', '1': 'Yelan' },
              dstDisplay: { '0': 'HuTao', '1': 'Yelan' },
            }}
          >
            <ConditionalValuesContext.Provider
              value={[...projection.team.conditionals]}
            >
              <SetConditionalContext.Provider value={() => {}}>
                <TeamCharCalcProvider
                  character={character}
                  team={record}
                  pandoTeam={projection.team}
                >
                  <Probe capture={capture} />
                  {ticks && <YelanTicks />}
                </TeamCharCalcProvider>
              </SetConditionalContext.Provider>
            </ConditionalValuesContext.Provider>
          </SrcDstDisplayContext.Provider>
        </CharacterContext.Provider>
      </PandoOptConfigProvider>
    </PandoTeamProjectionContext.Provider>
  )
}

async function renderHarness(props: Parameters<typeof Harness>[0]) {
  const i18n = createInstance()
  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: false,
    ns: ['page_optimize'],
    defaultNS: 'page_optimize',
    resources: { en: { page_optimize: {} } },
    react: { useSuspense: false },
  })
  const wrap = (p: Parameters<typeof Harness>[0]) => (
    <I18nextProvider i18n={i18n}>
      <Harness {...p} />
    </I18nextProvider>
  )
  const utils = render(wrap(props))
  return {
    ...utils,
    rerenderHarness: (p: Parameters<typeof Harness>[0]) =>
      utils.rerender(wrap(p)),
  }
}

/** The pre-loadout member object: equipped weapon (+ teammate arts). */
function equippedMember(
  database: ArtCharDatabase,
  key: CharacterKey,
  withArts: boolean
): OptSignatureMember {
  const character = database.chars.get(key)!
  const weapon = database.weapons.get(character.equippedWeapon)
  return {
    key,
    level: character.level,
    ascension: character.ascension,
    constellation: character.constellation,
    talent: { ...character.talent },
    weapon: weapon
      ? {
          id: weapon.id,
          key: weapon.key,
          level: weapon.level,
          ascension: weapon.ascension,
          refinement: weapon.refinement,
        }
      : null,
    ...(withArts
      ? {
          arts: allArtifactSlotKeys.map((slot) => {
            const art = database.arts.get(character.equippedArtifacts[slot])
            return art
              ? {
                  slotKey: art.slotKey,
                  setKey: art.setKey,
                  level: art.level,
                  rarity: art.rarity,
                  mainStatKey: art.mainStatKey,
                  mainStatVal: art.mainStatVal,
                  substats: art.substats.map((s) => ({
                    key: s.key,
                    value: s.value,
                  })),
                }
              : null
          }),
        }
      : {}),
  }
}

describe('M5 loadout in calc + opt signature', { timeout: 60_000 }, () => {
  test('no loadout anywhere: signature bit-for-bit the equipped-gear one', async () => {
    const { database, teamId } = setup()
    const capture: { current?: Capture } = {}
    await renderHarness({ database, teamId, activeKey: 'HuTao', capture })
    const record = database.pandoTeams.get(teamId)!
    const projection = projectTeamForMember(record, 'HuTao')!
    const expected = optConfigSignature({
      characterKey: 'HuTao',
      team: projection.team,
      optConfig: database.pandoOptConfigs.get(projection.team.optConfigId!)!,
      members: [
        equippedMember(database, 'HuTao', false),
        equippedMember(database, 'Yelan', true),
        null,
        null,
      ],
    })
    expect(capture.current!.signature).toBe(expected)
    expect(capture.current!.gears[0]?.source).toBe('equipped')
    expect(capture.current!.gears[1]?.source).toBe('equipped')
  })

  test('teammate loadout missing a 4pc piece: no fake 4pc, no 4pc tick, stale on change/upgrade/delete, fallback on build delete', async () => {
    const { database, teamId } = setup()
    const capture: { current?: Capture } = {}
    await renderHarness({
      database,
      teamId,
      activeKey: 'HuTao',
      capture,
      ticks: true,
    })
    const base = capture.current!
    // Equipped Noblesse 4pc + tick: Hu Tao gets the +20% ATK.
    const set4Tick = () =>
      within(screen.getByTestId('gear-yelan')).queryByRole('button', {
        name: /set ?4/i,
      })
    expect(set4Tick()).toBeTruthy()

    // Loadout: 3 Noblesse pieces, goblet slot empty. The equipped
    // goblet must not leak in to complete the 4pc.
    let buildId = ''
    act(() => {
      buildId = saveLoadout(database, teamId, 'Yelan', {
        flower: 'loadout_yelan_0',
        plume: 'loadout_yelan_1',
        sands: 'loadout_yelan_2',
      })
    })
    const loadout = capture.current!
    expect(loadout.gears[1]?.source).toBe('loadout')
    expect(loadout.gears[1]?.artIds.goblet).toBeUndefined()
    expect(loadout.atk_).toBeCloseTo(base.atk_ - 0.2, 6)
    expect(set4Tick()).toBeNull()
    expect(buildsAreStale(base.signature, loadout.signature)).toBe(true)

    // Upgrading a teammate loadout piece flags stale.
    act(() => {
      database.arts.set('loadout_yelan_0', { level: 1 })
    })
    const upgraded = capture.current!
    expect(buildsAreStale(loadout.signature, upgraded.signature)).toBe(true)
    expect(upgraded.atk_).toBeCloseTo(loadout.atk_, 6)

    // Deleting a teammate loadout piece flags stale and empties the
    // slot (no equipped fallback inside a loadout).
    act(() => {
      database.arts.remove('loadout_yelan_1')
    })
    const deleted = capture.current!
    expect(buildsAreStale(upgraded.signature, deleted.signature)).toBe(true)
    expect(deleted.gears[1]?.artIds.plume).toBeUndefined()
    expect(deleted.gears[1]?.missingSlots).toContain('plume')

    // Deleting the saved build falls back to equipped gear: calc and
    // signature return to the pre-loadout values exactly.
    act(() => {
      database.pandoSavedBuilds.deleteBuild(buildId)
    })
    const fallback = capture.current!
    expect(fallback.gears[1]?.source).toBe('fallback_deleted_build')
    expect(fallback.atk_).toBeCloseTo(base.atk_, 6)
    expect(fallback.signature).toBe(base.signature)
    expect(set4Tick()).toBeTruthy()
  })

  test('main loadout artifacts do not flag stale; main loadout weapon does', async () => {
    const { database, teamId } = setup()
    const capture: { current?: Capture } = {}
    await renderHarness({ database, teamId, activeKey: 'HuTao', capture })
    const base = capture.current!
    const equippedWeapon = database.chars.get('HuTao')!.equippedWeapon

    // Artifact-only loadout (same weapon): main arts are the search
    // space, so no stale — even though the calc now uses that flower.
    let buildId = ''
    act(() => {
      buildId = saveLoadout(
        database,
        teamId,
        'HuTao',
        { flower: 'loadout_hutao_flower' },
        equippedWeapon
      )
    })
    expect(capture.current!.gears[0]?.source).toBe('loadout')
    expect(capture.current!.gears[0]?.artIds.flower).toBe(
      'loadout_hutao_flower'
    )
    expect(capture.current!.signature).toBe(base.signature)

    // Editing the saved build's weapon (record edit, nothing else
    // touched) flags stale: reactivity through the build record.
    act(() => {
      database.pandoSavedBuilds.set(buildId, {
        weaponId: 'weapon_fav_lance',
      })
    })
    expect(capture.current!.gears[0]?.weaponId).toBe('weapon_fav_lance')
    expect(buildsAreStale(base.signature, capture.current!.signature)).toBe(
      true
    )
  })

  test('swapping Hu Tao <-> Yelan tabs keeps each member gear with its owner', async () => {
    const { database, teamId } = setup()
    saveLoadout(
      database,
      teamId,
      'HuTao',
      { flower: 'loadout_hutao_flower' },
      'weapon_fav_lance'
    )
    saveLoadout(
      database,
      teamId,
      'Yelan',
      {
        flower: 'loadout_yelan_0',
        plume: 'loadout_yelan_1',
        sands: 'loadout_yelan_2',
      },
      'weapon_fav_bow'
    )
    const capture: { current?: Capture } = {}
    const { rerenderHarness } = await renderHarness({
      database,
      teamId,
      activeKey: 'HuTao',
      capture,
    })
    const byKey = (c: Capture) =>
      Object.fromEntries(
        c.memberKeys.flatMap((key, i) => (key ? [[key, c.gears[i]]] : []))
      ) as Record<string, ResolvedMemberGear>
    const huTab = capture.current!
    expect(huTab.memberKeys.slice(0, 2)).toEqual(['HuTao', 'Yelan'])

    rerenderHarness({ database, teamId, activeKey: 'Yelan', capture })
    const yelanTab = capture.current!
    // Slots swapped (Yelan main, Hu Tao teammate 1)...
    expect(yelanTab.memberKeys.slice(0, 2)).toEqual(['Yelan', 'HuTao'])
    // ...but each member's resolved gear is unchanged.
    for (const key of ['HuTao', 'Yelan']) {
      expect(byKey(yelanTab)[key]?.source).toBe('loadout')
      expect(byKey(yelanTab)[key]?.weaponId).toBe(byKey(huTab)[key]?.weaponId)
      expect(byKey(yelanTab)[key]?.artIds).toEqual(byKey(huTab)[key]?.artIds)
    }
    expect(byKey(yelanTab)['HuTao']?.weaponId).toBe('weapon_fav_lance')
    expect(byKey(yelanTab)['Yelan']?.weaponId).toBe('weapon_fav_bow')
  })
})
