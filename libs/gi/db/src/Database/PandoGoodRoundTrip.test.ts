import { SandboxStorage } from '@genshin-optimizer/common/database'
import { ArtCharDatabase } from './ArtCharDatabase'

const testDatabaseJson = require('./Van_2025-07-16_19-59-13.json')

// M0a: the real 948 kB GOOD fixture predates Pando and has no Pando
// fields, so the plain round-trip test next to this one cannot catch
// Pando data being dropped or mangled by import/export. This test adds
// a full Pando slice (team + opt config + generated build list, refs
// pointing at real weapon/artifact ids from the fixture) and asserts
// the values themselves survive — not just that two exports agree,
// which would also pass if the first import silently lost everything.
describe('GOOD round trip with Pando data', { timeout: 60_000 }, () => {
  it('preserves the Pando team, opt config and generated builds', () => {
    const input = structuredClone(testDatabaseJson) as any
    expect(Object.keys(input).filter((k) => /pando/i.test(k))).toEqual([])

    const weaponId = input.weapons[0].id as string
    const artIds: Record<string, string> = {}
    for (const art of input.artifacts)
      if (!artIds[art.slotKey]) artIds[art.slotKey] = art.id
    expect(Object.keys(artIds).sort()).toEqual([
      'circlet',
      'flower',
      'goblet',
      'plume',
      'sands',
    ])

    const lockedLocation = input.characters.find(
      (c: any) => !c.key.startsWith('Traveler')
    ).key as string
    const ref = { sheet: 'Noelle', name: 'normal_0', dim: 'dmg' }
    const conditional = {
      sheet: 'Nahida',
      src: '1',
      dst: null,
      condKey: 'partyInBurst',
      condValue: 1,
    }
    // M1a: teammate equipment ticks reuse the same conditionals state
    // (set/weapon sheet, teammate src) — they must round-trip too.
    const teammateGearConditionals = [
      {
        sheet: 'NoblesseOblige',
        src: '2',
        dst: null,
        condKey: 'set4',
        condValue: 1,
      },
      {
        sheet: 'ViridescentVenerer',
        src: '1',
        dst: null,
        condKey: 'swirlpyro',
        condValue: 1,
      },
      {
        sheet: 'ThrillingTalesOfDragonSlayers',
        src: '1',
        dst: null,
        condKey: 'Heritage',
        condValue: 1,
      },
    ]
    const conditionals = [conditional, ...teammateGearConditionals]
    input.pandoGeneratedBuildList = [
      {
        id: 'pandoGeneratedBuildList_0',
        builds: [{ value: 98765.5, weaponId, artIds }],
        buildDate: 1700000000000,
      },
    ]
    input.pandoOptConfigs = [
      {
        id: 'pandoOptConfig_0',
        levelLow: 5,
        levelHigh: 20,
        maxBuildsToShow: 10,
        statFilters: [
          {
            tag: { q: 'enerRech_', qt: 'final' },
            value: 1.8,
            isMax: false,
            disabled: false,
          },
          // Group B stat filters (own RES + reaction bucket) are
          // Pando-only config: they round-trip under their own key
          // and never leak into standard GOOD fields.
          {
            tag: { q: 'res_', qt: 'final', ele: 'pyro' },
            value: 40,
            isMax: false,
            disabled: false,
          },
          {
            tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
            value: 15,
            isMax: false,
            disabled: true,
          },
          {
            tag: { q: 'incHeal_', qt: 'premod' },
            value: 20,
            isMax: true,
            disabled: false,
          },
        ],
        generatedBuildListId: 'pandoGeneratedBuildList_0',
        // M1d: real fixture character and artifact id, so validate's
        // existing-refs filter is exercised, not bypassed.
        excludedLocations: [lockedLocation],
        artExclusion: [artIds['flower']],
        useExcludedArts: true,
        // M4b-2 set filter: modes, exclusion (rainbow included), pin
        // lists and the required set must survive export/import.
        allow4pc: false,
        allow2pc2pc: true,
        allowRainbow: false,
        artSetExclusion: { ViridescentVenerer: [4], rainbow: [2] },
        requiredArtSet: 'CrimsonWitchOfFlames',
        setFilter2: ['GladiatorsFinale'],
        setFilter4: ['NoblesseOblige'],
      },
    ]
    // M5 loadout: a saved build plus the member reference to it. Import
    // order validates pandoTeams BEFORE pandoSavedBuilds, so the link
    // only survives if a dangling-at-validate-time id is kept.
    input.pandoSavedBuilds = [
      {
        id: 'pandoSavedBuild_0',
        name: 'Noelle loadout',
        characterKey: 'Noelle',
        artIds,
        weaponId,
        createdAt: 1700000000000,
      },
    ]
    input.pandoTeams = [
      {
        id: 'Noelle',
        conditionals,
        enemyLvl: 90,
        // M1b: distinct per-element RES, immunity included.
        enemyRes: {
          physical: 0.7,
          anemo: 0.1,
          geo: -0.2,
          electro: 0.1,
          hydro: 0.5,
          pyro: Number.MAX_VALUE,
          cryo: 0.1,
          dendro: 0.1,
        },
        enemyDefRed_: 0,
        enemyDefIgn: 0,
        amp: '',
        cata: '',
        critMode: 'crit',
        beta7350: false,
        hasShield: true,
        forceOnField: true,
        ref,
        collapsedOptCategories: ['skill'],
        optConfigId: 'pandoOptConfig_0',
        savedBuildId: 'pandoSavedBuild_0',
        teammates: ['Nahida', 'Bennett', ''],
        activeMember: '1',
        // M1c: manual bonus stats, oracle units (percent points / flat).
        bonusStats: {
          atk_: 20,
          eleMas: 100,
          geo_dmg_: 30,
          critDMG_: 50,
          skill_dmgInc: 1000,
          overloaded_dmg_: 50,
          pyro_critRate_: 20,
        },
        // M2/M2.5c: tri-state row plus a pre-tri-state legacy boolean row.
        multiOpt: {
          enabled: true,
          rows: [
            {
              id: 'r1',
              ref,
              weight: 2.5,
              field: 'offField',
              reaction: 'vaporize',
            },
            {
              ref: { sheet: 'Noelle', name: 'skill', dim: 'dmg' },
              weight: 0,
              forceOnField: false,
            },
          ],
        },
      },
    ]

    const database1 = new ArtCharDatabase(1, new SandboxStorage())
    database1.importGOOD(input, false, false, false)
    const firstExport = database1.exportGOOD() as any

    // The legacy character-keyed entry above migrates to a teamId record.
    const team = firstExport.pandoTeams?.find(
      (t: any) => t.id === 'pandoTeam_primary_Noelle'
    )
    expect(team).toBeDefined()
    expect(team.primaryFor).toBe('Noelle')
    expect(team.members).toEqual(['Noelle', 'Nahida', 'Bennett', ''])
    expect(team.onField).toBe('1')
    expect(team.conditionals).toEqual(conditionals)
    expect(team.beta7350).toBe(false)
    expect(team.hasShield).toBe(true)
    const memberConfig = team.memberConfigs.Noelle
    expect(memberConfig.ref).toEqual(ref)
    expect(memberConfig.forceOnField).toBe(true)
    expect(memberConfig.critMode).toBe('crit')
    expect(memberConfig.optConfigId).toBe('pandoOptConfig_0')
    expect(memberConfig.savedBuildId).toBe('pandoSavedBuild_0')
    expect(team.savedBuildId).toBeUndefined()
    expect(firstExport.pandoSavedBuilds).toEqual([
      expect.objectContaining({
        id: 'pandoSavedBuild_0',
        name: 'Noelle loadout',
        characterKey: 'Noelle',
        weaponId,
        artIds,
      }),
    ])
    // The loadout reference/build never leak into standard GOOD fields.
    for (const key of ['characters', 'weapons', 'artifacts']) {
      expect(JSON.stringify(firstExport[key] ?? [])).not.toContain(
        'savedBuildId'
      )
      expect(JSON.stringify(firstExport[key] ?? [])).not.toContain(
        'pandoSavedBuild_0'
      )
    }
    expect(team.enemyRes).toEqual({
      physical: 0.7,
      anemo: 0.1,
      geo: -0.2,
      electro: 0.1,
      hydro: 0.5,
      pyro: Number.MAX_VALUE,
      cryo: 0.1,
      dendro: 0.1,
    })
    expect(team.enemyPreRes).toBeUndefined()
    expect(memberConfig.bonusStats).toEqual({
      atk_: 20,
      eleMas: 100,
      geo_dmg_: 30,
      critDMG_: 50,
      skill_dmgInc: 1000,
      overloaded_dmg_: 50,
      pyro_critRate_: 20,
    })

    expect(memberConfig.multiOpt).toEqual({
      enabled: true,
      rows: [
        { id: 'r1', ref, weight: 2.5, field: 'offField', reaction: 'vaporize' },
        {
          ref: { sheet: 'Noelle', name: 'skill', dim: 'dmg' },
          weight: 0,
          field: 'team',
          reaction: 'team',
        },
      ],
    })

    const config = firstExport.pandoOptConfigs?.find(
      (c: any) => c.id === 'pandoOptConfig_0'
    )
    expect(config?.generatedBuildListId).toBe('pandoGeneratedBuildList_0')
    expect(config?.levelLow).toBe(5)
    expect(config?.maxBuildsToShow).toBe(10)
    expect(config?.statFilters).toEqual([
      {
        tag: { q: 'enerRech_', qt: 'final' },
        value: 1.8,
        isMax: false,
        disabled: false,
      },
      {
        tag: { q: 'res_', qt: 'final', ele: 'pyro' },
        value: 40,
        isMax: false,
        disabled: false,
      },
      {
        tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
        value: 15,
        isMax: false,
        disabled: true,
      },
      {
        tag: { q: 'incHeal_', qt: 'premod' },
        value: 20,
        isMax: true,
        disabled: false,
      },
    ])
    expect(config?.excludedLocations).toEqual([lockedLocation])
    expect(config?.artExclusion).toEqual([artIds['flower']])
    expect(config?.useExcludedArts).toBe(true)
    expect(config?.allow4pc).toBe(false)
    expect(config?.allow2pc2pc).toBe(true)
    expect(config?.allowRainbow).toBe(false)
    expect(config?.artSetExclusion).toEqual({
      ViridescentVenerer: [4],
      rainbow: [2],
    })
    expect(config?.requiredArtSet).toBe('CrimsonWitchOfFlames')
    expect(config?.setFilter2).toEqual(['GladiatorsFinale'])
    expect(config?.setFilter4).toEqual(['NoblesseOblige'])

    const list = firstExport.pandoGeneratedBuildList?.find(
      (l: any) => l.id === 'pandoGeneratedBuildList_0'
    )
    expect(list?.builds).toHaveLength(1)
    expect(list.builds[0].value).toBe(98765.5)
    expect(list.builds[0].weaponId).toBe(weaponId)
    expect(list.builds[0].artIds).toEqual(artIds)

    // Second cycle: the whole export, Pando slice included, is stable.
    const database2 = new ArtCharDatabase(1, new SandboxStorage())
    database2.importGOOD(structuredClone(firstExport), false, false, false)
    const secondExport = database2.exportGOOD() as any
    for (const key of [
      'pandoTeams',
      'pandoOptConfigs',
      'pandoGeneratedBuildList',
      'pandoSavedBuilds',
    ])
      expect(JSON.stringify(secondExport[key]), key).toBe(
        JSON.stringify(firstExport[key])
      )
  })
})
