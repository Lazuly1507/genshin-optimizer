import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

// Polestar stacks: -1 = off (default), 0..12 = stack; malformed or
// out-of-range saves catch to -1, never wiping the team.
function databaseWithSavedTeam(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Noelle', team)
  return new ArtCharDatabase(1, storage)
}
const base = {
  conditionals: [],
  teammates: ['Nahida', '', ''],
  activeMember: '1',
}
describe('PandoTeam polestarStacks', () => {
  it('defaults off, catches malformed, keeps valid stacks', () => {
    expect(initialPandoTeam().polestarStacks).toBe(-1)
    for (const bad of [undefined, '3', 13, -2, 1.5])
      expect(
        databaseWithSavedTeam({ ...base, polestarStacks: bad }).pandoTeams.get(
          'Noelle'
        )?.polestarStacks
      ).toBe(-1)
    for (const ok of [-1, 0, 12])
      expect(
        databaseWithSavedTeam({ ...base, polestarStacks: ok }).pandoTeams.get(
          'Noelle'
        )?.polestarStacks
      ).toBe(ok)
  })
})
