import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

// Phase 7-1 oracle: the beta 7.3.50 gate lives on the saved Pando team as
// `beta7350: z.boolean().catch(true)` — Unreleased on by default, including
// for saves written before the field existed, while an explicit opt-out
// (`false`) survives partial updates, reload, and import/export. The gate
// must never be a `conditionals` entry (its calc `src` is null), so every
// branch also asserts the team's conditionals and teammates stay intact.

const conditional = {
  sheet: 'Nahida',
  src: '1',
  dst: null,
  condKey: 'partyInBurst',
  condValue: 1,
}

/** A team as persisted before `beta7350` existed, plus optional overrides. */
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
    collapsedOptCategories: [],
    teammates: ['Nahida', '', ''],
    activeMember: '1',
    ...overrides,
  }
}

/** Boot a database over storage that already holds a saved Noelle team.
 * SandboxStorage, not createTestDBStorage: the latter's mock keeps its
 * store in a closure, so `storage.keys` never lists saved keys and the
 * manager constructor loads nothing. */
function databaseWithSavedTeam(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Noelle', team)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

describe('PandoTeam beta7350 gate', () => {
  it('defaults a new team to beta on', () => {
    expect(initialPandoTeam().beta7350).toBe(true)
    const database = new ArtCharDatabase(1, new SandboxStorage())
    expect(database.pandoTeams.getOrCreate('Noelle').beta7350).toBe(true)
  })

  it('upgrades an old save missing the key to true, keeping the team', () => {
    const { database } = databaseWithSavedTeam(oldSaveTeam())
    const team = database.pandoTeams.get('Noelle')
    expect(team?.beta7350).toBe(true)
    expect(team?.conditionals).toEqual([conditional])
    expect(team?.teammates).toEqual(['Nahida', '', ''])
    expect(team?.activeMember).toBe('1')
  })

  it('parses a malformed value to true, keeping the team', () => {
    for (const beta7350 of ['yes', 0, null]) {
      const { database } = databaseWithSavedTeam(oldSaveTeam({ beta7350 }))
      const team = database.pandoTeams.get('Noelle')
      expect(team?.beta7350).toBe(true)
      expect(team?.conditionals).toEqual([conditional])
      expect(team?.teammates).toEqual(['Nahida', '', ''])
    }
  })

  it('keeps an explicit false through partial updates and reload', () => {
    const { storage, database } = databaseWithSavedTeam(
      oldSaveTeam({ beta7350: false })
    )
    expect(database.pandoTeams.get('Noelle')?.beta7350).toBe(false)

    // getOrCreate backfills optConfigId with a partial set; a plain partial
    // set and a conditional toggle must not resurrect the default either.
    expect(database.pandoTeams.getOrCreate('Noelle').beta7350).toBe(false)
    database.pandoTeams.set('Noelle', { enemyLvl: 90 })
    database.pandoTeams.setConditional(
      'Noelle',
      'Noelle',
      'sweepTime',
      '0',
      null,
      1
    )
    const team = database.pandoTeams.get('Noelle')
    expect(team?.beta7350).toBe(false)
    expect(team?.enemyLvl).toBe(90)
    expect(team?.conditionals).toContainEqual(conditional)

    // Reload from the same storage: the constructor re-validates the saved
    // team and must keep the opt-out.
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.get('Noelle')?.beta7350).toBe(false)
    expect(reloaded.pandoTeams.get('Noelle')?.conditionals).toContainEqual(
      conditional
    )
  })

  it('toggles off and back on through set', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    database.pandoTeams.getOrCreate('Noelle')
    database.pandoTeams.set('Noelle', { beta7350: false })
    expect(database.pandoTeams.get('Noelle')?.beta7350).toBe(false)
    database.pandoTeams.set('Noelle', { beta7350: true })
    expect(database.pandoTeams.get('Noelle')?.beta7350).toBe(true)
  })

  it('round-trips false through export/import, old exports import as true', () => {
    const { database } = databaseWithSavedTeam(oldSaveTeam({ beta7350: false }))
    database.pandoTeams.getOrCreate('Noelle')
    const exported = database.exportGOOD()
    const exportedTeams = exported['pandoTeams'] as Array<
      Record<string, unknown>
    >
    expect(exportedTeams).toHaveLength(1)
    expect(exportedTeams[0]).toMatchObject({
      id: 'pandoTeam_primary_Noelle',
      beta7350: false,
    })

    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(structuredClone(exported), false, false, false)
    expect(imported.pandoTeams.get('Noelle')?.beta7350).toBe(false)
    expect(imported.pandoTeams.get('Noelle')?.conditionals).toEqual([
      conditional,
    ])
    expect(imported.pandoTeams.get('Noelle')?.teammates).toEqual([
      'Nahida',
      '',
      '',
    ])

    // An export written before the field existed imports with beta on.
    const oldExport = structuredClone(exported)
    delete (oldExport['pandoTeams'] as Array<Record<string, unknown>>)[0]![
      'beta7350'
    ]
    const importedOld = new ArtCharDatabase(1, new SandboxStorage())
    importedOld.importGOOD(oldExport, false, false, false)
    expect(importedOld.pandoTeams.get('Noelle')?.beta7350).toBe(true)
    expect(importedOld.pandoTeams.get('Noelle')?.conditionals).toEqual([
      conditional,
    ])
  })
})
