import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'

// M1d: excludedLocations / artExclusion / useExcludedArts on the Pando
// opt config. Old saves have none of them; stale refs drop alone, never
// the saved config (same disease as the broken-ref fixes).
describe('PandoOptConfig exclusions (M1d)', () => {
  it('old save without the fields loads intact, defaults empty/false', () => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', { levelLow: 5, useEquipped: true })
    const database = new ArtCharDatabase(1, storage)
    const config = database.pandoOptConfigs.get('pandoOptConfig_0')!
    expect(config.levelLow).toBe(5)
    expect(config.useEquipped).toBe(true)
    expect(config.excludedLocations).toEqual([])
    expect(config.artExclusion).toEqual([])
    expect(config.weaponExclusion).toEqual([])
    expect(config.useExcludedArts).toBe(false)
  })

  it('keeps existing refs, drops dangling/duplicate/malformed ones', () => {
    const database = new ArtCharDatabase(1, new SandboxStorage())
    database.chars.getWithInitWeapon('Xiangling')
    database.chars.getWithInitWeapon('Bennett')
    database.arts.set('artifact_flower', {
      setKey: 'GladiatorsFinale',
      rarity: 5,
      level: 20,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [],
      location: 'Bennett',
      lock: false,
    } as never)
    const id = database.pandoOptConfigs.new()
    database.pandoOptConfigs.set(id, {
      levelLow: 5,
      // Nahida is a valid key but not in this DB; 'Nope' is not a key.
      excludedLocations: ['Bennett', 'Nahida', 'Nope'],
      artExclusion: ['artifact_flower', 'artifact_flower', 'artifact_gone'],
      weaponExclusion: [database.chars.get('Bennett')!.equippedWeapon, database.chars.get('Bennett')!.equippedWeapon, 'weapon_gone'],
      useExcludedArts: true,
    } as never)
    const config = database.pandoOptConfigs.get(id)!
    expect(config.levelLow).toBe(5)
    expect(config.excludedLocations).toEqual(['Bennett'])
    expect(config.artExclusion).toEqual(['artifact_flower'])
    expect(config.weaponExclusion).toEqual([database.chars.get('Bennett')!.equippedWeapon])
    expect(config.useExcludedArts).toBe(true)

    // Wholly malformed fields catch to empty, config survives.
    database.pandoOptConfigs.set(id, {
      excludedLocations: 'Bennett',
      artExclusion: 42,
      weaponExclusion: 'weapon_x',
      useExcludedArts: 'yes',
    } as never)
    const caught = database.pandoOptConfigs.get(id)!
    expect(caught.levelLow).toBe(5)
    expect(caught.excludedLocations).toEqual([])
    expect(caught.artExclusion).toEqual([])
    expect(caught.weaponExclusion).toEqual([])
    expect(caught.useExcludedArts).toBe(false)
  })
})
