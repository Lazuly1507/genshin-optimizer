import { createTestDBStorage } from '@genshin-optimizer/common/database'
import { allArtifactSetKeys, artMaxLevel } from '@genshin-optimizer/gi/consts'
import { allStats } from '@genshin-optimizer/gi/stats'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { validateArtifact } from './ArtifactDataManager'

describe('ArtifactDataManager', () => {
  let database: ArtCharDatabase
  let artifacts: ArtCharDatabase['arts']

  beforeEach(() => {
    const dbStorage = createTestDBStorage('go')
    database = new ArtCharDatabase(1, dbStorage)
    artifacts = database.arts
  })

  function getValidFlowerSetKey() {
    return allArtifactSetKeys.find(
      (setKey) =>
        allStats.art.data[setKey].slots.includes('flower') &&
        allStats.art.data[setKey].rarities.includes(5)
    )!
  }

  it('should reject level exceeding max for rarity', () => {
    const validSetKey = getValidFlowerSetKey()
    const invalid = {
      setKey: validSetKey,
      rarity: 5,
      level: artMaxLevel[5] + 1,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [],
      location: '',
      lock: false,
    }
    expect(artifacts['validate'](invalid)).toBeUndefined()
  })

  it('should reject substat with same key as mainstat', () => {
    const validSetKey = getValidFlowerSetKey()
    const invalid = {
      setKey: validSetKey,
      rarity: 5,
      level: 10,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [{ key: 'hp', value: 100 }],
      location: '',
      lock: false,
    }
    expect(artifacts['validate'](invalid)).toBeUndefined()
  })

  it('does not invent an unactivated line from empty padding', () => {
    // Regression: parseSubstats pads unactivatedSubstats to 4 empty
    // slots and validateArtifact kept them, so the editor saw an
    // unactivated line on every piece and disabled substat 4's value
    // input at level 4+ (the 4th substat could not be entered).
    const art = validateArtifact(
      {
        setKey: 'EmblemOfSeveredFate',
        rarity: 5,
        level: 20,
        slotKey: 'flower',
        mainStatKey: 'hp',
        substats: [
          { key: 'critRate_', value: 10.5 },
          { key: 'critDMG_', value: 14 },
          { key: 'atk_', value: 10.5 },
          { key: 'enerRech_', value: 0 },
        ],
        location: '',
        lock: false,
      },
      true
    )
    expect(art?.substats[3]).toEqual({ key: 'enerRech_', value: 0 })
    expect(art?.unactivatedSubstats).toBeUndefined()
  })

  it('keeps a real unactivated line below level 4 and unlocks it at 4', () => {
    const base = {
      setKey: 'EmblemOfSeveredFate',
      rarity: 5,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [
        { key: 'critRate_', value: 3.9 },
        { key: 'critDMG_', value: 7.8 },
        { key: 'atk_', value: 5.8 },
      ],
      unactivatedSubstats: [{ key: 'enerRech_', value: 6.5 }],
      location: '',
      lock: false,
    }
    const low = validateArtifact({ ...base, level: 0 }, true)
    expect(low?.unactivatedSubstats).toEqual([{ key: 'enerRech_', value: 6.5 }])
    const unlocked = validateArtifact({ ...base, level: 4 }, true)
    expect(unlocked?.substats[3]).toEqual({ key: 'enerRech_', value: 6.5 })
    expect(unlocked?.unactivatedSubstats).toEqual([])
  })
})
