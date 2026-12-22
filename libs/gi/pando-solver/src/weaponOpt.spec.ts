import { objKeyMap } from '@genshin-optimizer/common/util'
import {
  allArtifactSlotKeys,
  allWeaponKeys,
} from '@genshin-optimizer/gi/consts'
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
    frames: [
      { tag: formulaCatalog['Pingmo']!['skill']!.dims['dmg']!, multiplier: 1 },
    ],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons,
    equippedWeaponKey: 'FavoniusLance',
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
  const weapons = [
    wep('w-fav', 'FavoniusLance'),
    wep('w-pjws', 'PrimordialJadeWingedSpear'),
  ]
  const artsBySlot = objKeyMap(allArtifactSlotKeys, (slot) => [
    art(`a-${slot}`, slot),
  ])
  const base = {
    calc,
    frames: [
      { tag: formulaCatalog['Pingmo']!['skill']!.dims['dmg']!, multiplier: 1 },
    ],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons,
    equippedWeaponKey: 'FavoniusLance',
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

// --- a901b652 root-cause fix: candidate entries are injected only for
// the candidate keys (gated copies minus equipped), never mirrored for
// every weapon in the global data.

import { conditionalEntries, own } from '@genshin-optimizer/gi/formula'

function memberCalc({
  charKey,
  equippedKey,
  teammateKey,
  teammateWeaponKey,
  conds = [],
  activeMember = '0',
  equippedRefinement = 1,
}: {
  charKey: string
  equippedKey: string
  teammateKey?: string
  teammateWeaponKey?: string
  conds?: Array<[string, string, string, number | string]>
  activeMember?: string
  equippedRefinement?: number
}) {
  const members = teammateKey ? (['0', '1'] as const) : (['0'] as const)
  return genshinCalculatorWithEntries([
    ...teamData([...members]),
    ...pandoContextEntries({
      memberKeys: [...members],
      activeMember: activeMember as never,
    }),
    ...withMember(
      '0',
      ...charData({
        key: charKey,
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      } as never),
      ...weaponData({
        key: equippedKey,
        level: 90,
        ascension: 6,
        refinement: equippedRefinement,
        location: '',
        lock: false,
      } as never),
      ...artifactsData([
        { set: 'GladiatorsFinale', stats: [{ key: 'hp', value: 4780 }] },
        { set: 'GladiatorsFinale', stats: [{ key: 'atk', value: 311 }] },
        { set: 'GladiatorsFinale', stats: [{ key: 'atk_', value: 0.466 }] },
        { set: 'GladiatorsFinale', stats: [{ key: 'atk_', value: 0.466 }] },
        { set: 'GladiatorsFinale', stats: [{ key: 'atk_', value: 0.466 }] },
      ] as never)
    ),
    ...(teammateKey
      ? withMember(
          '1',
          ...charData({
            key: teammateKey,
            level: 90,
            talent: { auto: 10, skill: 10, burst: 10 },
            ascension: 6,
            constellation: 0,
          } as never),
          ...weaponData({
            key: teammateWeaponKey!,
            level: 90,
            ascension: 6,
            refinement: 1,
            location: '',
            lock: false,
          } as never),
          ...artifactsData([])
        )
      : []),
    ...conds.map(([sheet, src, key, value]) =>
      conditionalEntries(sheet as never, src as never, null)(key, value)
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(true),
  ]).withTag({ src: '0' })
}

function bruteWeapons(
  calc: ReturnType<typeof memberCalc>,
  frameTag: object,
  weapons: ICachedWeapon[],
  equippedWeaponKey: string
) {
  const artsBySlot = objKeyMap(allArtifactSlotKeys, (slot) => [
    art(`a-${slot}`, slot),
  ])
  const cfg = createOptimizeConfig({
    calc,
    frames: [{ tag: frameTag as never, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons,
    equippedWeaponKey: equippedWeaponKey as never,
    artsBySlot,
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })!
  const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
  const byId = Object.fromEntries(
    cfg.candidates[0].map((w) => [
      w.id,
      evaluate([w, ...cfg.candidates.slice(1).map((c) => c[0])])[0],
    ])
  )
  return { cfg, byId }
}

test('Xiao polearm ranking Homa > PJWS > Skyward > Favonius > Catch', () => {
  const calc = memberCalc({ charKey: 'Xiao', equippedKey: 'FavoniusLance' })
  const { byId } = bruteWeapons(
    calc,
    formulaCatalog['Xiao']!['skill']!.dims['dmg']!,
    [
      wep('w-fav', 'FavoniusLance'),
      wep('w-homa', 'StaffOfHoma'),
      wep('w-pjws', 'PrimordialJadeWingedSpear'),
      wep('w-catch', 'TheCatch', 5),
      wep('w-sky', 'SkywardSpine'),
    ],
    'FavoniusLance'
  )
  expect(byId['w-homa']).toBeGreaterThan(byId['w-pjws'])
  expect(byId['w-pjws']).toBeGreaterThan(byId['w-sky'])
  expect(byId['w-sky']).toBeGreaterThan(byId['w-fav'])
  expect(byId['w-fav']).toBeGreaterThan(byId['w-catch'])
})

test('teamBuff candidate (Elegy) does not leak or double-count', () => {
  // Member 0 bow user, teammate present. Elegy conditional on: its
  // teamBuff eleMas/atk_ must apply exactly once when Elegy is the
  // selected candidate, and not at all for the other candidate, even
  // though the tick stays on in the calc.
  const conds: Array<[string, string, string, number | string]> = [
    ['ElegyForTheEnd', '0', 'ThePartingRefrain', 1],
  ]
  const calc = memberCalc({
    charKey: 'Yelan',
    equippedKey: 'FavoniusWarbow',
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
  })
  const frame = (own.final.atk as never as { tag: object }).tag
  const { byId } = bruteWeapons(
    calc,
    frame,
    [wep('w-fav', 'FavoniusWarbow'), wep('w-elegy', 'ElegyForTheEnd')],
    'FavoniusWarbow'
  )
  // Hand-built calc actually equipping Elegy must match the candidate.
  const hand = memberCalc({
    charKey: 'Yelan',
    equippedKey: 'ElegyForTheEnd',
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
  })
  const handAtk = hand.compute(own.final.atk as never).val
  // Solver objective includes artifact candidates; hand calc has none,
  // so compare the Elegy-vs-Favonius delta against a hand Favonius calc.
  const handFav = memberCalc({
    charKey: 'Yelan',
    equippedKey: 'FavoniusWarbow',
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
  })
  const handFavAtk = handFav.compute(own.final.atk as never).val
  expect(byId['w-elegy'] - byId['w-fav']).toBeCloseTo(handAtk - handFavAtk, 4)
  expect(handAtk).toBeGreaterThan(handFavAtk)
})

test('notOwnBuff/addOnce candidate (TTDS) applies once, to teammate only', () => {
  const conds: Array<[string, string, string, number | string]> = [
    ['ThrillingTalesOfDragonSlayers', '0', 'Heritage', 1],
  ]
  const calc = memberCalc({
    charKey: 'Barbara',
    equippedKey: 'FavoniusCodex',
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
    activeMember: '1',
  })
  // Objective: teammate (src 1) final ATK via target frame tag src pin.
  const { byId } = bruteWeapons(
    calc,
    { ...(own.final.atk as never as { tag: object }).tag, src: '1' },
    [
      wep('w-fav', 'FavoniusCodex'),
      wep('w-ttds', 'ThrillingTalesOfDragonSlayers', 5),
    ],
    'FavoniusCodex'
  )
  const hand = memberCalc({
    charKey: 'Barbara',
    equippedKey: 'ThrillingTalesOfDragonSlayers',
    equippedRefinement: 5,
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
    activeMember: '1',
  })
  const handFav = memberCalc({
    charKey: 'Barbara',
    equippedKey: 'FavoniusCodex',
    teammateKey: 'HuTao',
    teammateWeaponKey: 'StaffOfHoma',
    conds,
    activeMember: '1',
  })
  const atk1 = (c: ReturnType<typeof memberCalc>) =>
    c.withTag({ src: '1' }).compute(own.final.atk as never).val
  expect(byId['w-ttds'] - byId['w-fav']).toBeCloseTo(
    atk1(hand) - atk1(handFav),
    4
  )
  expect(atk1(hand)).toBeGreaterThan(atk1(handFav))
})

test('DAG size: single equipped weapon injects nothing; report 5/44', () => {
  const calc = memberCalc({ charKey: 'Xiao', equippedKey: 'FavoniusLance' })
  const frame = formulaCatalog['Xiao']!['skill']!.dims['dmg']!
  const five = [
    wep('w-fav', 'FavoniusLance'),
    wep('w-homa', 'StaffOfHoma'),
    wep('w-pjws', 'PrimordialJadeWingedSpear'),
    wep('w-catch', 'TheCatch', 5),
    wep('w-sky', 'SkywardSpine'),
  ]
  const single = bruteWeapons(calc, frame, [five[0]], 'FavoniusLance')
  const noKey = (() => {
    const artsBySlot = objKeyMap(allArtifactSlotKeys, (slot) => [
      art(`a-${slot}`, slot),
    ])
    return createOptimizeConfig({
      calc,
      frames: [{ tag: frame, multiplier: 1 }],
      statFilters: [],
      setFilter2: [],
      setFilter4: [],
      allowRainbow: true,
      weapons: [five[0]],
      artsBySlot,
      numWorkers: 1,
      numOfBuilds: 5,
      setProgress: () => {},
    })!
  })()
  expect(JSON.stringify(single.cfg.nodes)).toBe(JSON.stringify(noKey.nodes))
  const fiveCfg = bruteWeapons(calc, frame, five, 'FavoniusLance').cfg
  const first44Weapons = allWeaponKeys.slice(0, 44)
  const many = bruteWeapons(
    calc,
    frame,
    first44Weapons.map((k, i) => wep(`w-${i}`, k)),
    'FavoniusLance'
  ).cfg
  // eslint-disable-next-line no-console
  console.log(
    `DAG chars single=${JSON.stringify(single.cfg.nodes).length} five=${JSON.stringify(fiveCfg.nodes).length} many(${first44Weapons.length})=${JSON.stringify(many.nodes).length}`
  )
  expect(JSON.stringify(fiveCfg.nodes).length).toBeLessThan(200_000)
  expect(JSON.stringify(many.nodes).length).toBeLessThan(1_000_000)
})


// --- hardening: defaultTag preservation + leak/double-count blind spots
import { calculatorWithExtraEntries } from '@genshin-optimizer/gi/formula'

test('calculatorWithExtraEntries preserves default tag src 0', () => {
  const calc = memberCalc({ charKey: 'Xiao', equippedKey: 'FavoniusLance' })
  const derived = calculatorWithExtraEntries(calc, [
    ownBuff.common.critMode.add('avg'),
  ] as never)
  expect((derived as never as { cache: { tag: object } }).cache.tag).toEqual({
    src: '0',
  })
  expect(derived.compute(own.final.atk as never).val).toBeCloseTo(
    calc.compute(own.final.atk as never).val,
    6
  )
})

const elegyConds: Array<[string, string, string, number | string]> = [
  ['ElegyForTheEnd', '0', 'ThePartingRefrain', 1],
]
const ttdsConds: Array<[string, string, string, number | string]> = [
  ['ThrillingTalesOfDragonSlayers', '0', 'Heritage', 1],
]
const atkTag = () => (own.final.atk as never as { tag: object }).tag

test('Elegy: no constant leak, reverse direction, src0+src1', () => {
  const weapons = [wep('w-fav', 'FavoniusWarbow'), wep('w-elegy', 'ElegyForTheEnd')]
  const mk = (conds: typeof elegyConds, equippedKey = 'FavoniusWarbow', teammateWeaponKey = 'StaffOfHoma') =>
    memberCalc({ charKey: 'Yelan', equippedKey, teammateKey: 'HuTao', teammateWeaponKey, conds })
  // Leak: Favonius value identical with Elegy conditional on vs off.
  const on = bruteWeapons(mk(elegyConds), atkTag(), weapons, 'FavoniusWarbow').byId
  const off = bruteWeapons(mk([]), atkTag(), weapons, 'FavoniusWarbow').byId
  expect(Math.abs(on['w-fav'] - off['w-fav'])).toBeLessThan(1e-6)
  expect(on['w-elegy']).toBeGreaterThan(on['w-fav'])
  // Reverse: equipped Elegy, scoring Favonius must cancel Elegy buff.
  const rev = bruteWeapons(mk(elegyConds, 'ElegyForTheEnd'), atkTag(), weapons, 'ElegyForTheEnd').byId
  expect(rev['w-fav']).toBeCloseTo(on['w-fav'], 4)
  expect(rev['w-elegy']).toBeCloseTo(on['w-elegy'], 4)
  // Teammate src1 receives teamBuff exactly as hand-built.
  const eleMasTag = (own.final.eleMas as never as { tag: object }).tag
  const frame1 = { ...eleMasTag, src: '1' }
  const team = bruteWeapons(mk(elegyConds), frame1, weapons, 'FavoniusWarbow').byId
  const handE = mk(elegyConds, 'ElegyForTheEnd').withTag({ src: '1' }).compute(own.final.eleMas as never).val
  const handF = mk(elegyConds).withTag({ src: '1' }).compute(own.final.eleMas as never).val
  expect(team['w-elegy'] - team['w-fav']).toBeCloseTo(handE - handF, 4)
  expect(handE).toBeGreaterThan(handF)
})

test('TTDS: no leak, reverse, src1 receives src0 does not self-buff', () => {
  const weapons = [wep('w-fav', 'FavoniusCodex'), wep('w-ttds', 'ThrillingTalesOfDragonSlayers', 5)]
  const mk = (conds: typeof ttdsConds, equippedKey = 'FavoniusCodex', equippedRefinement = 1) =>
    memberCalc({ charKey: 'Barbara', equippedKey, equippedRefinement, teammateKey: 'HuTao', teammateWeaponKey: 'StaffOfHoma', conds, activeMember: '1' })
  const frame1 = { ...atkTag(), src: '1' }
  const on = bruteWeapons(mk(ttdsConds), frame1, weapons, 'FavoniusCodex').byId
  const off = bruteWeapons(mk([]), frame1, weapons, 'FavoniusCodex').byId
  expect(Math.abs(on['w-fav'] - off['w-fav'])).toBeLessThan(1e-6)
  expect(on['w-ttds']).toBeGreaterThan(on['w-fav'])
  const rev = bruteWeapons(mk(ttdsConds, 'ThrillingTalesOfDragonSlayers', 5), frame1, weapons, 'ThrillingTalesOfDragonSlayers').byId
  expect(rev['w-fav']).toBeCloseTo(on['w-fav'], 4)
  // src0 must not receive notOwnBuff: Barbara ATK delta only from weapon stats,
  // matching hand-built delta (which excludes self buff by construction).
  const self = bruteWeapons(mk(ttdsConds), atkTag(), weapons, 'FavoniusCodex').byId
  const handT = mk(ttdsConds, 'ThrillingTalesOfDragonSlayers', 5).compute(own.final.atk as never).val
  const handF = mk(ttdsConds).compute(own.final.atk as never).val
  expect(self['w-ttds'] - self['w-fav']).toBeCloseTo(handT - handF, 4)
})

test('addOnce duplicate: teammate Elegy real buff kept, no double', () => {
  const weapons = [wep('w-fav', 'FavoniusWarbow'), wep('w-elegy', 'ElegyForTheEnd')]
  const conds: Array<[string, string, string, number | string]> = [
    ['ElegyForTheEnd', '0', 'ThePartingRefrain', 1],
    ['ElegyForTheEnd', '1', 'ThePartingRefrain', 1],
  ]
  const calc = memberCalc({ charKey: 'Yelan', equippedKey: 'FavoniusWarbow', teammateKey: 'HuTao', teammateWeaponKey: 'ElegyForTheEnd', conds })
  const { byId } = bruteWeapons(calc, atkTag(), weapons, 'FavoniusWarbow')
  const handFav = memberCalc({ charKey: 'Yelan', equippedKey: 'FavoniusWarbow', teammateKey: 'HuTao', teammateWeaponKey: 'ElegyForTheEnd', conds })
  const handElegy = memberCalc({ charKey: 'Yelan', equippedKey: 'ElegyForTheEnd', teammateKey: 'HuTao', teammateWeaponKey: 'ElegyForTheEnd', conds })
  expect(byId['w-elegy'] - byId['w-fav']).toBeCloseTo(
    handElegy.compute(own.final.atk as never).val -
      handFav.compute(own.final.atk as never).val,
    4
  )
})
