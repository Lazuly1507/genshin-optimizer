import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

describe('PandoTeam superconduct/oppInsidePole', () => {
  it('defaults off, catches malformed, keeps true', () => {
    expect(initialPandoTeam().superconduct).toBe(false)
    expect(initialPandoTeam().oppInsidePole).toBe(false)
    const storage = new SandboxStorage()
    storage.set('pandoTeam_Noelle', {
      conditionals: [],
      teammates: ['Nahida', '', ''],
      activeMember: '1',
      superconduct: 'yes',
      oppInsidePole: true,
    })
    const team = new ArtCharDatabase(1, storage).pandoTeams.get('Noelle')
    expect(team?.superconduct).toBe(false)
    expect(team?.oppInsidePole).toBe(true)
  })
})
