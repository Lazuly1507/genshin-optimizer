import { createTestDBStorage } from '@genshin-optimizer/common/database'
import {
  allCharacterRarityKeys,
  allElementKeys,
  allWeaponTypeKeys,
} from '@genshin-optimizer/gi/consts'
import type {
  ICachedArtifact,
  ICachedCharacter,
} from '@genshin-optimizer/gi/db'
import { ArtCharDatabase } from '@genshin-optimizer/gi/db'
import { getWeaponStat } from '@genshin-optimizer/gi/stats'
import { describe, expect, it } from 'vitest'
import type { PandoCharacterFilter } from './logic'
import {
  betaDefaultOn,
  characterMatches,
  deleteCharacterSafely,
  quickCreateCandidates,
  setSummary,
  sortCharacters,
} from './logic'

const all: PandoCharacterFilter = {
  elements: [...allElementKeys],
  types: [...allWeaponTypeKeys],
  rarities: [...allCharacterRarityKeys],
  search: '',
}
const fields = (key: string) =>
  key === 'HuTao' ? [key, 'Hu Tao', '胡桃'] : [key]
const char = (p: Partial<ICachedCharacter>) =>
  ({
    key: 'HuTao',
    level: 90,
    ascension: 6,
    constellation: 0,
    talent: { auto: 9, skill: 9, burst: 9 },
    equippedArtifacts: {},
    equippedWeapon: '',
    ...p,
  }) as ICachedCharacter

describe('character filter/sort/summary', () => {
  it('filters element/type/rarity and searches vi/en/chs names', () => {
    expect(
      characterMatches('Pingmo', { ...all, elements: ['hydro'] }, fields)
    ).toBe(true)
    expect(
      characterMatches('Pingmo', { ...all, elements: ['cryo'] }, fields)
    ).toBe(false)
    expect(
      characterMatches(
        'Qingping',
        { ...all, types: ['catalyst'], rarities: [4] },
        fields
      )
    ).toBe(true)
    expect(characterMatches('HuTao', { ...all, search: '胡桃' }, fields)).toBe(
      true
    )
    expect(
      characterMatches('HuTao', { ...all, search: 'hu tao' }, fields)
    ).toBe(true)
  })
  it('sorts level/rarity/constellation/name', () => {
    const chars = [
      char({ key: 'Qingping', level: 80, constellation: 6 }),
      char({ key: 'HuTao', constellation: 1 }),
    ]
    const name = (k: string) => k
    expect(sortCharacters(chars, 'level', false, name)[0]!.key).toBe('HuTao')
    expect(sortCharacters(chars, 'rarity', true, name)[0]!.key).toBe('Qingping')
    expect(sortCharacters(chars, 'constellation', false, name)[0]!.key).toBe(
      'Qingping'
    )
    expect(sortCharacters(chars, 'name', true, name)[0]!.key).toBe('HuTao')
  })
  it('summarizes equipped sets largest first', () => {
    const art = (setKey: string) => ({ setKey }) as ICachedArtifact
    expect(
      setSummary([
        art('EmblemOfSeveredFate'),
        undefined,
        art('EmblemOfSeveredFate'),
        art('GladiatorsFinale'),
      ])
    ).toEqual([
      { setKey: 'EmblemOfSeveredFate', count: 2 },
      { setKey: 'GladiatorsFinale', count: 1 },
    ])
  })
})

describe('beta Quick Create (beta7350 is per team)', () => {
  it('defaults on unless every team turned beta off', () => {
    expect(betaDefaultOn([])).toBe(true)
    expect(betaDefaultOn([{ beta7350: false }, { beta7350: true }])).toBe(true)
    expect(betaDefaultOn([{ beta7350: false }])).toBe(false)
  })
  it('offers only not-yet-owned characters, beta gated', () => {
    const on = quickCreateCandidates(new Set(['HuTao']), true)
    expect(on).toContain('Pingmo')
    expect(on).toContain('Qingping')
    expect(on).not.toContain('HuTao')
    const off = quickCreateCandidates(new Set(), false)
    expect(off).not.toContain('Pingmo')
    expect(off).not.toContain('Qingping')
  })
  it('creates a valid beta record with a right-type default weapon', () => {
    const db = new ArtCharDatabase(1, createTestDBStorage('go'))
    const pingmo = db.chars.getWithInitWeapon('Pingmo')
    expect(pingmo).toMatchObject({ level: 90, ascension: 6, constellation: 0 })
    expect(
      getWeaponStat(db.weapons.get(pingmo.equippedWeapon)!.key).weaponType
    ).toBe('polearm')
    const qingping = db.chars.getWithInitWeapon('Qingping')
    expect(
      getWeaponStat(db.weapons.get(qingping.equippedWeapon)!.key).weaponType
    ).toBe('catalyst')
  })
})

describe('deleteCharacterSafely (real database)', () => {
  it('returns gear to inventory and repairs Pando teams', () => {
    const db = new ArtCharDatabase(1, createTestDBStorage('go'))
    const huTao = db.chars.getWithInitWeapon('HuTao')
    db.chars.getWithInitWeapon('Xingqiu')
    db.arts.set('artifact_flower', {
      setKey: 'CrimsonWitchOfFlames',
      rarity: 5,
      level: 20,
      slotKey: 'flower',
      mainStatKey: 'hp',
      substats: [],
      location: 'HuTao',
      lock: false,
    } as never)
    db.pandoTeams.getOrCreate('HuTao')
    const ownConfig = db.pandoTeams.get('HuTao')!.optConfigId!
    db.pandoTeams.getOrCreate('Xingqiu')
    db.pandoTeams.setTeammate('Xingqiu', 0, 'HuTao')
    db.pandoTeams.setActiveMember('Xingqiu', '1')
    const weaponId = huTao.equippedWeapon

    expect(deleteCharacterSafely(db, 'HuTao')).toBe(true)
    expect(db.chars.get('HuTao')).toBeUndefined()
    // Gear survives, unequipped.
    expect(db.weapons.get(weaponId)!.location).toBe('')
    expect(db.arts.get('artifact_flower')!.location).toBe('')
    // Own team/config gone; the other team has an empty slot and a
    // repaired active member instead of a dangling reference.
    expect(db.pandoTeams.get('HuTao')).toBeUndefined()
    expect(db.pandoOptConfigs.get(ownConfig)).toBeUndefined()
    expect(db.pandoTeams.get('Xingqiu')!.teammates[0]).toBe('')
    expect(db.pandoTeams.get('Xingqiu')!.activeMember).toBe('0')
    expect(deleteCharacterSafely(db, 'HuTao')).toBe(false)
  })
})
