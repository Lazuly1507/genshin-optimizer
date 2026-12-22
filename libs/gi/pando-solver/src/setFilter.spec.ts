import { objKeyMap } from '@genshin-optimizer/common/util'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type { SetFilterConfig } from './index'
import {
  countSetFilterBuilds,
  isSetFilterEmpty,
  matchesSetFilter,
  setFilterFromExclusion,
  setFilterGroups,
  setFilterSummary,
} from './index'

const A = 'GladiatorsFinale' as ArtifactSetKey
const B = 'WanderersTroupe' as ArtifactSetKey
const C = 'NoblesseOblige' as ArtifactSetKey
const D = 'CrimsonWitchOfFlames' as ArtifactSetKey
const E = 'ViridescentVenerer' as ArtifactSetKey
const P = 'PrayersForDestiny' as ArtifactSetKey

/**
 * Independent oracle, written straight from the legacy rules in
 * `libs/gi/solver/src/common.ts` (`exclusionToAllowed` + the rainbow
 * singleton count in its test) and the mode definitions. It counts
 * pieces per set and shares no code with the partition: no shapes
 * table, no normalization, no boxes.
 */
function oracleMatchesSetFilter(
  tuple: ArtifactSetKey[],
  config: SetFilterConfig
): boolean {
  const counts = new Map<ArtifactSetKey, number>()
  for (const key of tuple) counts.set(key, (counts.get(key) ?? 0) + 1)
  // A required 4pc set overrides modes and exclusions (GOSolver strips
  // its 4pc exclusion; the single off piece can violate nothing).
  if (config.requiredSet) return (counts.get(config.requiredSet) ?? 0) >= 4

  const sorted = [...counts.values()].sort((a, b) => b - a).join('+')
  const mode =
    sorted === '5' || sorted === '4+1'
      ? (config.allow4pc ?? true)
      : sorted === '3+2' || sorted === '2+2+1'
        ? (config.allow2pc2pc ?? true)
        : (config.allowRainbow ?? false) // 3+1+1, 2+1+1+1, 1+1+1+1+1
  if (!mode) return false

  // exclusionToAllowed, verbatim table
  const allowed = (entry: (2 | 4)[] | undefined) =>
    entry?.includes(2)
      ? entry.includes(4)
        ? [0, 1]
        : [0, 1, 4, 5]
      : entry?.includes(4)
        ? [0, 1, 2, 3]
        : [0, 1, 2, 3, 4, 5]
  const exclusion = { ...config.exclusion } as Record<
    string,
    (2 | 4)[] | undefined
  >
  // fourPcSets/twoPcSets pin by excluding every other set at 4/2
  for (const key of counts.keys()) {
    if (config.fourPcSets?.length && !config.fourPcSets.includes(key))
      exclusion[key] = [...(exclusion[key] ?? []), 4]
    if (config.twoPcSets?.length && !config.twoPcSets.includes(key))
      exclusion[key] = [...(exclusion[key] ?? []), 2]
  }
  const singletons = [...counts.values()].filter((c) => c === 1).length
  if (!allowed(exclusion.rainbow).includes(singletons)) return false
  return [...counts].every(([key, count]) =>
    allowed(exclusion[key]).includes(count)
  )
}

function art(
  id: string,
  slotKey: ArtifactSlotKey,
  setKey: ArtifactSetKey
): ICachedArtifact {
  return {
    id,
    slotKey,
    setKey,
    mainStatKey: slotKey === 'flower' ? 'hp' : 'atk',
    mainStatVal: 100,
    substats: [],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  } as ICachedArtifact
}

function inventory(spec: Record<ArtifactSlotKey, ArtifactSetKey[]>) {
  const artsBySlot = objKeyMap(
    allArtifactSlotKeys,
    () => [] as ICachedArtifact[]
  )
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

/** All 7 shapes, several pieces per set and slot, a Prayers circlet. */
const rich = () =>
  inventory({
    flower: [A, A, B, C, D],
    plume: [A, B, B, C, E],
    sands: [A, B, C, C, D],
    goblet: [A, B, C, D, E],
    circlet: [A, B, C, E, P],
  })

const weapon = { id: 'w1' } as ICachedWeapon

/**
 * Brute force: every tuple of the inventory, the oracle's set, and the
 * groups' tuples with multiplicity. The two invariants are the whole
 * contract -- raw === unique (disjoint) and groups === oracle (exact).
 */
function expectExactPartition(
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>,
  config: SetFilterConfig,
  weapons: ICachedWeapon[] = [weapon]
) {
  const groups = setFilterGroups({ artsBySlot, weapons, config })
  const columns = [
    weapons.map((w) => ({
      id: w.id,
      setKey: undefined as ArtifactSetKey | undefined,
    })),
    ...allArtifactSlotKeys.map((slot) =>
      artsBySlot[slot].map(({ id, setKey }) => ({ id, setKey }))
    ),
  ]
  const cartesian = <T>(cols: T[][]): T[][] =>
    cols.reduce<T[][]>(
      (acc, col) => acc.flatMap((t) => col.map((c) => [...t, c])),
      [[]]
    )
  const oracle = new Set(
    cartesian(columns)
      .filter((tuple) =>
        oracleMatchesSetFilter(
          tuple.flatMap((p) => (p.setKey ? [p.setKey] : [])),
          config
        )
      )
      .map((tuple) => tuple.map((p) => p.id).join(','))
  )
  const grouped = groups.flatMap((group) =>
    cartesian(columns.map((c) => c.filter((p) => group.has(p.id)))).map(
      (tuple) => tuple.map((p) => p.id).join(',')
    )
  )
  expect(grouped.length, 'rawCount === uniqueCount').toBe(new Set(grouped).size)
  expect(new Set(grouped), 'Set(groups) === Set(oracle)').toEqual(oracle)
  expect(countSetFilterBuilds(artsBySlot, config, weapons)).toBe(oracle.size)
  return { groups, oracle }
}

describe('set filter partition vs brute-force oracle', () => {
  test.each([
    ['only 4+1', { allow2pc2pc: false }],
    ['4+1 + 2+2+1', {}],
    ['only 2+2+1', { allow4pc: false }],
    [
      'rainbow only',
      { allow4pc: false, allow2pc2pc: false, allowRainbow: true },
    ],
    ['everything (unrestricted)', { allowRainbow: true }],
    [
      'rainbow with exclusions',
      { allowRainbow: true, exclusion: { [A]: [2], [B]: [4] } },
    ],
    [
      'rainbow mode, rainbow [2] (five singletons only)',
      { allowRainbow: true, exclusion: { rainbow: [2] } },
    ],
    [
      'rainbow mode, rainbow [4] (no five singletons)',
      { allowRainbow: true, exclusion: { rainbow: [4] } },
    ],
    [
      'legacy standard rainbow [2,4]',
      setFilterFromExclusion({ rainbow: [2, 4] }),
    ],
    [
      'legacy exclusion mix',
      setFilterFromExclusion({ [A]: [2, 4], [B]: [4], rainbow: [2, 4] }),
    ],
    ['pinned 2pc group', { twoPcSets: [A, B] }],
    ['pinned 4pc list', { fourPcSets: [A], allow2pc2pc: false }],
    ['4+1 + rainbow, no 2+2', { allow2pc2pc: false, allowRainbow: true }],
  ] as [string, SetFilterConfig][])('%s', (_label, config) => {
    const { oracle } = expectExactPartition(rich(), config)
    expect(oracle.size).toBeGreaterThan(0)
  })

  test('exclusion edges follow the legacy count table', () => {
    const cases: [string, SetFilterConfig, ArtifactSetKey[][], boolean[]][] = [
      // (i) 2pc A banned, 4pc A allowed: 3A+2B out, 4A+1 and 5A in
      [
        'ban 2pc A',
        { exclusion: { [A]: [2] } },
        [
          [A, A, A, B, B],
          [A, A, A, A, B],
          [A, A, A, A, A],
          [A, A, B, B, C],
        ],
        [false, true, true, false],
      ],
      // (ii) 4pc A banned, 2pc A allowed: 3A+2B in, 4A+1 and 5A out
      [
        'ban 4pc A',
        { exclusion: { [A]: [4] } },
        [
          [A, A, A, B, B],
          [A, A, A, A, B],
          [A, A, A, A, A],
          [A, A, B, B, C],
        ],
        [true, false, false, true],
      ],
      // (iii) both banned: A only as a singleton
      [
        'ban both A',
        { exclusion: { [A]: [2, 4] } },
        [
          [A, B, B, C, C],
          [A, A, B, B, C],
          [A, A, A, A, B],
        ],
        [true, false, false],
      ],
      // (iv) required 4pc overrides its own exclusion and the modes
      [
        'required A',
        {
          requiredSet: A,
          allow4pc: false,
          exclusion: { [A]: [2, 4], [B]: [2, 4], rainbow: [2, 4] },
        },
        [
          [A, A, A, A, B],
          [A, A, A, A, A],
          [A, A, A, B, B],
          [B, B, B, B, A],
        ],
        [true, true, false, false],
      ],
    ]
    for (const [label, config, tuples, expected] of cases) {
      tuples.forEach((tuple, i) => {
        expect(oracleMatchesSetFilter(tuple, config), `${label} ${i}`).toBe(
          expected[i]
        )
        expect(matchesSetFilter(tuple, config), `${label} ui ${i}`).toBe(
          expected[i]
        )
      })
      expectExactPartition(rich(), config)
    }
  })

  test('a slot pinned to one piece loses neither 5pc nor 3+2', () => {
    // (v) flower holds a single A: the 5pc anchor and the 3+2
    // representative (smallest triple slot) both go through it
    const pinned = inventory({
      flower: [A],
      plume: [A, B, C],
      sands: [A, B, C],
      goblet: [A, B, C],
      circlet: [A, B, C],
    })
    for (const config of [
      {},
      { allow4pc: false },
      { allow2pc2pc: false },
      { allowRainbow: true, exclusion: { [B]: [4] } },
      { requiredSet: A },
    ] as SetFilterConfig[]) {
      const { oracle } = expectExactPartition(pinned, config)
      if (
        !config.allow4pc &&
        config.allow4pc !== undefined &&
        !config.requiredSet
      )
        expect(oracle.size).toBeGreaterThan(0)
    }
    const { oracle } = expectExactPartition(pinned, {})
    expect(
      [...oracle].some((t) =>
        t.split(',').every((id, i) => !i || id.includes(A))
      )
    ).toBe(true) // 5A kept
    // Thin and asymmetric inventories, several weapons
    expectExactPartition(
      inventory({
        flower: [B, C],
        plume: [A, B],
        sands: [A, B, C, D],
        goblet: [A, C],
        circlet: [A, B, P],
      }),
      { allowRainbow: true, exclusion: { [A]: [2] } },
      [weapon, { id: 'w2' } as ICachedWeapon]
    )
    expectExactPartition(inventory(everySlot([A, A, B])), {})
  })

  test('excluding everything yields zero groups, no crash', () => {
    // (vi)
    const config: SetFilterConfig = {
      exclusion: {
        [A]: [2, 4],
        [B]: [2, 4],
        [C]: [2, 4],
        [D]: [2, 4],
        [E]: [2, 4],
      },
    }
    expect(setFilterGroups({ artsBySlot: rich(), config })).toEqual([])
    expect(isSetFilterEmpty(rich(), config)).toBe(true)
    expect(countSetFilterBuilds(rich(), config)).toBe(0)
    expectExactPartition(rich(), config)
    expect(
      setFilterGroups({
        artsBySlot: rich(),
        config: { allow4pc: false, allow2pc2pc: false },
      })
    ).toEqual([])
    expect(
      setFilterSummary({ allow4pc: false, allow2pc2pc: false }).empty
    ).toBe(true)
  })

  test('summary helpers name the modes and the pin', () => {
    expect(setFilterSummary({})).toMatchObject({
      allow4pc: true,
      allow2pc2pc: true,
      allowRainbow: false,
      unrestricted: false,
    })
    expect(setFilterSummary({ allowRainbow: true }).unrestricted).toBe(true)
    expect(setFilterSummary({ requiredSet: A })).toMatchObject({
      requiredSet: A,
      shapes: ['5pc', '4+1'],
      allow2pc2pc: false,
    })
    expect(
      setFilterSummary(setFilterFromExclusion({ rainbow: [2, 4] })).shapes
    ).toEqual(['5pc', '4+1', '3+2', '2+2+1'])
  })
})
