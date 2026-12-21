import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'

// M0a oracle: a malformed saved ref drops only that ref. Before the
// `.catch(undefined)` fixes, a bad team `ref` (or opt-config
// `generatedBuildListId`) failed the whole Zod schema, `validate`
// returned undefined, and the manager constructor removed the storage
// key — one bad ref deleted the saved team / opt config on next load.

const conditional = {
  sheet: 'Nahida',
  src: '1',
  dst: null,
  condKey: 'partyInBurst',
  condValue: 1,
}

function savedTeam(overrides: Record<string, unknown> = {}) {
  return {
    conditionals: [conditional],
    enemyLvl: 90,
    enemyPreRes: 0.1,
    enemyDefRed_: 0,
    enemyDefIgn: 0,
    amp: '',
    cata: '',
    critMode: 'crit',
    beta7350: false,
    collapsedOptCategories: [],
    teammates: ['Nahida', '', ''],
    activeMember: '1',
    ...overrides,
  }
}

function databaseWith(entries: Record<string, unknown>) {
  const storage = new SandboxStorage()
  for (const [key, value] of Object.entries(entries)) storage.set(key, value)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

describe('Pando broken refs', () => {
  it('keeps the team when the saved formula ref is malformed', () => {
    const brokenRefs: unknown[] = [
      { sheet: 123, name: 'normal_0', dim: 'dmg' },
      { sheet: 'Noelle' },
      'Noelle.normal_0',
      null,
      42,
      ['Noelle', 'normal_0', 'dmg'],
    ]
    for (const ref of brokenRefs) {
      const { storage, database } = databaseWith({
        pandoTeam_Noelle: savedTeam({ ref }),
      })
      const team = database.pandoTeams.get('Noelle')
      expect(team, `ref=${JSON.stringify(ref)}`).toBeDefined()
      expect(team?.ref).toBeUndefined()
      // Everything that is not the ref survives; the legacy key migrated
      // to the teamId record instead of being deleted by the constructor.
      expect(team?.conditionals).toEqual([conditional])
      expect(team?.teammates).toEqual(['Nahida', '', ''])
      expect(team?.activeMember).toBe('1')
      expect(team?.enemyLvl).toBe(90)
      expect(team?.critMode).toBe('crit')
      expect(team?.beta7350).toBe(false)
      expect(storage.keys).toContain('pandoTeamById_pandoTeam_primary_Noelle')
    }
  })

  it('still keeps a well-formed ref and drops only a dangling optConfigId', () => {
    const ref = { sheet: 'Noelle', name: 'normal_0', dim: 'dmg' }
    const { database } = databaseWith({
      pandoTeam_Noelle: savedTeam({ ref, optConfigId: 'pandoOptConfig_404' }),
    })
    const team = database.pandoTeams.get('Noelle')
    expect(team?.ref).toEqual(ref)
    expect(team?.optConfigId).toBeUndefined()
    expect(team?.conditionals).toEqual([conditional])
  })

  it('keeps the opt config when generatedBuildListId is malformed', () => {
    for (const generatedBuildListId of [123, null, { id: 'x' }, ['x']]) {
      const { storage, database } = databaseWith({
        pandoOptConfig_0: {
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
          ],
          generatedBuildListId,
        },
      })
      const config = database.pandoOptConfigs.get('pandoOptConfig_0')
      expect(config, `id=${JSON.stringify(generatedBuildListId)}`).toBeDefined()
      expect(config?.generatedBuildListId).toBeUndefined()
      expect(config?.levelLow).toBe(5)
      expect(config?.maxBuildsToShow).toBe(10)
      expect(config?.statFilters).toHaveLength(1)
      expect(config?.statFilters[0]?.value).toBe(1.8)
      expect(storage.keys).toContain('pandoOptConfig_0')
    }
  })

  it('drops only the malformed weapon/slot refs in a generated build', () => {
    const { database } = databaseWith({})
    database.arts.set('artifact_flower', {
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 20,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [],
      location: '',
      lock: false,
    } as never)
    expect(database.arts.get('artifact_flower')).toBeDefined()

    const list = database.pandoGeneratedBuildList.validate({
      builds: [
        {
          value: 12345,
          weaponId: 999,
          artIds: { flower: 'artifact_flower', plume: { id: 'x' } },
        },
        { value: 100, weaponId: 'weapon_missing', artIds: {} },
      ],
      buildDate: 1,
    })
    // Both builds survive; only the bad/dangling refs are gone.
    expect(list?.builds).toHaveLength(2)
    expect(list?.builds[0]?.value).toBe(12345)
    expect(list?.builds[0]?.weaponId).toBeUndefined()
    expect(list?.builds[0]?.artIds.flower).toBe('artifact_flower')
    expect(list?.builds[0]?.artIds.plume).toBeUndefined()
    expect(list?.builds[1]?.weaponId).toBeUndefined()
  })
})
