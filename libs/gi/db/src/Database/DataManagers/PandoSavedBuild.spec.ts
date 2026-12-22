import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { equipPandoBuild } from './PandoSavedBuildDataManager'
import { initialWeapon } from './WeaponDataManager'

function databaseWith(entries: Record<string, unknown> = {}) {
  const storage = new SandboxStorage()
  for (const [key, value] of Object.entries(entries)) storage.set(key, value)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

const emptyArtIds = {
  flower: undefined,
  plume: undefined,
  sands: undefined,
  goblet: undefined,
  circlet: undefined,
}

function newArt(
  database: ArtCharDatabase,
  slotKey: 'flower' | 'plume',
  location = ''
) {
  return database.arts.new({
    setKey: 'CrimsonWitchOfFlames',
    rarity: 5,
    level: 20,
    slotKey,
    mainStatKey: slotKey === 'flower' ? 'hp' : 'atk',
    substats: [],
    location: location as never,
    lock: false,
  })
}

describe('PandoSavedBuildDataManager', () => {
  it('loads old/malformed entries without losing healthy builds', () => {
    const { database } = databaseWith({
      pandoSavedBuild_0: {
        name: 'Hu Tao CW',
        characterKey: 'HuTao',
        artIds: { flower: 'artifact_404' },
        weaponId: 'weapon_404',
        score: 12345,
        targetLabel: 'Charge ATK',
        createdAt: 1000,
      },
      // Broken fields drop individually, entry survives.
      pandoSavedBuild_1: {
        name: 42,
        characterKey: 'HuTao',
        artIds: 'nope',
        weaponId: 7,
        score: 'high',
        createdAt: 'yesterday',
      },
      // Pre-feature / minimal entry.
      pandoSavedBuild_2: { characterKey: 'Yelan' },
    })
    const builds = database.pandoSavedBuilds.forCharacter('HuTao')
    expect(builds).toHaveLength(2)
    const good = builds.find((b) => b.id === 'pandoSavedBuild_0')!
    expect(good.name).toBe('Hu Tao CW')
    // Dangling ids are kept so the UI can warn about missing pieces.
    expect(good.artIds.flower).toBe('artifact_404')
    expect(good.weaponId).toBe('weapon_404')
    expect(good.score).toBe(12345)
    const broken = builds.find((b) => b.id === 'pandoSavedBuild_1')!
    expect(broken.name).toBe('')
    expect(broken.artIds).toEqual(emptyArtIds)
    expect(broken.weaponId).toBeUndefined()
    expect(broken.score).toBeUndefined()
    expect(database.pandoSavedBuilds.forCharacter('Yelan')).toHaveLength(1)
  })

  it('CRUD: save trims, rename rejects empty, delete removes', () => {
    const { storage, database } = databaseWith()
    const id = database.pandoSavedBuilds.saveBuild({
      name: '  Build A  ',
      characterKey: 'HuTao',
      artIds: emptyArtIds,
      score: 100,
    })!
    expect(id).toBeTruthy()
    expect(database.pandoSavedBuilds.get(id)?.name).toBe('Build A')
    expect(
      database.pandoSavedBuilds.saveBuild({
        name: '   ',
        characterKey: 'HuTao',
        artIds: emptyArtIds,
      })
    ).toBeUndefined()
    expect(database.pandoSavedBuilds.renameBuild(id, '  ')).toBe(false)
    expect(database.pandoSavedBuilds.get(id)?.name).toBe('Build A')
    expect(database.pandoSavedBuilds.renameBuild(id, ' Build B ')).toBe(true)
    // Survives reload (F5).
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoSavedBuilds.get(id)?.name).toBe('Build B')
    expect(reloaded.pandoSavedBuilds.deleteBuild(id)).toBe(true)
    expect(reloaded.pandoSavedBuilds.forCharacter('HuTao')).toHaveLength(0)
  })

  it('exports under its own GO key and GOOD import does not drop builds', () => {
    const { database } = databaseWith()
    const id = database.pandoSavedBuilds.saveBuild({
      name: 'Keep me',
      characterKey: 'HuTao',
      artIds: emptyArtIds,
    })!
    const exported = database.exportGOOD() as Record<string, unknown>
    // Separate Pando key, never inside standard GOOD fields.
    expect(exported.pandoSavedBuilds).toEqual([
      expect.objectContaining({ id, name: 'Keep me' }),
    ])
    expect(JSON.stringify(exported.artifacts ?? [])).not.toContain('Keep me')
    // Importing a plain GOOD file (no Pando keys) keeps saved builds.
    database.importGOOD(
      {
        format: 'GOOD',
        version: 3,
        source: 'Scanner',
        characters: [],
        weapons: [],
        artifacts: [],
      } as never,
      false,
      false,
      false
    )
    expect(database.pandoSavedBuilds.get(id)?.name).toBe('Keep me')
    // Backup round-trip restores them in a fresh database.
    const { database: restored } = databaseWith()
    restored.importGOOD(structuredClone(exported) as never, false, false, false)
    expect(restored.pandoSavedBuilds.get(id)?.name).toBe('Keep me')
  })
})

describe('equipPandoBuild', () => {
  it('swaps artifacts with the previous owner, one owner per piece', () => {
    const { database } = databaseWith()
    const hutaoFlower = newArt(database, 'flower', 'HuTao')
    const yelanFlower = newArt(database, 'flower', 'Yelan')
    const summary = equipPandoBuild(database, 'HuTao', {
      artIds: { ...emptyArtIds, flower: yelanFlower },
    })
    expect(summary.swappedArtifacts).toEqual([
      { slotKey: 'flower', fromCharacterKey: 'Yelan' },
    ])
    expect(database.arts.get(yelanFlower)?.location).toBe('HuTao')
    // Hu Tao's old flower went to Yelan instead of vanishing.
    expect(database.arts.get(hutaoFlower)?.location).toBe('Yelan')
    expect(database.chars.get('HuTao')?.equippedArtifacts.flower).toBe(
      yelanFlower
    )
    expect(database.chars.get('Yelan')?.equippedArtifacts.flower).toBe(
      hutaoFlower
    )
  })

  it('swaps weapons between characters, nobody left weaponless', () => {
    const { database } = databaseWith()
    database.chars.getWithInitWeapon('HuTao')
    database.chars.getWithInitWeapon('Zhongli')
    const hutaoWeapon = database.chars.get('HuTao')!.equippedWeapon
    const zhongliWeapon = database.chars.get('Zhongli')!.equippedWeapon
    const summary = equipPandoBuild(database, 'HuTao', {
      artIds: emptyArtIds,
      weaponId: zhongliWeapon,
    })
    expect(summary.weaponSwappedWith).toBe('Zhongli')
    expect(database.weapons.get(zhongliWeapon)?.location).toBe('HuTao')
    expect(database.weapons.get(hutaoWeapon)?.location).toBe('Zhongli')
    expect(database.chars.get('HuTao')?.equippedWeapon).toBe(zhongliWeapon)
    expect(database.chars.get('Zhongli')?.equippedWeapon).toBe(hutaoWeapon)
  })

  it('reports missing pieces and weapon type mismatch without crashing', () => {
    const { database } = databaseWith()
    const plume = newArt(database, 'plume')
    const bowId = database.weapons.new(initialWeapon('Slingshot'))
    const summary = equipPandoBuild(database, 'HuTao', {
      artIds: { ...emptyArtIds, flower: 'artifact_404', plume },
      weaponId: bowId,
    })
    expect(summary.missingArtifacts).toEqual(['flower'])
    expect(summary.weaponTypeMismatch).toBe(true)
    // Artifacts still equip; the bow stays unowned, Hu Tao keeps a weapon.
    expect(database.arts.get(plume)?.location).toBe('HuTao')
    expect(database.weapons.get(bowId)?.location).toBe('')
    expect(database.chars.get('HuTao')?.equippedWeapon).toBeTruthy()

    const missing = equipPandoBuild(database, 'HuTao', {
      artIds: emptyArtIds,
      weaponId: 'weapon_404',
    })
    expect(missing.weaponMissing).toBe(true)
  })
})

describe('generated build list removal', () => {
  it('removeGeneratedBuild/clearGeneratedBuilds keep list metadata', () => {
    const { database } = databaseWith({
      pandoGeneratedBuildList_0: {
        builds: [
          { value: 3, artIds: {} },
          { value: 'broken', artIds: {} },
          { value: 1, artIds: {} },
        ],
        buildDate: 999,
        configSignature: 'sig',
      },
    })
    const list = database.pandoGeneratedBuildList.get(
      'pandoGeneratedBuildList_0'
    )!
    // One broken score no longer wipes the list.
    expect(list.builds.map((b) => b.value)).toEqual([3, 0, 1])
    expect(
      database.pandoGeneratedBuildList.removeGeneratedBuild(
        'pandoGeneratedBuildList_0',
        1
      )
    ).toBe(true)
    expect(
      database.pandoGeneratedBuildList
        .get('pandoGeneratedBuildList_0')
        ?.builds.map((b) => b.value)
    ).toEqual([3, 1])
    expect(
      database.pandoGeneratedBuildList.clearGeneratedBuilds(
        'pandoGeneratedBuildList_0'
      )
    ).toBe(true)
    const cleared = database.pandoGeneratedBuildList.get(
      'pandoGeneratedBuildList_0'
    )!
    expect(cleared.builds).toEqual([])
    expect(cleared.buildDate).toBe(999)
    expect(cleared.configSignature).toBe('sig')
  })
})
