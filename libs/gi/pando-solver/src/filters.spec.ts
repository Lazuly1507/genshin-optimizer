import { objKeyMap } from '@genshin-optimizer/common/util'
import type { SolverConfig } from '@genshin-optimizer/game-opt/solver'
import { buildCount } from '@genshin-optimizer/game-opt/solver'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  CharacterKey,
  WeaponKey,
} from '@genshin-optimizer/gi/consts'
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
import type { CreateSolverConfigArgs } from './index'
import { createOptimizeConfig, rainbowFilter } from './index'

const SET_A = 'GladiatorsFinale' as ArtifactSetKey
const SET_B = 'WanderersTroupe' as ArtifactSetKey
const SET_C = 'NoblesseOblige' as ArtifactSetKey

type Build = { ids: string[]; value: number }

function wep(id: string, key = 'FavoniusLance' as WeaponKey): ICachedWeapon {
  return {
    id,
    key,
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  } as ICachedWeapon
}

const mainStats: Record<
  ArtifactSlotKey,
  [ICachedArtifact['mainStatKey'], number]
> = {
  flower: ['hp', 4780],
  plume: ['atk', 311],
  sands: ['atk_', 46.6],
  goblet: ['atk_', 46.6],
  circlet: ['critDMG_', 62.2],
}

function art(
  id: string,
  slotKey: ArtifactSlotKey,
  setKey: ArtifactSetKey,
  substats: ICachedArtifact['substats'] = []
): ICachedArtifact {
  const [mainStatKey, mainStatVal] = mainStats[slotKey]
  return {
    id,
    slotKey,
    setKey,
    mainStatKey,
    mainStatVal,
    substats,
    unactivatedSubstats: undefined,
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  } as ICachedArtifact
}

function emptyArts() {
  return objKeyMap(allArtifactSlotKeys, () => [] as ICachedArtifact[])
}

/** `rainbowFilter` reads only these three fields. */
function filterOf(
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>,
  setFilter4: ArtifactSetKey[] = [],
  weapons: ICachedWeapon[] = [wep('w1')]
) {
  return rainbowFilter({
    setFilter4,
    weapons,
    artsBySlot,
  } as CreateSolverConfigArgs)!
}

function cartesian<T>(columns: T[][]): T[][] {
  return columns.reduce<T[][]>(
    (acc, column) => acc.flatMap((tuple) => column.map((c) => [...tuple, c])),
    [[]]
  )
}

type SlotPick = { id: string; setKey?: ArtifactSetKey }

function columnsOf(
  weapons: ICachedWeapon[],
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>
): SlotPick[][] {
  return [
    weapons.map(({ id }) => ({ id })),
    ...allArtifactSlotKeys.map((slot) =>
      artsBySlot[slot].map(({ id, setKey }) => ({ id, setKey }))
    ),
  ]
}

function groupCount(filter: Set<string>[], ids: string[]) {
  return filter.filter((group) => ids.every((id) => group.has(id))).length
}

/**
 * The filter groups must be a partition of the builds rainbow-off allows:
 * a build in two groups is computed twice, and the copies can evict real
 * builds when a worker keeps only its `topN`.
 */
function expectPartition(
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>,
  setFilter4: ArtifactSetKey[] = [],
  weapons: ICachedWeapon[] = [wep('w1')]
) {
  const filter = filterOf(artsBySlot, setFilter4, weapons)
  const columns = columnsOf(weapons, artsBySlot)
  const allowed4 = setFilter4.length ? setFilter4 : undefined
  let valid = 0
  for (const tuple of cartesian(columns)) {
    const sets = tuple.flatMap((p) => (p.setKey ? [p.setKey] : []))
    // rainbow off needs 4pc of an allowed set (the 4pc node in index.ts)
    const ok = sets.some(
      (set) =>
        (!allowed4 || allowed4.includes(set)) &&
        sets.filter((s) => s === set).length >= 4
    )
    if (ok) valid++
    expect(
      groupCount(
        filter,
        tuple.map((p) => p.id)
      ),
      tuple.map((p) => p.id).join(',')
    ).toBe(ok ? 1 : 0)
  }
  // Raw tuples over all groups == unique tuples == valid tuples
  const grouped = filter.flatMap((group) =>
    cartesian(columns.map((c) => c.filter((p) => group.has(p.id)))).map(
      (tuple) => tuple.map((p) => p.id).join(',')
    )
  )
  expect(grouped.length).toBe(new Set(grouped).size)
  expect(grouped.length).toBe(valid)
  expect(valid).toBeGreaterThan(0)
}

function inventory(spec: Record<ArtifactSlotKey, ArtifactSetKey[]>) {
  const artsBySlot = emptyArts()
  for (const slot of allArtifactSlotKeys) {
    const seen = new Map<ArtifactSetKey, number>()
    for (const set of spec[slot]) {
      const n = seen.get(set) ?? 0
      seen.set(set, n + 1)
      artsBySlot[slot].push(art(`${slot}-${set}-${n}`, slot, set))
    }
  }
  return artsBySlot
}

const everySlot = (sets: ArtifactSetKey[]) =>
  objKeyMap(allArtifactSlotKeys, () => sets)

describe('rainbowFilter partition', () => {
  test('AAAAA, every AAAAB off-piece, 2+2+1 and 3+2 are counted once or never', () => {
    const artsBySlot = inventory(everySlot([SET_A, SET_B, SET_C]))
    const filter = filterOf(artsBySlot)
    const ids = (sets: ArtifactSetKey[]) => [
      'w1',
      ...allArtifactSlotKeys.map((slot, i) => `${slot}-${sets[i]}-0`),
    ]
    expect(groupCount(filter, ids([SET_A, SET_A, SET_A, SET_A, SET_A]))).toBe(1)
    expect(groupCount(filter, ids([SET_B, SET_B, SET_B, SET_B, SET_B]))).toBe(1)
    for (let off = 0; off < allArtifactSlotKeys.length; off++) {
      const sets = allArtifactSlotKeys.map((_, i) =>
        i === off ? SET_B : SET_A
      )
      expect(groupCount(filter, ids(sets)), `off=${off}`).toBe(1)
    }
    expect(groupCount(filter, ids([SET_A, SET_A, SET_B, SET_B, SET_C]))).toBe(0)
    expect(groupCount(filter, ids([SET_A, SET_A, SET_A, SET_B, SET_B]))).toBe(0)
    expect(groupCount(filter, ids([SET_A, SET_B, SET_C, SET_A, SET_B]))).toBe(0)
  })

  test('every tuple of mixed inventories is in exactly one group or none', () => {
    const symmetric = inventory(everySlot([SET_A, SET_B, SET_C]))
    expectPartition(symmetric, [], [wep('w1'), wep('w2')])
    expectPartition(symmetric, [SET_A])
    expectPartition(symmetric, [SET_A, SET_B])
    // Several pieces of the same set in a slot
    expectPartition(inventory(everySlot([SET_A, SET_A, SET_B])))
    expectPartition(inventory(everySlot([SET_A, SET_A, SET_A])))
  })

  test('per-slot pre-filtered inventories keep every legal 4pc/5pc build', () => {
    // artsBySlot arrives already filtered per slot (main stat, level,
    // location); artSetExclusion never reaches the pando path. A 5pc build
    // exists only when its set survived in all five slots, so pinning the
    // same-set off-piece to one slot cannot lose it.
    expectPartition(
      inventory({
        // SET_A filtered out of flower, the canonical off-piece slot
        flower: [SET_B, SET_C],
        plume: [SET_A, SET_B],
        sands: [SET_A, SET_B, SET_C],
        goblet: [SET_A, SET_C],
        circlet: [SET_A, SET_B],
      })
    )
    expectPartition(
      inventory({
        flower: [SET_A],
        plume: [SET_A, SET_B, SET_C],
        sands: [SET_B, SET_C],
        goblet: [SET_A, SET_B],
        circlet: [SET_A, SET_B, SET_C],
      })
    )
    expectPartition(
      inventory({
        flower: [SET_A, SET_B],
        plume: [SET_A],
        sands: [SET_A, SET_B],
        goblet: [SET_A, SET_B],
        circlet: [SET_B, SET_C],
      }),
      [SET_A]
    )
    // SET_A survived every slot, so its 5pc builds must still be kept once
    expectPartition(
      inventory({
        flower: [SET_A, SET_B],
        plume: [SET_A],
        sands: [SET_A, SET_B],
        goblet: [SET_A, SET_C],
        circlet: [SET_A, SET_B],
      })
    )
  })
})

/**
 * Tradeoff substats (flat ATK vs CRIT Rate vs CRIT DMG) so pruning keeps the
 * pieces and the top builds differ. `boost` makes a piece plainly stronger.
 */
function piece(
  slot: ArtifactSlotKey,
  s: number,
  j: number,
  setKey: ArtifactSetKey,
  id: string,
  boost = 0
) {
  return art(id, slot, setKey, [
    { key: 'atk', value: [5, 23, 44][j] + s * s * 2 + s + s * j * 4 + boost },
    { key: 'def', value: [31, 9, 19][j] + s * 7 + s * j * 3 },
    {
      key: 'critRate_',
      value: (2 - j) * 3.7 + s * 1.3 + j * 0.4 + s * j * 0.35 + boost / 10,
    },
    { key: 'critDMG_', value: (j === 1 ? 15.5 : 5.2) + s * 0.9 + j },
  ] as ICachedArtifact['substats'])
}

function sameSetArts() {
  const artsBySlot = emptyArts()
  allArtifactSlotKeys.forEach((slot, s) => {
    for (let j = 0; j < 3; j++)
      artsBySlot[slot].push(piece(slot, s, j, SET_A, `${slot}${j}`))
  })
  return artsBySlot
}

function mixedArts() {
  const artsBySlot = emptyArts()
  allArtifactSlotKeys.forEach((slot, s) => {
    for (let j = 0; j < 2; j++)
      artsBySlot[slot].push(piece(slot, s, j, SET_A, `${slot}A${j}`))
    // A strong off-piece / 5pc alternative, and a third set
    artsBySlot[slot].push(piece(slot, s, 2, SET_B, `${slot}B`, 30))
    artsBySlot[slot].push(piece(slot, s, 1, SET_C, `${slot}C`))
  })
  return artsBySlot
}

const calcs = new Map<string, CreateSolverConfigArgs['calc']>()

function calcOf(key: CharacterKey, weaponKey: WeaponKey, beta: boolean) {
  const cacheKey = `${key}-${beta}`
  if (!calcs.has(cacheKey))
    calcs.set(
      cacheKey,
      genshinCalculatorWithEntries([
        ...teamData(['0']),
        ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
        ...withMember(
          '0',
          ...charData({
            key,
            level: 90,
            talent: { auto: 10, skill: 10, burst: 10 },
            ascension: 6,
            constellation: 0,
          }),
          ...weaponData({
            key: weaponKey,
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
        ...(beta ? [beta7350Entry()] : []),
      ]).withTag({ src: '0' })
    )
  return calcs.get(cacheKey)!
}

function optimizeCfg(
  partial: Partial<CreateSolverConfigArgs> & {
    char?: CharacterKey
    weaponKey?: WeaponKey
    beta?: boolean
  } = {}
) {
  const {
    char = 'Xiao' as CharacterKey,
    weaponKey = 'FavoniusLance' as WeaponKey,
    beta = false,
    ...rest
  } = partial
  const cfg = createOptimizeConfig({
    calc: calcOf(char, weaponKey, beta),
    frames: [
      { tag: formulaCatalog[char]!['skill']!.dims['dmg']!, multiplier: 1 },
    ],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: false,
    weapons: [wep('w1', weaponKey)],
    artsBySlot: sameSetArts(),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
    ...rest,
  })
  expect(cfg).not.toBeNull()
  return cfg!
}

function evaluateAll(
  nodes: SolverConfig<string>['nodes'],
  minimum: number[],
  columns: SolverConfig<string>['candidates']
): Build[] {
  const evaluate = compile(nodes, 'q', columns.length)
  return cartesian(columns).flatMap((pick) => {
    const values = evaluate(pick)
    // minimum[0] is the objective threshold, the rest are constraints
    return minimum.every((m, i) => !i || values[i] >= m)
      ? [{ ids: pick.map((c) => c.id), value: values[0] }]
      : []
  })
}

/** Independent oracle: every unpruned tuple passing the constraint nodes. */
function bruteForce(cfg: SolverConfig<string>): Build[] {
  return evaluateAll(cfg.nodes, cfg.minimum, cfg.candidates).sort(
    (a, b) => b.value - a.value
  )
}

/**
 * The Solver/Worker pipeline without web workers (the `Worker` class is not
 * exported and `Solver` spawns real workers): default filter, prune, one Work
 * per filter group (solver.ts), each worker keeps only its own `topN` on
 * `resetProgress` (worker.ts), then builds are gathered, sorted and sliced
 * (solver.ts onWorkerMsg). Works are dealt round-robin; the real quota-based
 * split only changes which worker gets which work. The workers' running
 * objective threshold is omitted: it drops only builds already below a
 * worker's `topN`-th value.
 */
function runSolver(cfg: SolverConfig<string>, numWorkers = 1): Build[] {
  const filter = cfg.filter ?? [
    new Set(cfg.candidates.flatMap((c) => c.map((c) => c.id))),
  ]
  const { nodes, minimum, candidates } = prune(
    cfg.nodes,
    cfg.candidates,
    'q',
    cfg.minimum,
    cfg.topN
  )
  const works = filter.map((allowed) =>
    candidates.map((cnds) => cnds.filter((c) => allowed.has(c.id)))
  )
  const perWorker: Build[][] = Array.from({ length: numWorkers }, () => [])
  works.forEach((work, i) => {
    if (buildCount(work))
      perWorker[i % numWorkers].push(...evaluateAll(nodes, minimum, work))
  })
  const best = perWorker.flatMap((builds) => {
    builds.sort((a, b) => b.value - a.value).splice(cfg.topN)
    return builds
  })
  best.sort((a, b) => b.value - a.value)
  return best.slice(0, cfg.topN)
}

function expectTopN(builds: Build[], brute: Build[], topN: number) {
  const expected = brute.slice(0, topN)
  expect(builds).toHaveLength(expected.length)
  // Distinct tuples, in descending order, with the brute-force values
  expect(new Set(builds.map((b) => b.ids.join(','))).size).toBe(builds.length)
  builds.forEach((build, i) => {
    expect(build.value).toBeCloseTo(expected[i].value, 6)
    if (i) expect(build.value).toBeLessThanOrEqual(builds[i - 1].value)
    const oracle = brute.find((b) => b.ids.join(',') === build.ids.join(','))
    expect(oracle, build.ids.join(',')).toBeDefined()
    expect(build.value).toBeCloseTo(oracle!.value, 6)
  })
  // Without a tie at the cut, the very same builds must be returned
  if (!brute[topN] || brute[topN].value < expected[topN - 1].value - 1e-9)
    expect(builds.map((b) => b.ids.join(','))).toEqual(
      expected.map((b) => b.ids.join(','))
    )
}

describe('rainbow off optimizer results', () => {
  test.each([
    ['Xiao beta 7.3.50', { beta: true }],
    ['Xiao official', {}],
    [
      'Noelle official',
      {
        char: 'Noelle' as CharacterKey,
        weaponKey: 'FavoniusGreatsword' as WeaponKey,
      },
    ],
  ])('%s: 243 same-set builds give 5 distinct top builds', (_label, partial) => {
    const cfg = optimizeCfg(partial)
    const brute = bruteForce(cfg)
    expect(brute).toHaveLength(243)
    expectTopN(runSolver(cfg), brute, 5)
    expectTopN(runSolver(cfg, 4), brute, 5)
  })

  test('mixed sets, setFilter4 and several workers match brute force', () => {
    for (const partial of [
      {},
      { setFilter4: [SET_A] },
      { setFilter4: [SET_A, SET_B] },
      // 2pc is a constraint node, not a filter group
      { setFilter2: [SET_A] },
      { setFilter2: [SET_B], setFilter4: [SET_B] },
    ]) {
      const cfg = optimizeCfg({ artsBySlot: mixedArts(), ...partial })
      const brute = bruteForce(cfg)
      expect(brute.length).toBeGreaterThan(5)
      expectTopN(runSolver(cfg), brute, 5)
      expectTopN(runSolver(cfg, 4), brute, 5)
    }
  })

  test('stat filter is a constraint node and still matches brute force', () => {
    const statFilters = (value: number) => [
      {
        tag: { q: 'critRate_' as const, qt: 'final' as const },
        value,
        isMax: false,
      },
    ]
    // Pick a threshold from the builds themselves, so it really cuts some
    const probe = optimizeCfg({
      artsBySlot: mixedArts(),
      statFilters: statFilters(0),
    })
    const evaluate = compile(probe.nodes, 'q', probe.candidates.length)
    const rates = cartesian(probe.candidates)
      .map((pick) => evaluate(pick)[1])
      .sort((a, b) => a - b)
    const median = rates[Math.floor(rates.length / 2)]
    const cfg = optimizeCfg({
      artsBySlot: mixedArts(),
      statFilters: statFilters(median * 100),
    })
    const brute = bruteForce(cfg)
    expect(brute.length).toBeGreaterThan(5)
    expect(brute.length).toBeLessThan(bruteForce(probe).length)
    expectTopN(runSolver(cfg, 3), brute, 5)
  })

  test('rainbow on keeps 2+2+1 in the single default group', () => {
    const cfg = optimizeCfg({ artsBySlot: mixedArts(), allowRainbow: true })
    expect(cfg.filter).toBeUndefined()
    const brute = bruteForce(cfg)
    expect(brute).toHaveLength(4 ** 5)
    expectTopN(runSolver(cfg, 4), brute, 5)
  })

  test('fewer builds than topN returns them all', () => {
    const artsBySlot = emptyArts()
    allArtifactSlotKeys.forEach((slot, s) =>
      artsBySlot[slot].push(piece(slot, s, 1, SET_A, `${slot}0`))
    )
    artsBySlot.flower = [0, 1, 2].map((j) =>
      piece('flower', 0, j, SET_A, `flower${j}`)
    )
    const cfg = optimizeCfg({ artsBySlot })
    const brute = bruteForce(cfg)
    expect(brute).toHaveLength(3)
    expect(runSolver(cfg, 3)).toHaveLength(3)
    expectTopN(runSolver(cfg, 3), brute, 5)
  })

  test('tied builds with different ids are all kept', () => {
    const artsBySlot = emptyArts()
    allArtifactSlotKeys.forEach((slot, s) =>
      artsBySlot[slot].push(piece(slot, s, 1, SET_A, `${slot}0`, 40))
    )
    // Three identical flowers tie for first; a weaker circlet ties below
    artsBySlot.flower = [0, 1, 2].map((j) =>
      piece('flower', 0, 1, SET_A, `flowerTie${j}`, 40)
    )
    artsBySlot.circlet.push(piece('circlet', 4, 0, SET_A, 'circletWeak'))
    const cfg = optimizeCfg({ artsBySlot })
    const brute = bruteForce(cfg)
    expect(brute).toHaveLength(6)
    expect(brute[0].value).toBeCloseTo(brute[2].value, 9)
    expect(brute[2].value).toBeGreaterThan(brute[3].value)
    const builds = runSolver(cfg, 2)
    expectTopN(builds, brute, 5)
    expect(
      builds
        .slice(0, 3)
        .map((b) => b.ids[1])
        .sort()
    ).toEqual(['flowerTie0', 'flowerTie1', 'flowerTie2'])
  })
})

describe('M4b set filter in the optimizer', () => {
  test('2+2+1 wins, 3+2 second, both above every 4+1, top 5 exact', () => {
    const artsBySlot = emptyArts()
    const add = (
      slot: ArtifactSlotKey,
      set: ArtifactSetKey,
      id: string,
      boost = 0
    ) =>
      artsBySlot[slot].push(
        piece(slot, allArtifactSlotKeys.indexOf(slot), 1, set, id, boost)
      )
    // Strong A pair, strong B pair, strongest C circlet, slightly
    // weaker A circlet; every 4pc needs at least two weak pieces.
    add('flower', SET_A, 'flowerA', 60)
    add('flower', SET_B, 'flowerB')
    add('flower', SET_C, 'flowerC')
    add('plume', SET_A, 'plumeA', 60)
    add('plume', SET_B, 'plumeB')
    add('plume', SET_C, 'plumeC')
    add('sands', SET_B, 'sandsB', 60)
    add('sands', SET_A, 'sandsA')
    add('sands', SET_C, 'sandsC')
    add('goblet', SET_B, 'gobletB', 60)
    add('goblet', SET_A, 'gobletA')
    add('goblet', SET_C, 'gobletC')
    add('circlet', SET_C, 'circletC', 80)
    add('circlet', SET_A, 'circletA', 55)
    add('circlet', SET_B, 'circletB')

    const setOf = new Map(
      Object.values(artsBySlot).flatMap((arts) =>
        arts.map((a) => [a.id, a.setKey] as const)
      )
    )
    const shapeOf = (ids: string[]) => {
      const counts = new Map<string, number>()
      for (const id of ids.slice(1))
        counts.set(setOf.get(id)!, (counts.get(setOf.get(id)!) ?? 0) + 1)
      return [...counts.values()].sort((a, b) => b - a).join('+')
    }
    // The nodes are deliberately weak (the groups are exact), so the
    // brute-force oracle applies the standard shapes itself.
    const cfg = optimizeCfg({ artsBySlot, setFilter: {} })
    const brute = bruteForce(cfg).filter((b) =>
      ['5', '4+1', '3+2', '2+2+1'].includes(shapeOf(b.ids))
    )
    expect(shapeOf(brute[0]!.ids)).toBe('2+2+1')
    expect(shapeOf(brute[1]!.ids)).toBe('3+2')
    const best4 = brute.find((b) => ['5', '4+1'].includes(shapeOf(b.ids)))!
    expect(brute[1]!.value).toBeGreaterThan(best4.value)

    const builds = runSolver(cfg, 3)
    expectTopN(builds, brute, 5)
    expect(builds).toHaveLength(5)
    expect(shapeOf(builds[0]!.ids)).toBe('2+2+1')
    expect(shapeOf(builds[1]!.ids)).toBe('3+2')

    // Only 2+2+1 and a required set go through the same pipeline
    for (const [setFilter, shapes] of [
      [{ allow4pc: false }, ['3+2', '2+2+1']],
      [{ requiredSet: SET_A }, ['5', '4+1']],
      [
        { exclusion: { [SET_A]: [2] as (2 | 4)[] } },
        ['5', '4+1', '3+2', '2+2+1'],
      ],
    ] as const) {
      const c = optimizeCfg({ artsBySlot, setFilter })
      const expected = bruteForce(c).filter((b) => {
        if (!shapes.includes(shapeOf(b.ids) as never)) return false
        const a = b.ids.slice(1).filter((id) => setOf.get(id) === SET_A).length
        return 'requiredSet' in setFilter
          ? a >= 4
          : 'exclusion' in setFilter
            ? [0, 1, 4, 5].includes(a)
            : true
      })
      expect(expected.length).toBeGreaterThan(5)
      expectTopN(runSolver(c, 3), expected, 5)
    }
  })
})

describe('M4b set identity node', () => {
  test('global prune cannot drop an objective-irrelevant 4pc set', () => {
    // Maiden Beloved does nothing for Xiao's skill, and five stronger
    // pieces in every slot dominate its pieces stat for stat -- but
    // those sets never repeat across slots, so Maiden 4+1 builds are
    // the only 4pc builds there are.
    const maiden = 'MaidenBeloved' as ArtifactSetKey
    const others = [
      'GladiatorsFinale',
      'WanderersTroupe',
      'NoblesseOblige',
      'CrimsonWitchOfFlames',
      'ViridescentVenerer',
      'ThunderingFury',
      'ArchaicPetra',
      'RetracingBolide',
      'BloodstainedChivalry',
      'HeartOfDepth',
      'TenacityOfTheMillelith',
      'PaleFlame',
      'ShimenawasReminiscence',
      'EmblemOfSeveredFate',
      'HuskOfOpulentDreams',
      'OceanHuedClam',
      'VermillionHereafter',
      'EchoesOfAnOffering',
      'DeepwoodMemories',
      'GildedDreams',
      'DesertPavilionChronicle',
      'FlowerOfParadiseLost',
      'NymphsDream',
      'VourukashasGlow',
      'MarechausseeHunter',
    ] as ArtifactSetKey[]
    const artsBySlot = emptyArts()
    allArtifactSlotKeys.forEach((slot, s) => {
      artsBySlot[slot].push(piece(slot, s, 1, maiden, `${slot}Maiden`))
      for (let j = 0; j < 5; j++)
        artsBySlot[slot].push(
          piece(slot, s, 1, others[s * 5 + j]!, `${slot}Strong${j}`, 60 + j)
        )
    })
    const cfg = optimizeCfg({ artsBySlot, setFilter: { allow2pc2pc: false } })
    const builds = runSolver(cfg, 2)
    expect(builds).toHaveLength(5)
    for (const build of builds)
      expect(
        build.ids.filter((id) => id.endsWith('Maiden')).length
      ).toBeGreaterThanOrEqual(4)
  })
})
