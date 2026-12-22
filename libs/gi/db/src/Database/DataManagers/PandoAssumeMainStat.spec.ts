import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'

function dbWith(entries: Record<string, unknown>) {
  const storage = new SandboxStorage()
  for (const [k, v] of Object.entries(entries)) storage.set(k, v)
  return new ArtCharDatabase(1, storage)
}

describe('mainStatAssumptionLevel', () => {
  it('defaults 0, malformed catches to 0, valid levels keep', () => {
    for (const [val, want] of [
      [undefined, 0],
      [12.5, 0],
      [99, 0],
      [-4, 0],
      [20, 20],
      [16, 16],
    ] as const) {
      const db = dbWith({
        pandoOptConfig_0: { mainStatAssumptionLevel: val },
      })
      expect(db.pandoOptConfigs.get('pandoOptConfig_0')?.mainStatAssumptionLevel).toBe(want)
    }
  })
  it('saved build keeps snapshot level; old save without field ok', () => {
    const db = dbWith({
      pandoSavedBuild_0: {
        name: 'a',
        characterKey: 'HuTao',
        artIds: {},
        mainStatAssumptionLevel: 20,
      },
      pandoSavedBuild_1: { name: 'b', characterKey: 'HuTao', artIds: {} },
    })
    expect(db.pandoSavedBuilds.get('pandoSavedBuild_0')?.mainStatAssumptionLevel).toBe(20)
    expect(db.pandoSavedBuilds.get('pandoSavedBuild_1')?.mainStatAssumptionLevel).toBeUndefined()
  })
})
