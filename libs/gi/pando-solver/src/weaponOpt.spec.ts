import { objKeyMap } from '@genshin-optimizer/common/util'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import {
  artifactsData,
  beta7350Entry,
  charData,
  enemyDebuff,
  formulaCatalog,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile, prune } from '@genshin-optimizer/pando/engine'
import { createOptimizeConfig } from './index'

const wep = (id: string, key: string, refinement = 1): ICachedWeapon =>
  ({
    id,
    key,
    level: 90,
    ascension: 6,
    refinement,
    location: '',
    lock: false,
  }) as ICachedWeapon

const art = (id: string, slotKey: string): ICachedArtifact =>
  ({
    id,
    slotKey,
    setKey: 'GladiatorsFinale',
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
    mainStatVal: slotKey === 'flower' ? 4780 : slotKey === 'plume' ? 311 : 46.6,
    substats: [],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as unknown as ICachedArtifact

// Regression: candidate weapons were invisible to the solver (calc only
// reread the equipped weapon sheet into agg), so every weapon scored
// identically and the strongest was never chosen. Pingmo beta included:
// with optWeapon on, values must be finite and distinct per weapon.
test('weapon candidates score by their own stats/passive', () => {
  const calc = genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
    ...withMember(
      '0',
      ...charData({
        key: 'Pingmo',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...weaponData({
        key: 'FavoniusLance',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      }),
      ...artifactsData([])
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(true),
  ]).withTag({ src: '0' })
  const weapons = [
    wep('w-fav', 'FavoniusLance'),
    wep('w-homa', 'StaffOfHoma'),
    wep('w-pjws', 'PrimordialJadeWingedSpear'),
    wep('w-catch', 'TheCatch', 5),
    wep('w-sky', 'SkywardSpine'),
  ]
  const artsBySlot = objKeyMap(allArtifactSlotKeys, (slot) => [
    art(`a-${slot}`, slot),
  ])
  const cfg = createOptimizeConfig({
    calc,
    frames: [{ tag: formulaCatalog['Pingmo']!['skill']!.dims['dmg']!, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons,
    artsBySlot,
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
  const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
  const brute = cfg.candidates[0].map((w) => {
    const pick = [w, ...cfg.candidates.slice(1).map((c) => c[0])]
    return { id: w.id, value: evaluate(pick)[0] }
  })
  const byId = Object.fromEntries(brute.map(({ id, value }) => [id, value]))
  for (const { value } of brute) expect(Number.isFinite(value)).toBe(true)
  expect(new Set(brute.map(({ value }) => value)).size).toBe(brute.length)
  expect(byId['w-pjws']).toBeGreaterThan(byId['w-fav'])
  const pruned = prune(cfg.nodes, cfg.candidates, 'q', cfg.minimum, cfg.topN)
  expect(pruned.candidates[0].map((c) => c.id)).toContain('w-pjws')
})


test('excludedWeaponIds drops candidates; excluding all yields null config', () => {
  const calc = genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
    ...withMember(
      '0',
      ...charData({
        key: 'Pingmo',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...weaponData({
        key: 'FavoniusLance',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      }),
      ...artifactsData([])
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(true),
  ]).withTag({ src: '0' })
  const weapons = [wep('w-fav', 'FavoniusLance'), wep('w-pjws', 'PrimordialJadeWingedSpear')]
  const artsBySlot = objKeyMap(allArtifactSlotKeys, (slot) => [art(`a-${slot}`, slot)])
  const base = {
    calc,
    frames: [{ tag: formulaCatalog['Pingmo']!['skill']!.dims['dmg']!, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons,
    artsBySlot,
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  }
  const cfg = createOptimizeConfig({ ...base, excludedWeaponIds: ['w-pjws'] })!
  expect(cfg.candidates[0].map((c) => c.id)).toEqual(['w-fav'])
  expect(
    createOptimizeConfig({ ...base, excludedWeaponIds: ['w-fav', 'w-pjws'] })
  ).toBeNull()
})
