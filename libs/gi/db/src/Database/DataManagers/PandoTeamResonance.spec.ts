import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

// Resonance ticks live on the saved Pando team like `beta7350` but default
// off: old saves and malformed values parse to `false`, explicit `true`
// survives partial updates, reload, and GOOD import/export, and the rest
// of the team is never lost.
const tickKeys = [
  'enemyFrozen',
  'hasShield',
  'geoResShred',
  'nearbyDendro1',
  'nearbyDendro2',
] as const
const conditional = {
  sheet: 'Nahida',
  src: '1',
  dst: null,
  condKey: 'partyInBurst',
  condValue: 1,
}
function oldSaveTeam(overrides: Record<string, unknown> = {}) {
  return {
    conditionals: [conditional],
    enemyLvl: 100,
    enemyPreRes: 0.1,
    enemyDefRed_: 0,
    enemyDefIgn: 0,
    amp: '',
    cata: '',
    critMode: 'avg',
    beta7350: true,
    collapsedOptCategories: [],
    teammates: ['Nahida', '', ''],
    activeMember: '1',
    ...overrides,
  }
}
function databaseWithSavedTeam(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Noelle', team)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

describe('PandoTeam resonance ticks', () => {
  it('default off on a new team and on old/malformed saves, team intact', () => {
    for (const k of tickKeys) expect(initialPandoTeam()[k]).toBe(false)
    for (const saved of [
      oldSaveTeam(),
      oldSaveTeam(Object.fromEntries(tickKeys.map((k) => [k, 'yes']))),
    ]) {
      const { database } = databaseWithSavedTeam(saved)
      const team = database.pandoTeams.get('Noelle')
      for (const k of tickKeys) expect(team?.[k]).toBe(false)
      expect(team?.conditionals).toEqual([conditional])
      expect(team?.teammates).toEqual(['Nahida', '', ''])
      expect(team?.activeMember).toBe('1')
    }
  })

  it('keep explicit ticks through partial updates, reload and GOOD', () => {
    const { storage, database } = databaseWithSavedTeam(
      oldSaveTeam({ hasShield: true, geoResShred: true, nearbyDendro2: true })
    )
    database.pandoTeams.getOrCreate('Noelle')
    database.pandoTeams.set('Noelle', { enemyLvl: 90, enemyFrozen: true })
    const reloaded = new ArtCharDatabase(1, storage)
    const team = reloaded.pandoTeams.get('Noelle')
    expect(team).toMatchObject({
      enemyFrozen: true,
      hasShield: true,
      geoResShred: true,
      nearbyDendro1: false,
      nearbyDendro2: true,
      enemyLvl: 90,
    })
    expect(team?.conditionals).toEqual([conditional])

    const exported = reloaded.exportGOOD()
    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(structuredClone(exported), false, false, false)
    expect(imported.pandoTeams.get('Noelle')).toMatchObject({
      enemyFrozen: true,
      hasShield: true,
      geoResShred: true,
      nearbyDendro1: false,
      nearbyDendro2: true,
    })
    // Export written before the fields existed imports with ticks off.
    const oldExport = structuredClone(exported)
    for (const k of tickKeys)
      delete (oldExport['pandoTeams'] as Array<Record<string, unknown>>)[0]![k]
    const importedOld = new ArtCharDatabase(1, new SandboxStorage())
    importedOld.importGOOD(oldExport, false, false, false)
    for (const k of tickKeys)
      expect(importedOld.pandoTeams.get('Noelle')?.[k]).toBe(false)
    expect(importedOld.pandoTeams.get('Noelle')?.teammates).toEqual([
      'Nahida',
      '',
      '',
    ])
  })
})
