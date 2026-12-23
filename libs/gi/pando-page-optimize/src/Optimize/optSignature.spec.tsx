import { SandboxStorage } from '@genshin-optimizer/common/database'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { fireEvent, render } from '@testing-library/react'
import { useOptimizeShortcuts } from '../command/useOptimizeShortcuts'
import { commandTargetAction } from '../OptTargetRow/multiOptRow'
import type { OptSignatureInput } from './optSignature'
import { buildsAreStale, optConfigSignature } from './optSignature'

// M2.5d: the command dialog adds a Multi-Opt row while Multi-Opt is on,
// and generated builds carry a deterministic config signature so a later
// config change warns instead of silently mismatching (never deleting).
const ref = { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' }
const ref2 = { sheet: 'Xiangling', name: 'skill', dim: 'dmg' }

function baseInput(): OptSignatureInput {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  const team = database.pandoTeams.getOrCreate('Xiangling')
  database.pandoTeams.set('Xiangling', {
    ref,
    teammates: ['Bennett', '', ''],
    activeMember: '1',
    conditionals: [
      {
        sheet: 'Bennett',
        src: '1',
        dst: null,
        condKey: 'activeInArea',
        condValue: 1,
      },
      {
        sheet: 'Yelan',
        src: '2',
        dst: null,
        condKey: 'a4Stacks',
        condValue: 9,
      },
    ],
    multiOpt: {
      enabled: true,
      rows: [
        {
          id: 'a',
          ref,
          weight: 2,
          field: 'onField' as const,
          reaction: 'team' as const,
        },
        {
          id: 'b',
          ref: ref2,
          weight: 1,
          field: 'offField' as const,
          reaction: 'team' as const,
        },
      ],
    },
  })
  return structuredClone({
    characterKey: 'Xiangling',
    team: database.pandoTeams.get('Xiangling')!,
    optConfig: database.pandoOptConfigs.get(team.optConfigId!)!,
    members: [
      {
        key: 'Xiangling',
        level: 90,
        ascension: 6,
        constellation: 4,
        talent: { auto: 10, skill: 10, burst: 10 },
        weapon: {
          id: 'w0',
          key: 'FavoniusLance',
          level: 90,
          ascension: 6,
          refinement: 1,
        },
      },
      {
        key: 'Bennett',
        level: 90,
        ascension: 6,
        constellation: 6,
        talent: { auto: 10, skill: 10, burst: 13 },
        weapon: {
          id: 'w1',
          key: 'FavoniusSword',
          level: 90,
          ascension: 6,
          refinement: 5,
        },
        arts: [
          {
            slotKey: 'flower',
            setKey: 'NoblesseOblige',
            level: 20,
            rarity: 5,
            mainStatKey: 'hp',
            mainStatVal: 4780,
            substats: [{ key: 'enerRech_', value: 10 }],
          },
          null,
          null,
          null,
          null,
        ],
      },
      null,
      null,
    ],
  }) as OptSignatureInput
}

describe('M2.5d command dialog target', () => {
  test('Ctrl+K switches character, Ctrl+Shift+K opens the target dialog', () => {
    const calls: string[] = []
    function Probe() {
      useOptimizeShortcuts({
        onOpenCharacter: () => calls.push('character'),
        onOpenTarget: () => calls.push('target'),
        enabled: true,
      })
      return null
    }
    render(<Probe />)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'K', ctrlKey: true, shiftKey: true })
    fireEvent.keyDown(window, { key: 'k' })
    expect(calls).toEqual(['character', 'target'])
  })

  test('Multi-Opt on: pick appends weight-1 team row, single ref untouched; off: old pick', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    database.pandoTeams.getOrCreate('Xiangling')
    database.pandoTeams.set('Xiangling', {
      ref,
      multiOpt: {
        enabled: true,
        rows: [
          {
            id: 'a',
            ref,
            weight: 2.5,
            field: 'offField' as const,
            reaction: 'team' as const,
          },
        ],
      },
    })
    const action = commandTargetAction(
      database.pandoTeams.get('Xiangling')!.multiOpt,
      ref2 as never
    )
    expect(action.kind).toBe('addRow')
    if (action.kind === 'addRow')
      database.pandoTeams.setMultiOpt('Xiangling', action.multiOpt)
    const team = database.pandoTeams.get('Xiangling')!
    expect(team.ref).toEqual(ref) // never rewritten
    expect(team.multiOpt.rows).toHaveLength(2)
    expect(team.multiOpt.rows[0]).toMatchObject({
      weight: 2.5,
      field: 'offField',
    })
    expect(team.multiOpt.rows[1]).toMatchObject({
      ref: ref2,
      weight: 1,
      field: 'team',
    })
    // Off (rows stored or not) and no team at all: exactly the old pick.
    expect(
      commandTargetAction(
        { enabled: false, rows: team.multiOpt.rows },
        ref2 as never
      )
    ).toEqual({ kind: 'single', ref: ref2 })
    expect(commandTargetAction(undefined, ref2 as never)).toEqual({
      kind: 'single',
      ref: ref2,
    })
  })
})

describe('M2.5d config signature', () => {
  test('every factor that changes a Generate result changes the signature', () => {
    const base = baseInput()
    const sig = optConfigSignature(base)
    expect(optConfigSignature(structuredClone(base))).toBe(sig)
    const mutations: Record<string, (i: OptSignatureInput) => void> = {
      target: (i) => (i.team.ref = ref2),
      forceOnField: (i) => (i.team.forceOnField = true),
      'multiOpt off': (i) => (i.team.multiOpt.enabled = false),
      'multiOpt weight': (i) => (i.team.multiOpt.rows[0]!.weight = 3),
      'multiOpt field': (i) => (i.team.multiOpt.rows[1]!.field = 'team'),
      'multiOpt reaction': (i) =>
        (i.team.multiOpt.rows[0]!.reaction = 'vaporize'),
      'multiOpt reaction none': (i) =>
        (i.team.multiOpt.rows[1]!.reaction = 'none'),
      // Absent critMode is omitted from the signature (pre-M4a stored
      // signatures stay valid); naming one must move it.
      'multiOpt critMode': (i) => (i.team.multiOpt.rows[0]!.critMode = 'crit'),
      'multiOpt critMode nonCrit': (i) =>
        (i.team.multiOpt.rows[1]!.critMode = 'nonCrit'),
      'multiOpt infusion': (i) => (i.team.multiOpt.rows[0]!.infusion = 'pyro'),
      'multiOpt infusion physical': (i) =>
        (i.team.multiOpt.rows[1]!.infusion = 'physical'),
      'multiOpt row added': (i) =>
        i.team.multiOpt.rows.push({
          ref,
          weight: 1,
          field: 'team',
          reaction: 'team',
        }),
      crit: (i) => (i.team.critMode = 'crit'),
      amp: (i) => (i.team.amp = 'vaporize' as never),
      cata: (i) => (i.team.cata = 'spread' as never),
      bonusStats: (i) => (i.team.bonusStats = { atk_: 20 }),
      'bonusStats scoped': (i) =>
        (i.team.bonusStats = { skill_dmgInc: 1000, overloaded_dmg_: 50 }),
      enemyLvl: (i) => (i.team.enemyLvl = 90),
      enemyDefRed: (i) => (i.team.enemyDefRed_ = 0.3),
      enemyDefIgn: (i) => (i.team.enemyDefIgn = 0.2),
      beta: (i) => (i.team.beta7350 = !i.team.beta7350),
      teammates: (i) => (i.team.teammates = ['Bennett', 'Yelan', '']),
      activeMember: (i) => (i.team.activeMember = '0'),
      conditional: (i) => (i.team.conditionals[0]!.condValue = 0),
      'conditional added': (i) =>
        i.team.conditionals.push({
          sheet: 'Ganyu',
          src: '3',
          dst: null,
          condKey: 'x',
          condValue: 1,
        }),
      'resonance shield': (i) => (i.team.hasShield = true),
      'resonance frozen': (i) => (i.team.enemyFrozen = true),
      'resonance geo': (i) => (i.team.geoResShred = true),
      'resonance dendro1': (i) => (i.team.nearbyDendro1 = true),
      'resonance dendro2': (i) => (i.team.nearbyDendro2 = true),
      'main talent': (i) => (i.members[0]!.talent.burst = 9),
      'main constellation': (i) => (i.members[0]!.constellation = 6),
      'main level': (i) => (i.members[0]!.level = 80),
      'main weapon': (i) => (i.members[0]!.weapon!.refinement = 5),
      'teammate weapon': (i) => (i.members[1]!.weapon!.key = 'SkywardBlade'),
      'teammate artifact set': (i) =>
        (i.members[1]!.arts![0]!.setKey = 'EmblemOfSeveredFate'),
      'teammate artifact substat': (i) =>
        (i.members[1]!.arts![0]!.substats[0]!.value = 15),
      statFilter: (i) =>
        i.optConfig.statFilters.push({
          tag: { q: 'atk', qt: 'final' },
          value: 1000,
          isMax: false,
          disabled: false,
        }),
      'group B statFilter res ele': (i) =>
        i.optConfig.statFilters.push({
          tag: { q: 'res_', qt: 'final', ele: 'pyro' },
          value: 40,
          isMax: false,
          disabled: false,
        }),
      'group B statFilter reaction': (i) =>
        i.optConfig.statFilters.push({
          tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
          value: 15,
          isMax: false,
          disabled: false,
        }),
      'exclude artifact': (i) => i.optConfig.artExclusion.push('art1'),
      'exclude weapon': (i) => i.optConfig.weaponExclusion.push('weapon1'),
      'exclude location': (i) =>
        i.optConfig.excludedLocations.push('Bennett' as never),
      useExcludedArts: (i) => (i.optConfig.useExcludedArts = true),
      setFilter: (i) => i.optConfig.setFilter4.push('NoblesseOblige' as never),
      'set mode 4pc': (i) => (i.optConfig.allow4pc = !i.optConfig.allow4pc),
      'set mode 2pc2pc': (i) =>
        (i.optConfig.allow2pc2pc = !i.optConfig.allow2pc2pc),
      'set mode rainbow': (i) =>
        (i.optConfig.allowRainbow = !i.optConfig.allowRainbow),
      'set exclusion': (i) =>
        (i.optConfig.artSetExclusion = { ViridescentVenerer: [4] }),
      'set required pin': (i) =>
        (i.optConfig.requiredArtSet = 'CrimsonWitchOfFlames' as never),
      optWeapon: (i) => (i.optConfig.optWeapon = !i.optConfig.optWeapon),
      levelLow: (i) => (i.optConfig.levelLow = 16),
      character: (i) => (i.characterKey = 'Yelan'),
    }
    for (const ele of allElementWithPhyKeys)
      mutations[`enemy RES ${ele}`] = (i) => (i.team.enemyRes[ele] = 0.5)
    for (const [name, mutate] of Object.entries(mutations)) {
      const changed = structuredClone(base)
      mutate(changed)
      expect(optConfigSignature(changed), name).not.toBe(sig)
      // Changing it back is the same signature again: no banner.
      expect(buildsAreStale(sig, optConfigSignature(changed)), name).toBe(true)
      expect(buildsAreStale(sig, sig)).toBe(false)
    }
    expect(Object.keys(mutations).length).toBeGreaterThan(40)
  })

  test('UI-only changes do not flag stale; a fresh Generate clears it', () => {
    const base = baseInput()
    const sig = optConfigSignature(base)
    const ui = structuredClone(base)
    ui.team.collapsedOptCategories = ['skill']
    ui.optConfig.maxBuildsToShow = 10 as never
    ui.optConfig.generatedBuildListId = 'whatever'
    ui.team.multiOpt.rows.reverse()
    ui.team.multiOpt.rows[0]!.id = 'renamed'
    ui.team.conditionals.reverse()
    expect(optConfigSignature(ui)).toBe(sig)
    // Generate again stores the new signature: stale until then, clean after.
    const changed = structuredClone(base)
    changed.team.critMode = 'crit'
    const next = optConfigSignature(changed)
    expect(buildsAreStale(sig, next)).toBe(true)
    expect(buildsAreStale(next, next)).toBe(false)
    expect(buildsAreStale(undefined, next)).toBe(false) // pre-M2.5d list
  })

  test('old and malformed build lists keep their builds, signature optional', () => {
    const storage = new SandboxStorage()
    const builds = [
      {
        value: 12345,
        artIds: {
          flower: undefined,
          plume: undefined,
          sands: undefined,
          goblet: undefined,
          circlet: undefined,
        },
      },
    ]
    const database = new ArtCharDatabase(1, storage)
    const oldId = database.pandoGeneratedBuildList.new({
      builds,
      buildDate: 1,
    } as never)
    const newId = database.pandoGeneratedBuildList.new({
      builds,
      buildDate: 2,
      configSignature: 'm25d1:abc:1',
    } as never)
    // A malformed signature written straight into storage.
    storage.set(newId, {
      ...JSON.parse(
        JSON.stringify(database.pandoGeneratedBuildList.get(newId))
      ),
      configSignature: 42,
    })
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoGeneratedBuildList.get(oldId)?.builds).toHaveLength(1)
    expect(
      reloaded.pandoGeneratedBuildList.get(oldId)?.configSignature
    ).toBeUndefined()
    expect(reloaded.pandoGeneratedBuildList.get(newId)?.builds[0]?.value).toBe(
      12345
    )
    expect(
      reloaded.pandoGeneratedBuildList.get(newId)?.configSignature
    ).toBeUndefined()
    // A well-formed one round-trips.
    const id = reloaded.pandoGeneratedBuildList.new({
      builds,
      buildDate: 3,
      configSignature: 'm25d1:deadbeef:99',
    } as never)
    expect(
      new ArtCharDatabase(1, storage).pandoGeneratedBuildList.get(id)
        ?.configSignature
    ).toBe('m25d1:deadbeef:99')
  })
})

describe('teamId records do not move the signature', () => {
  test('name, other member configs and teamId stay out; old flat team matches', () => {
    const input = baseInput()
    const signature = optConfigSignature(input)
    // What the old character-keyed cache handed this function: flat
    // fields plus `id` = characterKey, nothing else.
    const flat = structuredClone(input) as never as {
      team: Record<string, unknown>
    }
    for (const key of [
      'name',
      'members',
      'onField',
      'primaryFor',
      'memberConfigs',
    ])
      delete flat.team[key]
    flat.team['id'] = 'Xiangling'
    expect(optConfigSignature(flat as never)).toBe(signature)

    const renamed = structuredClone(input) as never as {
      team: Record<string, unknown>
    }
    renamed.team['name'] = 'National'
    renamed.team['id'] = 'pandoTeam_7'
    ;(renamed.team['memberConfigs'] as Record<string, unknown>)['Bennett'] = {
      critMode: 'crit',
    }
    expect(optConfigSignature(renamed as never)).toBe(signature)
  })
})
