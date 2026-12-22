import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { setFilterConfigOf } from './PandoOptConfigDataManager'
import { projectTeamForMember } from './PandoTeamDataManager'

// M4b-2: set filter (modes + artSetExclusion + pin lists + required set)
// on the per-member opt config. Migration convention: a pre-M4b save has
// only `allowRainbow` -- true meant no shape restriction (all 3 modes),
// false meant 4+1 only (allow4pc alone).
describe('PandoOptConfig set filter (M4b-2)', () => {
  const load = (saved: Record<string, unknown>) => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', saved)
    const database = new ArtCharDatabase(1, storage)
    return database.pandoOptConfigs.get('pandoOptConfig_0')!
  }

  it('migrates allowRainbow=true to all three modes', () => {
    const config = load({ allowRainbow: true, levelLow: 5 })
    expect(config.levelLow).toBe(5)
    expect(config.allow4pc).toBe(true)
    expect(config.allow2pc2pc).toBe(true)
    expect(config.allowRainbow).toBe(true)
    expect(config.artSetExclusion).toEqual({})
    expect(config.requiredArtSet).toBeUndefined()
  })

  it('migrates allowRainbow=false / absent to 4+1 only (old behaviour)', () => {
    for (const saved of [{ allowRainbow: false }, {}]) {
      const config = load(saved)
      expect(config.allow4pc).toBe(true)
      expect(config.allow2pc2pc).toBe(false)
      expect(config.allowRainbow).toBe(false)
    }
  })

  it('explicit modes win; a malformed half derives alone', () => {
    const config = load({
      allow4pc: false,
      allow2pc2pc: true,
      allowRainbow: false,
    })
    expect([config.allow4pc, config.allow2pc2pc, config.allowRainbow]).toEqual([
      false,
      true,
      false,
    ])
    const half = load({
      allow4pc: 'yes',
      allow2pc2pc: false,
      allowRainbow: true,
    })
    expect(half.allow4pc).toBe(true)
    expect(half.allow2pc2pc).toBe(false)
    expect(half.allowRainbow).toBe(true)
  })

  it('exclusion catch layers drop only the malformed entry', () => {
    const config = load({
      levelLow: 7,
      artSetExclusion: {
        ViridescentVenerer: [4, 2, 4, 3, '2'],
        CrimsonWitchOfFlames: 'ban',
        NoblesseOblige: [9],
        PrayersForDestiny: [2],
        NotASet: [2, 4],
        rainbow: [2],
      },
      requiredArtSet: 'NotASet',
      setFilter2: ['GladiatorsFinale', 'GladiatorsFinale', 'Nope'],
      setFilter4: 'GladiatorsFinale',
    })
    expect(config.levelLow).toBe(7)
    expect(config.artSetExclusion).toEqual({
      ViridescentVenerer: [2, 4],
      rainbow: [2],
    })
    expect(config.requiredArtSet).toBeUndefined()
    expect(config.setFilter2).toEqual(['GladiatorsFinale'])
    expect(config.setFilter4).toEqual([])
    // Wholly malformed exclusion catches to {}, config survives.
    expect(load({ artSetExclusion: 42 }).artSetExclusion).toEqual({})
    expect(load({ artSetExclusion: [2, 4] }).artSetExclusion).toEqual({})
  })

  it('setFilterConfigOf is the one derivation to the solver shape', () => {
    const config = load({
      allow4pc: false,
      allow2pc2pc: true,
      allowRainbow: false,
      artSetExclusion: { ViridescentVenerer: [4] },
      requiredArtSet: 'CrimsonWitchOfFlames',
      setFilter2: ['GladiatorsFinale'],
      setFilter4: ['NoblesseOblige'],
    })
    expect(setFilterConfigOf(config)).toEqual({
      allow4pc: false,
      allow2pc2pc: true,
      allowRainbow: false,
      exclusion: { ViridescentVenerer: [4] },
      requiredSet: 'CrimsonWitchOfFlames',
      fourPcSets: ['NoblesseOblige'],
      twoPcSets: ['GladiatorsFinale'],
    })
  })

  it('per-member: tab switch never overwrites another member filter', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    const teamId = database.pandoTeams.createTeam('QA', ['HuTao', 'Yelan'])
    database.pandoTeams.ensureTeamMemberOptConfig(teamId, 'HuTao')
    database.pandoTeams.ensureTeamMemberOptConfig(teamId, 'Yelan')
    const team = database.pandoTeams.get(teamId)!
    const huTaoId = team.memberConfigs.HuTao!.optConfigId!
    const yelanId = team.memberConfigs.Yelan!.optConfigId!
    expect(huTaoId).not.toBe(yelanId)

    database.pandoOptConfigs.set(huTaoId, {
      allow4pc: false,
      allow2pc2pc: true,
      allowRainbow: false,
      artSetExclusion: { CrimsonWitchOfFlames: [4] },
    })
    database.pandoOptConfigs.set(yelanId, {
      allow4pc: true,
      allow2pc2pc: false,
      allowRainbow: true,
      requiredArtSet: 'EmblemOfSeveredFate',
    })

    // Projecting each tab resolves that member's own config.
    const record = database.pandoTeams.get(teamId)!
    const huTaoCfg = database.pandoOptConfigs.get(
      projectTeamForMember(record, 'HuTao')!.team.optConfigId!
    )!
    const yelanCfg = database.pandoOptConfigs.get(
      projectTeamForMember(record, 'Yelan')!.team.optConfigId!
    )!
    expect(huTaoCfg.allow2pc2pc).toBe(true)
    expect(huTaoCfg.artSetExclusion).toEqual({ CrimsonWitchOfFlames: [4] })
    expect(huTaoCfg.requiredArtSet).toBeUndefined()
    expect(yelanCfg.allowRainbow).toBe(true)
    expect(yelanCfg.artSetExclusion).toEqual({})
    expect(yelanCfg.requiredArtSet).toBe('EmblemOfSeveredFate')
  })
})
