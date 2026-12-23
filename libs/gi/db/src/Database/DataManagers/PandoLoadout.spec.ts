import { SandboxStorage } from '@genshin-optimizer/common/database'
import type {
  ArtifactSlotKey,
  CharacterKey,
  MainStatKey,
} from '@genshin-optimizer/gi/consts'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import type { PandoArtIds } from './PandoGeneratedBuildListDataManager'
import {
  detectTeamLoadoutConflicts,
  findTeamsUsingBuild,
  type ResolvedMemberGear,
  resolveMemberGear,
} from './resolveMemberGear'
import { initialWeapon } from './WeaponDataManager'

function databaseWith(entries: Record<string, unknown> = {}) {
  const storage = new SandboxStorage()
  for (const [key, value] of Object.entries(entries)) storage.set(key, value)
  return { storage, database: new ArtCharDatabase(1, storage) }
}

const emptyArtIds: PandoArtIds = {
  flower: undefined,
  plume: undefined,
  sands: undefined,
  goblet: undefined,
  circlet: undefined,
}

const mainStatOf: Record<ArtifactSlotKey, MainStatKey> = {
  flower: 'hp',
  plume: 'atk',
  sands: 'hp_',
  goblet: 'pyro_dmg_',
  circlet: 'critRate_',
}

function newArt(
  database: ArtCharDatabase,
  slotKey: ArtifactSlotKey,
  location = ''
) {
  return database.arts.new({
    setKey: 'CrimsonWitchOfFlames',
    rarity: 5,
    level: 20,
    slotKey,
    mainStatKey: mainStatOf[slotKey],
    substats: [],
    location: location as never,
    lock: false,
  })
}

/** Hu Tao with an equipped weapon + flower + sands, in a team with Yelan. */
function setup() {
  const { storage, database } = databaseWith()
  database.chars.getWithInitWeapon('HuTao')
  const equippedWeapon = database.chars.get('HuTao')!.equippedWeapon
  const equippedFlower = newArt(database, 'flower', 'HuTao')
  const equippedSands = newArt(database, 'sands', 'HuTao')
  const teamId = database.pandoTeams.createTeam('Loadout team', [
    'HuTao',
    'Yelan',
  ])
  return {
    storage,
    database,
    teamId,
    equippedWeapon,
    equippedFlower,
    equippedSands,
  }
}

function setLoadout(
  database: ArtCharDatabase,
  teamId: string,
  characterKey: CharacterKey,
  savedBuildId: string | undefined
) {
  expect(
    database.pandoTeams.updateProjectedTeam(teamId, characterKey, {
      savedBuildId,
    })
  ).toBe(true)
}

function saveBuild(
  database: ArtCharDatabase,
  characterKey: CharacterKey,
  artIds: Partial<PandoArtIds> = {},
  weaponId?: string
) {
  const id = database.pandoSavedBuilds.saveBuild({
    name: `${characterKey} build`,
    characterKey,
    artIds: { ...emptyArtIds, ...artIds },
    weaponId,
  })
  expect(id).toBeTruthy()
  return id!
}

describe('savedBuildId storage (M5 loadout)', () => {
  it('old save without savedBuildId loads with the rest of the config intact', () => {
    const { database } = databaseWith({
      pandoTeamById_team_old: {
        name: 'Old team',
        members: ['HuTao', 'Yelan', '', ''],
        memberConfigs: {
          HuTao: { critMode: 'crit', bonusStats: { atk_: 20 } },
        },
      },
    })
    const team = database.pandoTeams.get('team_old')!
    expect(team.members).toEqual(['HuTao', 'Yelan', '', ''])
    expect(team.memberConfigs.HuTao?.critMode).toBe('crit')
    expect(team.memberConfigs.HuTao?.bonusStats).toEqual({ atk_: 20 })
    expect(team.memberConfigs.HuTao?.savedBuildId).toBeUndefined()
  })

  it('garbage savedBuildId drops only the reference, never the team', () => {
    const { storage, database } = databaseWith({
      pandoTeamById_team_bad: {
        name: 'Bad ref team',
        members: ['HuTao', 'Yelan', '', ''],
        memberConfigs: {
          HuTao: { critMode: 'crit', savedBuildId: 42 },
          Yelan: { critMode: 'nonCrit', savedBuildId: { id: 'x' } },
        },
      },
    })
    const team = database.pandoTeams.get('team_bad')!
    expect(team.name).toBe('Bad ref team')
    expect(team.memberConfigs.HuTao?.critMode).toBe('crit')
    expect(team.memberConfigs.HuTao?.savedBuildId).toBeUndefined()
    expect(team.memberConfigs.Yelan?.critMode).toBe('nonCrit')
    expect(team.memberConfigs.Yelan?.savedBuildId).toBeUndefined()
    // And it stays dropped (not resurrected) after a reload.
    const reloaded = new ArtCharDatabase(1, storage)
    expect(
      reloaded.pandoTeams.get('team_bad')?.memberConfigs.HuTao?.savedBuildId
    ).toBeUndefined()
  })

  it('dangling savedBuildId is preserved through write + reload (unlike optConfigId)', () => {
    const { storage, database, teamId } = setup()
    setLoadout(database, teamId, 'HuTao', 'pandoSavedBuild_404')
    // A later unrelated write re-validates the whole record; the
    // dangling reference must survive it (GOOD import order relies on
    // this: teams are validated before saved builds exist).
    database.pandoTeams.renameTeam(teamId, 'Renamed')
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBe('pandoSavedBuild_404')
    const reloaded = new ArtCharDatabase(1, storage)
    expect(
      reloaded.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBe('pandoSavedBuild_404')
  })

  it('duplicateTeam copies the reference, not the saved build record', () => {
    const { database, teamId } = setup()
    const buildId = saveBuild(database, 'HuTao')
    setLoadout(database, teamId, 'HuTao', buildId)
    database.pandoTeams.ensureTeamMemberOptConfig(teamId, 'HuTao')
    const buildsBefore = database.pandoSavedBuilds.values.length

    const copyId = database.pandoTeams.duplicateTeam(teamId)!
    const copy = database.pandoTeams.get(copyId)!
    expect(copy.memberConfigs.HuTao?.savedBuildId).toBe(buildId)
    // Same shared build record, no clone; solver config still cloned.
    expect(database.pandoSavedBuilds.values).toHaveLength(buildsBefore)
    expect(copy.memberConfigs.HuTao?.optConfigId).toBeTruthy()
    expect(copy.memberConfigs.HuTao?.optConfigId).not.toBe(
      database.pandoTeams.get(teamId)?.memberConfigs.HuTao?.optConfigId
    )
    expect(findTeamsUsingBuild(database, buildId).sort()).toEqual(
      [teamId, copyId].sort()
    )
  })
})

describe('resolveMemberGear', () => {
  it('no savedBuildId resolves to equipped gear', () => {
    const { database, teamId, equippedWeapon, equippedFlower, equippedSands } =
      setup()
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved).toEqual({
      source: 'equipped',
      weaponId: equippedWeapon,
      artIds: { ...emptyArtIds, flower: equippedFlower, sands: equippedSands },
      missingWeapon: false,
      missingSlots: [],
    })
  })

  it('deleted build falls back to equipped gear and reports the buildId', () => {
    const { database, teamId, equippedWeapon, equippedFlower } = setup()
    setLoadout(database, teamId, 'HuTao', 'pandoSavedBuild_404')
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.source).toBe('fallback_deleted_build')
    expect(resolved.buildId).toBe('pandoSavedBuild_404')
    expect(resolved.weaponId).toBe(equippedWeapon)
    expect(resolved.artIds.flower).toBe(equippedFlower)
    expect(resolved.missingWeapon).toBe(false)
    expect(resolved.missingSlots).toEqual([])
  })

  it("another character's build falls back to equipped gear", () => {
    const { database, teamId, equippedFlower } = setup()
    const yelanBuild = saveBuild(database, 'Yelan', {
      flower: newArt(database, 'flower'),
    })
    setLoadout(database, teamId, 'HuTao', yelanBuild)
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.source).toBe('fallback_deleted_build')
    expect(resolved.buildId).toBe(yelanBuild)
    expect(resolved.artIds.flower).toBe(equippedFlower)
  })

  it('valid build supplies weapon/artifacts; empty build slots stay empty, never mixed', () => {
    const { database, teamId, equippedSands } = setup()
    const buildWeapon = database.weapons.new(initialWeapon('StaffOfHoma'))
    const buildFlower = newArt(database, 'flower')
    const buildPlume = newArt(database, 'plume')
    const buildId = saveBuild(
      database,
      'HuTao',
      { flower: buildFlower, plume: buildPlume },
      buildWeapon
    )
    setLoadout(database, teamId, 'HuTao', buildId)
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved).toEqual({
      source: 'loadout',
      buildId,
      weaponId: buildWeapon,
      // sands: build left it empty, so it is empty even though an
      // equipped sands exists — and it is not "missing".
      artIds: { ...emptyArtIds, flower: buildFlower, plume: buildPlume },
      missingWeapon: false,
      missingSlots: [],
    })
    expect(resolved.artIds.sands).not.toBe(equippedSands)
    // Resolution is read-only: locations/equipped gear untouched.
    expect(database.arts.get(buildFlower)?.location).toBe('')
    expect(database.weapons.get(buildWeapon)?.location).toBe('')
  })

  it('deleted or wrong-type build weapon substitutes the equipped weapon', () => {
    const { database, teamId, equippedWeapon } = setup()
    const buildFlower = newArt(database, 'flower')

    const deletedWeaponBuild = saveBuild(
      database,
      'HuTao',
      { flower: buildFlower },
      'weapon_404'
    )
    setLoadout(database, teamId, 'HuTao', deletedWeaponBuild)
    let resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.source).toBe('loadout')
    expect(resolved.missingWeapon).toBe(true)
    expect(resolved.weaponId).toBe(equippedWeapon)
    expect(resolved.artIds.flower).toBe(buildFlower)

    const bowId = database.weapons.new(initialWeapon('Slingshot'))
    const wrongTypeBuild = saveBuild(database, 'HuTao', {}, bowId)
    setLoadout(database, teamId, 'HuTao', wrongTypeBuild)
    resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.missingWeapon).toBe(true)
    expect(resolved.weaponId).toBe(equippedWeapon)
  })

  it('build without a weapon uses the equipped weapon, not missing', () => {
    const { database, teamId, equippedWeapon } = setup()
    const buildId = saveBuild(database, 'HuTao', {
      flower: newArt(database, 'flower'),
    })
    setLoadout(database, teamId, 'HuTao', buildId)
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.source).toBe('loadout')
    expect(resolved.weaponId).toBe(equippedWeapon)
    expect(resolved.missingWeapon).toBe(false)
  })

  it('deleted/wrong-slot build artifacts leave the slot undefined, never equipped-mixed', () => {
    const { database, teamId, equippedFlower } = setup()
    const buildGoblet = newArt(database, 'goblet')
    const buildId = saveBuild(database, 'HuTao', {
      flower: 'artifact_404',
      // A flower piece recorded in the plume slot: wrong slotKey.
      plume: newArt(database, 'flower'),
      goblet: buildGoblet,
    })
    setLoadout(database, teamId, 'HuTao', buildId)
    const resolved = resolveMemberGear(
      database,
      database.pandoTeams.get(teamId)!,
      'HuTao'
    )
    expect(resolved.source).toBe('loadout')
    expect(resolved.artIds.flower).toBeUndefined()
    expect(resolved.artIds.flower).not.toBe(equippedFlower)
    expect(resolved.artIds.plume).toBeUndefined()
    expect(resolved.artIds.goblet).toBe(buildGoblet)
    expect(resolved.missingSlots).toEqual(['flower', 'plume'])
  })
})

describe('detectTeamLoadoutConflicts / findTeamsUsingBuild', () => {
  const gear = (
    weaponId: string | undefined,
    artIds: Partial<PandoArtIds> = {}
  ): ResolvedMemberGear => ({
    source: 'loadout',
    weaponId,
    artIds: { ...emptyArtIds, ...artIds },
    missingWeapon: false,
    missingSlots: [],
  })

  it('reports duplicates across current members only, ignoring removed members', () => {
    const { database, teamId } = setup()
    const team = database.pandoTeams.get(teamId)! // HuTao + Yelan
    const conflicts = detectTeamLoadoutConflicts(team, {
      HuTao: gear('weapon_1', { flower: 'artifact_1', plume: 'artifact_2' }),
      Yelan: gear('weapon_1', { flower: 'artifact_1' }),
      // Zhongli is not in the team: sharing artifact_2 with Hu Tao is
      // not a conflict, and he must not appear in any member list.
      Zhongli: gear('weapon_1', { flower: 'artifact_1', plume: 'artifact_2' }),
    })
    expect(conflicts).toEqual([
      { id: 'weapon_1', kind: 'weapon', members: ['HuTao', 'Yelan'] },
      { id: 'artifact_1', kind: 'artifact', members: ['HuTao', 'Yelan'] },
    ])
  })

  it('no duplicates (or empty slots) means no conflicts', () => {
    const { database, teamId } = setup()
    const team = database.pandoTeams.get(teamId)!
    expect(
      detectTeamLoadoutConflicts(team, {
        HuTao: gear('weapon_1', { flower: 'artifact_1' }),
        Yelan: gear(undefined, {}),
      })
    ).toEqual([])
  })

  it('findTeamsUsingBuild counts current members only, ignoring removed-member configs', () => {
    const { database, teamId } = setup()
    const buildId = saveBuild(database, 'HuTao')
    setLoadout(database, teamId, 'HuTao', buildId)

    const otherTeamId = database.pandoTeams.createTeam('Other', [
      'HuTao',
      'Zhongli',
    ])
    setLoadout(database, otherTeamId, 'Zhongli', buildId)
    // Removing Zhongli keeps his member config but must stop counting.
    database.pandoTeams.setTeamMember(otherTeamId, 1, '')
    expect(
      database.pandoTeams.get(otherTeamId)?.memberConfigs.Zhongli?.savedBuildId
    ).toBe(buildId)

    const thirdTeamId = database.pandoTeams.createTeam('Third', ['Yelan'])
    setLoadout(database, thirdTeamId, 'Yelan', buildId)

    expect(findTeamsUsingBuild(database, buildId)).toEqual([
      teamId,
      thirdTeamId,
    ])
    expect(findTeamsUsingBuild(database, 'pandoSavedBuild_404')).toEqual([])
  })
})

describe('savedBuildId GOOD round-trip', () => {
  it('link survives export/import (teams imported before saved builds), no standard-field leak', () => {
    const { database, teamId } = setup()
    const buildId = saveBuild(database, 'HuTao', {
      flower: newArt(database, 'flower'),
    })
    setLoadout(database, teamId, 'HuTao', buildId)

    const exported = database.exportGOOD() as Record<string, any>
    const exportedTeam = exported['pandoTeams'].find(
      (t: any) => t.id === teamId
    )
    expect(exportedTeam.memberConfigs.HuTao.savedBuildId).toBe(buildId)
    expect(exportedTeam.savedBuildId).toBeUndefined()
    expect(exported['pandoSavedBuilds']).toEqual([
      expect.objectContaining({ id: buildId }),
    ])
    // Nothing Pando leaks into standard GOOD fields.
    for (const key of ['characters', 'weapons', 'artifacts']) {
      const json = JSON.stringify(exported[key] ?? [])
      expect(json).not.toContain('savedBuildId')
      expect(json).not.toContain(buildId)
    }

    // Fresh import: `dataManagers` order validates pandoTeams before
    // pandoSavedBuilds exists, so this only passes if the dangling-at-
    // validate-time reference is kept.
    const { database: restored } = databaseWith()
    restored.importGOOD(structuredClone(exported) as never, false, false, false)
    expect(
      restored.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBe(buildId)
    expect(restored.pandoSavedBuilds.get(buildId)).toBeDefined()
    expect(
      resolveMemberGear(restored, restored.pandoTeams.get(teamId)!, 'HuTao')
        .source
    ).toBe('loadout')
  })

  it('plain GOOD import (no Pando keys) keeps team link and saved build', () => {
    const { database, teamId } = setup()
    const buildId = saveBuild(database, 'HuTao')
    setLoadout(database, teamId, 'HuTao', buildId)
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
    expect(
      database.pandoTeams.get(teamId)?.memberConfigs.HuTao?.savedBuildId
    ).toBe(buildId)
    expect(database.pandoSavedBuilds.get(buildId)).toBeDefined()
  })
})
