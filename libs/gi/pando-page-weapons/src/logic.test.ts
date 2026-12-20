import { createTestDBStorage } from '@genshin-optimizer/common/database'
import { allRarityKeys, allWeaponTypeKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { ArtCharDatabase, initialWeapon } from '@genshin-optimizer/gi/db'
import { describe, expect, it } from 'vitest'
import type { PandoWeaponFilter } from './logic'
import { filterWeapons, matchesSearch, sortWeapons } from './logic'

const weapon = (p: Partial<ICachedWeapon>) =>
  ({
    id: 'w',
    key: 'Deathmatch',
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
    ...p,
  }) as ICachedWeapon
const all: PandoWeaponFilter = {
  types: [...allWeaponTypeKeys],
  rarities: [...allRarityKeys],
  lock: 'all',
  equipped: 'all',
  search: '',
}
const fields = (key: string) =>
  key === 'BetaPoleCarpio'
    ? [key, 'Tiên Âm (BETA)', 'Adeptal Melody (BETA)', '仙音（BETA）']
    : [key]

describe('weapon filter/sort', () => {
  const weapons = [
    weapon({ id: 'beta', key: 'BetaPoleCarpio', lock: true }),
    weapon({ id: 'pole', location: 'HuTao', refinement: 5, level: 80 }),
    weapon({ id: 'sword', key: 'DullBlade', level: 70, ascension: 4 }),
  ]
  it('filters type/rarity/lock/equipped and searches vi/en/chs', () => {
    expect(
      filterWeapons(weapons, { ...all, types: ['polearm'] }, fields).map(
        (w) => w.id
      )
    ).toEqual(['beta', 'pole'])
    expect(
      filterWeapons(weapons, { ...all, rarities: [1] }, fields).map((w) => w.id)
    ).toEqual(['sword'])
    expect(
      filterWeapons(weapons, { ...all, lock: 'locked' }, fields).map(
        (w) => w.id
      )
    ).toEqual(['beta'])
    expect(
      filterWeapons(weapons, { ...all, equipped: 'equipped' }, fields).map(
        (w) => w.id
      )
    ).toEqual(['pole'])
    for (const search of ['tien am', 'Adeptal', '仙音', 'BetaPole'])
      expect(
        filterWeapons(weapons, { ...all, search }, fields).map((w) => w.id)
      ).toEqual(['beta'])
    expect(matchesSearch(['Đoản Đao'], 'doan dao')).toBe(true)
  })
  it('sorts level/rarity/refinement/name', () => {
    const name = (k: string) => k
    expect(sortWeapons(weapons, 'level', false, name)[0]!.id).toBe('beta')
    expect(sortWeapons(weapons, 'rarity', true, name)[0]!.id).toBe('sword')
    expect(sortWeapons(weapons, 'refinement', false, name)[0]!.id).toBe('pole')
    expect(sortWeapons(weapons, 'name', true, name).map((w) => w.id)).toEqual([
      'beta',
      'pole',
      'sword',
    ])
  })
})

describe('gi/db holder swap and delete guards (real database)', () => {
  it('swaps same-type holders without losing a weapon', () => {
    const db = new ArtCharDatabase(1, createTestDBStorage('go'))
    db.chars.getWithInitWeapon('HuTao')
    db.chars.getWithInitWeapon('Xiangling')
    const xianglingDefault = db.chars.get('Xiangling')!.equippedWeapon
    const id = db.weapons.new(initialWeapon('Deathmatch'))
    db.weapons.set(id, { location: 'HuTao' })
    const count = db.weapons.values.length
    // Equipped weapon moved to another polearm character: her old
    // weapon must go back to HuTao, nothing disappears.
    db.weapons.set(id, { location: 'Xiangling' })
    expect(db.weapons.values).toHaveLength(count)
    expect(db.weapons.get(id)!.location).toBe('Xiangling')
    expect(db.weapons.get(xianglingDefault)!.location).toBe('HuTao')
    expect(db.chars.get('HuTao')!.equippedWeapon).toBe(xianglingDefault)
    // Equipped = the character's only weapon: db refuses deletion and
    // unequipping; wrong-type location is rejected by the schema.
    expect(db.weapons.remove(id)).toBeUndefined()
    db.weapons.set(id, { location: '' })
    expect(db.weapons.get(id)!.location).toBe('Xiangling')
    db.weapons.set(id, { location: 'Amber' })
    expect(db.weapons.get(id)!.location).toBe('Xiangling')
  })
  it('quick-create defaults clamp by rarity, beta polearm included', () => {
    const db = new ArtCharDatabase(1, createTestDBStorage('go'))
    const beta = db.weapons.get(
      db.weapons.new(initialWeapon('BetaPoleCarpio'))
    )!
    expect(beta).toMatchObject({
      level: 90,
      ascension: 6,
      refinement: 1,
      location: '',
    })
    const dull = db.weapons.get(db.weapons.new(initialWeapon('DullBlade')))!
    expect(dull).toMatchObject({ level: 70, ascension: 4 })
  })
})
