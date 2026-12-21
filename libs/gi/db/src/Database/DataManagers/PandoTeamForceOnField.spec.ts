import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

// forceOnField lives on the saved Pando team like the resonance ticks and
// defaults off: old saves and malformed values parse to `false`, explicit
// `true` survives partial updates (including a target change, like
// critMode), reload, and GOOD import/export.
const conditional = {
  sheet: 'Bennett',
  src: '1',
  dst: null,
  condKey: 'activeInArea',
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
    ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
    collapsedOptCategories: [],
    teammates: ['Bennett', '', ''],
    activeMember: '1',
    ...overrides,
  }
}
function databaseWithSavedTeam(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Xiangling', team)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

describe('PandoTeam forceOnField', () => {
  it('defaults off on a new team and on old/malformed saves, team intact', () => {
    expect(initialPandoTeam().forceOnField).toBe(false)
    for (const saved of [
      oldSaveTeam(),
      oldSaveTeam({ forceOnField: 'yes' }),
      oldSaveTeam({ forceOnField: 1 }),
    ]) {
      const { database } = databaseWithSavedTeam(saved)
      const team = database.pandoTeams.get('Xiangling')
      expect(team?.forceOnField).toBe(false)
      expect(team?.conditionals).toEqual([conditional])
      expect(team?.teammates).toEqual(['Bennett', '', ''])
      expect(team?.activeMember).toBe('1')
      expect(team?.ref?.name).toBe('burst_dmgNado')
    }
  })

  it('keeps explicit true through partial updates, reload and GOOD', () => {
    const { storage, database } = databaseWithSavedTeam(
      oldSaveTeam({ forceOnField: true })
    )
    database.pandoTeams.getOrCreate('Xiangling')
    // A target change does not clear it, exactly like critMode.
    database.pandoTeams.set('Xiangling', {
      enemyLvl: 90,
      ref: { sheet: 'Xiangling', name: 'skill', dim: 'dmg' },
    })
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.get('Xiangling')).toMatchObject({
      forceOnField: true,
      enemyLvl: 90,
      activeMember: '1',
    })
    expect(reloaded.pandoTeams.get('Xiangling')?.ref?.name).toBe('skill')
    expect(reloaded.pandoTeams.get('Xiangling')?.conditionals).toEqual([
      conditional,
    ])

    const exported = reloaded.exportGOOD()
    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(structuredClone(exported), false, false, false)
    expect(imported.pandoTeams.get('Xiangling')?.forceOnField).toBe(true)

    // Export written before the field existed imports with the flag off.
    const oldExport = structuredClone(exported)
    // Member-level field: it lives in the member's config now.
    delete (
      (oldExport['pandoTeams'] as Array<Record<string, any>>)[0]![
        'memberConfigs'
      ]['Xiangling'] as Record<string, unknown>
    )['forceOnField']
    const importedOld = new ArtCharDatabase(1, new SandboxStorage())
    importedOld.importGOOD(oldExport, false, false, false)
    expect(importedOld.pandoTeams.get('Xiangling')?.forceOnField).toBe(false)
    expect(importedOld.pandoTeams.get('Xiangling')?.teammates).toEqual([
      'Bennett',
      '',
      '',
    ])
  })
})
