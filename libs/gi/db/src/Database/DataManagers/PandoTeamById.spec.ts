import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { pandoPrimaryTeamId } from './PandoTeamDataManager'

// Team-UI step 1: `pandoTeams` keyed by teamId, safe migration of the
// character-keyed saves, and the flat shim `/optimize` still runs on.
// The real-fixture GOOD round-trip lives in `PandoGoodRoundTrip.test.ts`
// (its input is still a legacy character-keyed entry); here the GOOD
// branch covers many teams plus legacy JSON import.

const conditional = {
  sheet: 'Yelan',
  src: '1',
  dst: null,
  condKey: 'burst',
  condValue: 1,
}
const ref = { sheet: 'HuTao', name: 'charged', dim: 'dmg' }
const multiOpt = {
  enabled: true,
  rows: [
    { id: 'a', ref, weight: 2.5, field: 'offField', reaction: 'vaporize' },
  ],
}
const enemyRes = {
  physical: 0.1,
  anemo: 0.1,
  geo: 0.1,
  electro: 0.1,
  hydro: 0.5,
  pyro: -0.2,
  cryo: 0.1,
  dendro: 0.1,
}

/** A full pre-step-1 team: every field the flat schema had. */
function legacyTeam(overrides: Record<string, unknown> = {}) {
  return {
    conditionals: [conditional],
    enemyLvl: 90,
    enemyRes,
    enemyDefRed_: 0.3,
    enemyDefIgn: 0.6,
    amp: 'vaporize',
    cata: '',
    critMode: 'crit',
    beta7350: false,
    enemyFrozen: true,
    hasShield: true,
    geoResShred: false,
    nearbyDendro1: true,
    nearbyDendro2: false,
    forceOnField: true,
    ref,
    collapsedOptCategories: ['skill'],
    teammates: ['Yelan', 'Zhongli', ''],
    activeMember: '1',
    bonusStats: { hp_: 20, critDMG_: 50 },
    multiOpt,
    ...overrides,
  }
}

describe('Pando teams by teamId', () => {
  it('migrates a legacy save with no field lost, shim view identical', () => {
    const storage = new SandboxStorage()
    storage.set('pandoTeam_HuTao', legacyTeam())
    const database = new ArtCharDatabase(1, storage)
    const teamId = pandoPrimaryTeamId('HuTao')

    expect(database.pandoTeams.keys).toEqual([teamId])
    expect(storage.keys).not.toContain('pandoTeam_HuTao')
    const team = database.pandoTeams.get(teamId)!
    expect(team).toMatchObject({
      name: '',
      members: ['HuTao', 'Yelan', 'Zhongli', ''],
      onField: '1',
      primaryFor: 'HuTao',
      conditionals: [conditional],
      enemyLvl: 90,
      enemyRes,
      enemyDefRed_: 0.3,
      enemyDefIgn: 0.6,
      beta7350: false,
      enemyFrozen: true,
      hasShield: true,
      geoResShred: false,
      nearbyDendro1: true,
      nearbyDendro2: false,
    })
    expect(team.memberConfigs.HuTao).toEqual({
      amp: 'vaporize',
      cata: '',
      critMode: 'crit',
      forceOnField: true,
      ref,
      collapsedOptCategories: ['skill'],
      optConfigId: undefined,
      bonusStats: { hp_: 20, critDMG_: 50 },
      multiOpt,
    })
    // The flat shim serves the same team the old manager served.
    expect(database.pandoTeams.get('HuTao')).toBe(team)
    expect(team.teammates).toEqual(['Yelan', 'Zhongli', ''])
    expect(team.activeMember).toBe('1')
    expect(team.critMode).toBe('crit')
    // Storage holds the record only, no flat duplicate.
    const stored = storage.get(`pandoTeamById_${teamId}`)
    expect(stored.teammates).toBeUndefined()
    expect(stored.critMode).toBeUndefined()
    expect(stored.members).toEqual(['HuTao', 'Yelan', 'Zhongli', ''])
  })

  it('is idempotent: reload and legacy re-import keep id and count', () => {
    const storage = new SandboxStorage()
    storage.set('pandoTeam_HuTao', legacyTeam())
    const first = new ArtCharDatabase(1, storage)
    const teamId = pandoPrimaryTeamId('HuTao')
    const before = JSON.stringify(first.exportGOOD()['pandoTeams'])

    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.keys).toEqual([teamId])
    expect(JSON.stringify(reloaded.exportGOOD()['pandoTeams'])).toBe(before)

    // Importing the same legacy JSON again lands on the same record.
    reloaded.importGOOD(
      {
        format: 'GOOD',
        source: 'Genshin Optimizer',
        version: 3,
        pandoTeams: [{ id: 'HuTao', ...legacyTeam() }],
      } as never,
      false,
      false,
      false
    )
    expect(reloaded.pandoTeams.keys).toEqual([teamId])
    expect(reloaded.pandoTeams.get('HuTao')?.beta7350).toBe(false)
  })

  it('one broken field or team never wipes the healthy teams', () => {
    const storage = new SandboxStorage()
    storage.set('pandoTeam_HuTao', legacyTeam())
    storage.set('pandoTeamById_pandoTeam_broken', 'not a team')
    storage.set('pandoTeamById_pandoTeam_damaged', {
      name: 42,
      members: [123, 'Yelan', 'Yelan', 'Nobody', 'Zhongli'],
      onField: '9',
      primaryFor: 'Nobody',
      enemyLvl: 'high',
      beta7350: 'yes',
      memberConfigs: {
        Yelan: 'bad',
        Zhongli: { critMode: 'crit', multiOpt: 'bad', ref },
        Nobody: { critMode: 'crit' },
      },
    })
    const database = new ArtCharDatabase(1, storage)

    expect(database.pandoTeams.get('HuTao')?.members).toEqual([
      'HuTao',
      'Yelan',
      'Zhongli',
      '',
    ])
    expect(database.pandoTeams.get('HuTao')?.beta7350).toBe(false)
    expect(database.pandoTeams.get('pandoTeam_broken')).toBeUndefined()
    const damaged = database.pandoTeams.get('pandoTeam_damaged')!
    expect(damaged.name).toBe('')
    expect(damaged.members).toEqual(['', 'Yelan', '', ''])
    expect(damaged.onField).toBe('1')
    expect(damaged.primaryFor).toBe('')
    expect(damaged.enemyLvl).toBe(100)
    expect(damaged.beta7350).toBe(true)
    // Only the malformed member dropped; the good one kept what parsed.
    expect(Object.keys(damaged.memberConfigs)).toEqual(['Zhongli'])
    expect(damaged.memberConfigs.Zhongli?.critMode).toBe('crit')
    expect(damaged.memberConfigs.Zhongli?.multiOpt).toEqual({
      enabled: false,
      rows: [],
    })
  })

  it('CRUD, member-config isolation and GOOD round-trip of many teams', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    const teams = database.pandoTeams
    const primary = teams.getOrCreate('HuTao')
    teams.setTeammate('HuTao', 0, 'Yelan')
    teams.set('HuTao', { critMode: 'crit', beta7350: false })
    // A second member config (what step 2 tabs will write) must survive
    // every flat shim write for Hu Tao.
    teams.set(primary.id, {
      memberConfigs: {
        ...teams.get(primary.id)!.memberConfigs,
        Yelan: {
          ...teams.get(primary.id)!.memberConfigs.HuTao!,
          critMode: 'nonCrit',
          optConfigId: undefined,
        },
      },
    })
    teams.set('HuTao', { critMode: 'avg' })
    teams.setConditional('HuTao', 'Yelan', 'burst', '1', null, 1)
    expect(teams.get(primary.id)?.memberConfigs.Yelan?.critMode).toBe('nonCrit')
    expect(teams.get('HuTao')?.critMode).toBe('avg')
    // Shim boundary: Yelan is only a teammate here, so asking for her
    // team creates her own primary team (old behaviour, step 2 decides).
    expect(teams.getOrCreate('Yelan').id).toBe(pandoPrimaryTeamId('Yelan'))
    expect(teams.get('Yelan')?.members).toEqual(['Yelan', '', '', ''])

    const created = teams.createTeam('Vape', ['HuTao', 'Yelan'])
    expect(teams.get(created)?.members).toEqual(['HuTao', 'Yelan', '', ''])
    expect(teams.renameTeam(created, 'Double Hydro')).toBe(true)
    expect(teams.renameTeam('pandoTeam_404', 'x')).toBe(false)
    const copy = teams.duplicateTeam(primary.id)!
    expect(copy).not.toBe(primary.id)
    expect(teams.get(copy)?.primaryFor).toBe('')
    expect(teams.get(copy)?.members).toEqual(teams.get(primary.id)?.members)
    expect(teams.get(copy)?.beta7350).toBe(false)
    // Solver config cloned, never shared with the original.
    const ownConfig = teams.get(primary.id)!.optConfigId!
    const copyConfig = teams.get(copy)!.memberConfigs.HuTao!.optConfigId!
    expect(copyConfig).not.toBe(ownConfig)
    expect(database.pandoOptConfigs.get(copyConfig)).toBeDefined()
    expect(
      teams
        .teamsContaining('Yelan')
        .map((team) => team.id)
        .sort()
    ).toEqual([primary.id, pandoPrimaryTeamId('Yelan'), created, copy].sort())

    const exported = database.exportGOOD()
    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(structuredClone(exported), false, false, false)
    expect(JSON.stringify(imported.exportGOOD()['pandoTeams'])).toBe(
      JSON.stringify(exported['pandoTeams'])
    )
    expect(imported.pandoTeams.get('HuTao')?.id).toBe(primary.id)
    expect(imported.pandoTeams.get(created)?.name).toBe('Double Hydro')
    // No Pando data inside the standard GOOD slices.
    expect(JSON.stringify(exported.characters ?? [])).not.toContain(
      'memberConfigs'
    )

    // Deleting down to (and past) the last team never crashes.
    for (const teamId of [...teams.keys])
      expect(teams.deleteTeam(teamId)).toBe(true)
    expect(teams.keys).toEqual([])
    expect(teams.deleteTeam(created)).toBe(false)
    expect(teams.getOrCreate('HuTao').members).toEqual(['HuTao', '', '', ''])
  })

  it('notifies characterKey listeners on record writes and vice versa', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    const teams = database.pandoTeams
    const seen: string[] = []
    teams.follow('HuTao', (key, reason) => seen.push(`${key}:${reason}`))
    const primary = teams.getOrCreate('HuTao')
    teams.follow(primary.id, (key, reason) => seen.push(`${key}:${reason}`))
    teams.renameTeam(primary.id, 'Renamed')
    teams.set('HuTao', { enemyLvl: 90 })
    expect(seen).toContain('HuTao:new')
    expect(seen.filter((s) => s === 'HuTao:update').length).toBeGreaterThan(1)
    expect(seen).toContain(`${primary.id}:update`)
    expect(teams.get('HuTao')?.name).toBe('Renamed')
  })
})
