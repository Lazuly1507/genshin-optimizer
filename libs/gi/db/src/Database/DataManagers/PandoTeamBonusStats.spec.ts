import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam, pandoBonusStatKeys } from './PandoTeamDataManager'

// M1c: manual bonus stats for the optimized character. Old saves have no
// field; one malformed stat must not wipe the others or the saved team.
const conditional = {
  sheet: 'ViridescentVenerer',
  src: '1',
  dst: null,
  condKey: 'swirlpyro',
  condValue: 1,
}
function databaseWithSavedTeam(overrides: Record<string, unknown> = {}) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Xiangling', {
    conditionals: [conditional],
    teammates: ['Sucrose', '', ''],
    ...overrides,
  })
  return new ArtCharDatabase(1, storage)
}

describe('PandoTeam bonus stats (M1c)', () => {
  it('defaults empty and offers only live-bucket keys', () => {
    expect(initialPandoTeam().bonusStats).toEqual({})
    // 29 core (16 core/base/all + 8 element DMG% + 5 move DMG%) + 68
    // scoped: dmgInc 5 move + 8 element + 14 transformative, reaction
    // DMG% x18, scoped CRIT Rate 8 element + 5 move + 10 crittable trans.
    expect(pandoBonusStatKeys).toHaveLength(97)
    expect(new Set(pandoBonusStatKeys).size).toBe(97)
    for (const key of [
      'pyro_dmg_',
      'skill_dmgInc',
      'pyro_dmgInc',
      'overloaded_dmgInc',
      'stellarswirl_dmgInc',
      'overloaded_dmg_',
      'vaporize_dmg_',
      'aggravate_dmg_',
      'pyro_critRate_',
      'skill_critRate_',
      'bloom_critRate_',
      'swirl_critRate_',
    ])
      expect(pandoBonusStatKeys).toContain(key)
    // Untagged flat leaks everywhere; non-crittable trans CRIT and
    // amplifying/catalyze flat have no bucket. None are offered.
    for (const key of [
      'all_dmgInc',
      'overloaded_critRate_',
      'vaporize_dmgInc',
      'spread_dmgInc',
    ])
      expect(pandoBonusStatKeys).not.toContain(key as never)
  })

  it('old save without the field loads intact', () => {
    const team = databaseWithSavedTeam().pandoTeams.get('Xiangling')!
    expect(team.bonusStats).toEqual({})
    expect(team.conditionals).toEqual([conditional])
    expect(team.teammates).toEqual(['Sucrose', '', ''])
  })

  it('one malformed stat drops only itself; unknown keys are dropped', () => {
    const team = databaseWithSavedTeam({
      bonusStats: {
        atk_: 20,
        eleMas: 'lots',
        critDMG_: Number.NaN,
        pyro_dmg_: 30,
        skill_dmgInc: 1000,
        overloaded_dmg_: 50,
        pyro_critRate_: 'lots',
        bloom_critRate_: Number.POSITIVE_INFINITY,
        all_dmgInc: 500,
        bogus: 1,
      },
    }).pandoTeams.get('Xiangling')!
    expect(team.bonusStats).toEqual({
      atk_: 20,
      pyro_dmg_: 30,
      skill_dmgInc: 1000,
      overloaded_dmg_: 50,
    })
    expect(team.conditionals).toEqual([conditional])
  })

  it('non-object bonusStats falls back to empty, team survives', () => {
    for (const bonusStats of ['x', 42, null, [1, 2]])
      expect(
        databaseWithSavedTeam({ bonusStats }).pandoTeams.get('Xiangling')
          ?.bonusStats
      ).toEqual({})
  })

  it('setBonusStat merges, keeps zero rows and removes one stat', () => {
    const database = databaseWithSavedTeam()
    const teams = database.pandoTeams
    teams.setBonusStat('Xiangling', 'atk_', 20)
    teams.setBonusStat('Xiangling', 'eleMas', 0)
    expect(teams.get('Xiangling')!.bonusStats).toEqual({
      atk_: 20,
      eleMas: 0,
    })
    teams.setBonusStat('Xiangling', 'atk_', undefined)
    expect(teams.get('Xiangling')!.bonusStats).toEqual({ eleMas: 0 })
  })
})
