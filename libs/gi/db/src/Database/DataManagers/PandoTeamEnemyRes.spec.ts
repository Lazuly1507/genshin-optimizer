import { SandboxStorage } from '@genshin-optimizer/common/database'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam, pandoEnemyResImmunity } from './PandoTeamDataManager'

// M1b: base enemy RES is per element (+ Physical). A pre-M1b save has one
// `enemyPreRes` for everything; it must load with exactly that RES on
// every element — not the 10% default — with the rest of the team intact,
// and the legacy field must not survive the rewrite.
const conditional = {
  sheet: 'ViridescentVenerer',
  src: '1',
  dst: null,
  condKey: 'swirlpyro',
  condValue: 1,
}
function oldSaveTeam(overrides: Record<string, unknown> = {}) {
  return {
    conditionals: [conditional],
    enemyLvl: 100,
    enemyPreRes: 0.35,
    enemyDefRed_: 0,
    enemyDefIgn: 0,
    amp: '',
    cata: '',
    critMode: 'avg',
    beta7350: true,
    collapsedOptCategories: [],
    teammates: ['Sucrose', '', ''],
    activeMember: '0',
    ...overrides,
  }
}
function databaseWithSavedTeam(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Xiangling', team)
  return { storage, database: new ArtCharDatabase(1, storage) }
}
const everyEle = (v: number) =>
  Object.fromEntries(allElementWithPhyKeys.map((ele) => [ele, v]))

describe('PandoTeam per-element enemy RES (M1b)', () => {
  it('defaults to 10% on Physical + all seven elements', () => {
    expect(allElementWithPhyKeys).toHaveLength(8)
    expect(initialPandoTeam().enemyRes).toEqual(everyEle(0.1))
  })

  it('migrates a single-RES save onto every element, team intact, legacy field dropped', () => {
    const { storage, database } = databaseWithSavedTeam(oldSaveTeam())
    const team = database.pandoTeams.get('Xiangling')!
    expect(team.enemyRes).toEqual(everyEle(0.35))
    expect(team.conditionals).toEqual([conditional])
    expect(team.teammates).toEqual(['Sucrose', '', ''])
    const stored = storage.get(
      'pandoTeamById_pandoTeam_primary_Xiangling'
    ) as Record<string, unknown>
    expect(stored.enemyPreRes).toBeUndefined()
    expect(stored.enemyRes).toEqual(everyEle(0.35))
    // Reloading the migrated save changes nothing.
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.get('Xiangling')?.enemyRes).toEqual(
      everyEle(0.35)
    )
  })

  it('stored elements win over the legacy value; missing/malformed ones fall back per element', () => {
    const { database } = databaseWithSavedTeam(
      oldSaveTeam({
        enemyRes: { pyro: 0.7, hydro: 'wet', cryo: null, geo: -0.2 },
      })
    )
    expect(database.pandoTeams.get('Xiangling')?.enemyRes).toEqual({
      ...everyEle(0.35),
      pyro: 0.7,
      geo: -0.2,
    })
    // Neither field usable: plain 10% default, team still there.
    const broken = databaseWithSavedTeam(
      oldSaveTeam({ enemyPreRes: 'high', enemyRes: 42 })
    )
    expect(broken.database.pandoTeams.get('Xiangling')?.enemyRes).toEqual(
      everyEle(0.1)
    )
    expect(broken.database.pandoTeams.get('Xiangling')?.teammates).toEqual([
      'Sucrose',
      '',
      '',
    ])
  })

  it('setEnemyRes touches one element only and survives reload + GOOD, immunity included', () => {
    const { storage, database } = databaseWithSavedTeam(oldSaveTeam())
    database.pandoTeams.setEnemyRes('Xiangling', 'hydro', 0.5)
    database.pandoTeams.setEnemyRes('Xiangling', 'pyro', pandoEnemyResImmunity)
    // An unrelated partial update must not reset the record.
    database.pandoTeams.set('Xiangling', { enemyLvl: 90 })
    const expected = {
      ...everyEle(0.35),
      hydro: 0.5,
      pyro: pandoEnemyResImmunity,
    }
    expect(database.pandoTeams.get('Xiangling')?.enemyRes).toEqual(expected)
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.get('Xiangling')?.enemyRes).toEqual(expected)

    const exported = reloaded.exportGOOD()
    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(
      JSON.parse(JSON.stringify(exported)),
      false,
      false,
      false
    )
    expect(imported.pandoTeams.get('Xiangling')?.enemyRes).toEqual(expected)

    // A GOOD export written before M1b (single RES) imports migrated.
    const oldExport = JSON.parse(JSON.stringify(exported))
    const oldTeam = oldExport.pandoTeams[0]
    delete oldTeam.enemyRes
    oldTeam.enemyPreRes = 0.7
    const importedOld = new ArtCharDatabase(1, new SandboxStorage())
    importedOld.importGOOD(oldExport, false, false, false)
    expect(importedOld.pandoTeams.get('Xiangling')?.enemyRes).toEqual(
      everyEle(0.7)
    )
    expect(importedOld.pandoTeams.get('Xiangling')?.conditionals).toEqual([
      conditional,
    ])
  })
})
