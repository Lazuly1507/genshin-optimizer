import type { SolverConfig } from '@genshin-optimizer/game-opt/solver'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSetKeys,
  allArtifactSlotKeys,
} from '@genshin-optimizer/gi/consts'
import type {
  ArtSetExclusion,
  ICachedArtifact,
  ICachedWeapon,
} from '@genshin-optimizer/gi/db'
import type { CreateSolverConfigArgs } from './index.js'

/** 4+1 ID groups partitioning the rainbow-off builds. The off-piece may
 * match the 4pc set only in the first slot: a 5pc build's set is present in
 * every slot, so it is still included, but in exactly one group instead of
 * all five, whose copies would evict real builds from a worker's topN. */
export function rainbowFilter({
  setFilter4,
  weapons,
  artsBySlot,
}: CreateSolverConfigArgs): SolverConfig<string>['filter'] {
  const fourPcSets = setFilter4.length ? setFilter4 : [...allArtifactSetKeys]

  const idBySlot = Object.fromEntries(
    Object.entries(artsBySlot).map(([key, arts]) => {
      const map = new Map<ArtifactSetKey, string[]>()
      for (const art of arts) {
        const m = map.get(art.setKey) ?? []
        m.push(art.id)
        map.set(art.setKey, m)
      }
      return [key, map] as const
    })
  ) as Record<ArtifactSlotKey, Map<ArtifactSetKey, string[]>>

  const result: Set<string>[] = []

  function assignSlots(
    index: number,
    group4: ArtifactSlotKey[],
    group1: ArtifactSlotKey[]
  ): void {
    if (index < allArtifactSlotKeys.length) {
      const slot = allArtifactSlotKeys[index]
      if (group4.length < 4) assignSlots(index + 1, [...group4, slot], group1)
      if (group1.length < 1) assignSlots(index + 1, group4, [...group1, slot])
      return
    }

    const set4Candidates = group4.reduce(
      (acc, slot) => new Set([...acc].filter((s) => idBySlot[slot].has(s))),
      new Set(fourPcSets)
    )
    const set1Candidates = new Set(idBySlot[group1[0]].keys())

    for (const set4 of set4Candidates)
      for (const set1 of set1Candidates) {
        if (set1 === set4 && group1[0] !== allArtifactSlotKeys[0]) continue
        result.push(
          new Set([
            ...weapons.map((e) => e.id),
            ...group4.flatMap((s) => idBySlot[s].get(set4)!),
            ...group1.flatMap((s) => idBySlot[s].get(set1)!),
          ])
        )
      }
  }

  assignSlots(0, [], [])
  return result
}

/**
 * Set filter (M4b): 4+1 / 2+2+1 / rainbow modes plus the legacy
 * `artSetExclusion` semantics, as one source of truth for the solver
 * partition and the UI.
 *
 * Legacy semantics, verified against `libs/gi/solver/src/common.ts`
 * (`exclusionToAllowed`, `artSetPerm`) and its oracle test:
 * - Per set, `[2]` allows counts {0,1,4,5} (so 3A+2B is rejected but
 *   4A+1 and 5A pass), `[4]` allows {0,1,2,3} (3A+2B passes, 4A/5A do
 *   not), `[2,4]` allows {0,1}, no entry allows every count.
 * - `rainbow` counts singleton pieces (sets appearing exactly once)
 *   through the same table: `[2,4]` = {0,1} singletons (exactly the
 *   4+1/5pc/3+2/2+2+1 builds), `[2]` = {0,1,4,5} (additionally five
 *   singletons; 4 singletons cannot occur in 5 slots), `[4]` =
 *   {0,1,2,3} (everything except five singletons).
 * - A required 4pc set (`requiredSet`, legacy `requiredArtSet`)
 *   overrides the modes and exclusions: `GOSolver` strips its 4pc
 *   exclusion and `artSetPerm` yields only its 4+1/5pc builds, the
 *   single off piece being unable to violate any other exclusion.
 * - The 1-piece Prayers sets have no exclusion key at all
 *   (`allArtifactSetExclusionKeys` in gi-db) and are hidden from the
 *   legacy config UI; here they are ordinary singleton sets.
 *
 * Modes and `exclusion.rainbow` intersect: e.g. rainbow mode with
 * `rainbow: [2]` keeps only the five-singleton rainbow shape. Pinning
 * a group of 2pc sets is `twoPcSets` (every other set gets `[2]`,
 * exactly how the legacy UI expresses it); `fourPcSets` is the same
 * for `[4]`.
 */
export type SetShape =
  | '5pc'
  | '4+1'
  | '3+2'
  | '2+2+1'
  | '3+1+1'
  | '2+1+1+1'
  | '1+1+1+1+1'

const shapeInfo: Record<
  SetShape,
  { mode: '4pc' | '2pc2pc' | 'rainbow'; counts: number[] }
> = {
  '5pc': { mode: '4pc', counts: [5] },
  '4+1': { mode: '4pc', counts: [4, 1] },
  '3+2': { mode: '2pc2pc', counts: [3, 2] },
  '2+2+1': { mode: '2pc2pc', counts: [2, 2, 1] },
  '3+1+1': { mode: 'rainbow', counts: [3, 1, 1] },
  '2+1+1+1': { mode: 'rainbow', counts: [2, 1, 1, 1] },
  '1+1+1+1+1': { mode: 'rainbow', counts: [1, 1, 1, 1, 1] },
}
export const allSetShapes = Object.keys(shapeInfo) as SetShape[]

/** `ArtSetExclusion`, widened so normalized Prayers entries fit too. */
export type SetExclusion = Partial<
  Record<ArtifactSetKey | 'rainbow', (2 | 4)[]>
>

export type SetFilterConfig = {
  /** 4+1 and 5pc builds. Default true. */
  allow4pc?: boolean
  /** 2+2+1 and 3+2 builds. Default true. */
  allow2pc2pc?: boolean
  /** 3+1+1, 2+1+1+1 and five-singleton builds. Default false. */
  allowRainbow?: boolean
  exclusion?: ArtSetExclusion
  /** Pin at least 4 pieces of this set; overrides modes/exclusions. */
  requiredSet?: ArtifactSetKey
  /** If non-empty, only these sets may reach 4 pieces. */
  fourPcSets?: ArtifactSetKey[]
  /** If non-empty, only these sets may reach 2-3 pieces. */
  twoPcSets?: ArtifactSetKey[]
}

export type NormalizedSetFilter = {
  allow4pc: boolean
  allow2pc2pc: boolean
  allowRainbow: boolean
  exclusion: SetExclusion
  requiredSet?: ArtifactSetKey
  shapes: SetShape[]
}

/** Legacy `exclusionToAllowed`: counts an exclusion entry permits. */
export function allowedSetCounts(
  entry: readonly (2 | 4)[] | undefined
): number[] {
  return entry?.includes(2)
    ? entry.includes(4)
      ? [0, 1]
      : [0, 1, 4, 5]
    : entry?.includes(4)
      ? [0, 1, 2, 3]
      : [0, 1, 2, 3, 4, 5]
}

export function normalizeSetFilter(
  config: SetFilterConfig = {}
): NormalizedSetFilter {
  const exclusion: SetExclusion = {}
  for (const [key, entry] of Object.entries(config.exclusion ?? {}))
    if (entry?.length)
      exclusion[key as ArtifactSetKey | 'rainbow'] = [...new Set(entry)]
  const restrict = (sets: ArtifactSetKey[] | undefined, num: 2 | 4) => {
    if (!sets?.length) return
    for (const key of allArtifactSetKeys)
      if (!sets.includes(key) && !exclusion[key]?.includes(num))
        exclusion[key] = [...(exclusion[key] ?? []), num]
  }
  restrict(config.fourPcSets, 4)
  restrict(config.twoPcSets, 2)

  const modes = {
    '4pc': config.allow4pc ?? true,
    '2pc2pc': config.allow2pc2pc ?? true,
    rainbow: config.allowRainbow ?? false,
  }
  const rainbowCounts = allowedSetCounts(exclusion.rainbow)
  const shapes = config.requiredSet
    ? (['5pc', '4+1'] as SetShape[])
    : allSetShapes.filter(
        (shape) =>
          modes[shapeInfo[shape].mode] &&
          rainbowCounts.includes(
            shapeInfo[shape].counts.filter((c) => c === 1).length
          )
      )
  return {
    allow4pc: modes['4pc'],
    allow2pc2pc: modes['2pc2pc'],
    allowRainbow: modes.rainbow,
    exclusion,
    ...(config.requiredSet ? { requiredSet: config.requiredSet } : {}),
    shapes,
  }
}

/** Legacy config as a set filter: every mode on, exclusion decides. */
export function setFilterFromExclusion(
  exclusion: ArtSetExclusion,
  requiredSet?: ArtifactSetKey
): SetFilterConfig {
  return {
    allow4pc: true,
    allow2pc2pc: true,
    allowRainbow: true,
    exclusion,
    ...(requiredSet ? { requiredSet } : {}),
  }
}

export function allowedSetShapes(config: SetFilterConfig = {}): SetShape[] {
  return normalizeSetFilter(config).shapes
}

/** True when every 5-piece build passes (the solver keeps one group). */
export function isUnrestrictedSetFilter(
  config: SetFilterConfig | NormalizedSetFilter = {}
): boolean {
  const n = 'shapes' in config ? config : normalizeSetFilter(config)
  return (
    !n.requiredSet &&
    n.shapes.length === allSetShapes.length &&
    !Object.keys(n.exclusion).length
  )
}

/** What the UI should say about a config, derived from its shapes. */
export function setFilterSummary(config: SetFilterConfig = {}) {
  const n = normalizeSetFilter(config)
  const has = (mode: '4pc' | '2pc2pc' | 'rainbow') =>
    n.shapes.some((s) => shapeInfo[s].mode === mode)
  return {
    shapes: n.shapes,
    allow4pc: has('4pc'),
    allow2pc2pc: has('2pc2pc'),
    allowRainbow: has('rainbow'),
    requiredSet: n.requiredSet,
    unrestricted: isUnrestrictedSetFilter(n),
    empty: !n.shapes.length,
  }
}

/** Whether one build's five set keys pass; UI and tests share this. */
export function matchesSetFilter(
  setKeys: readonly ArtifactSetKey[],
  config: SetFilterConfig = {}
): boolean {
  const n = normalizeSetFilter(config)
  const counts = new Map<ArtifactSetKey, number>()
  for (const key of setKeys) counts.set(key, (counts.get(key) ?? 0) + 1)
  if (n.requiredSet) return (counts.get(n.requiredSet) ?? 0) >= 4
  const shape = [...counts.values()].sort((a, b) => b - a)
  if (!n.shapes.some((s) => shapeInfo[s].counts.join() === shape.join()))
    return false
  return [...counts].every(([key, count]) =>
    allowedSetCounts(n.exclusion[key]).includes(count)
  )
}

type ArtsBySlot = Record<ArtifactSlotKey, ICachedArtifact[]>

/**
 * Disjoint per-slot id boxes partitioning exactly the builds
 * `matchesSetFilter` accepts, for the inventory at hand. A box is a
 * cartesian product, so sets are fixed wherever a count must be exact
 * and pooled wherever a slot is a free singleton:
 *
 * - 4+1: one box per (off slot, 4pc set), the off slot pooling every
 *   other set. 5pc rides in the flower-off box only (its set is in
 *   every slot, so it is kept exactly once), like `rainbowFilter`.
 * - 2+2+1: one box per (off slot, pairing of the other four slots,
 *   ordered set pair -- the two slot pairs are distinguishable, so no
 *   setA < setB ordering, which would drop builds), the off slot
 *   pooling every third set. 3+2 rides along instead of tripling:
 *   the off slot may also hold a pair's set only when it is the
 *   smallest slot of that triple, so each 3+2 build has exactly one
 *   representative and none is lost to a pinned or thin slot (the
 *   canonical off slot is a triple slot, hence holds the set).
 *   Merging is sound under every exclusion: count 3 allowed implies
 *   count 2 allowed, and 0/1 singletons are always allowed.
 * - Rainbow shapes fix singleton sets only until the last slot can
 *   pool the rest. That is many boxes on a large inventory, so the
 *   two realistic rainbow cases avoid it: unrestricted is one box,
 *   and every-shape-plus-a-few-excluded-sets partitions by where the
 *   excluded sets sit (other slots pool all unrestricted sets).
 * - Sets that cannot fill the fixed slots, or whose count the
 *   exclusion forbids, never produce a box.
 */
function setFilterBoxes(
  artsBySlot: ArtsBySlot,
  config: SetFilterConfig
): string[][][] {
  const n = normalizeSetFilter(config)
  const slots = allArtifactSlotKeys
  const ids = slots.map((slot) => {
    const map = new Map<ArtifactSetKey, string[]>()
    for (const art of artsBySlot[slot]) {
      const list = map.get(art.setKey) ?? []
      list.push(art.id)
      map.set(art.setKey, list)
    }
    return map
  })
  const boxes: string[][][] = []
  const push = (box: string[][]) => {
    if (box.every((list) => list.length)) boxes.push(box)
  }
  const allIds = (i: number) => [...ids[i]!.values()].flat()
  if (!n.shapes.length) return boxes
  if (isUnrestrictedSetFilter(n)) {
    push(slots.map((_, i) => allIds(i)))
    return boxes
  }

  const excluded = (Object.keys(n.exclusion) as ArtifactSetKey[]).filter(
    (key) =>
      key !== ('rainbow' as ArtifactSetKey) && ids.some((m) => m.has(key))
  )
  if (
    !n.requiredSet &&
    n.shapes.length === allSetShapes.length &&
    excluded.length <= 8
  ) {
    // Every shape, only excluded-set counts matter: each slot holds a
    // specific excluded set or any unrestricted set.
    const counts = new Map(excluded.map((key) => [key, 0]))
    const walk = (i: number, box: string[][]) => {
      if (i === slots.length) {
        if (
          excluded.every((key) =>
            allowedSetCounts(n.exclusion[key]).includes(counts.get(key)!)
          )
        )
          push(box)
        return
      }
      walk(i + 1, [
        ...box,
        [...ids[i]!]
          .filter(([key]) => !counts.has(key))
          .flatMap(([, list]) => list),
      ])
      for (const key of excluded) {
        const list = ids[i]!.get(key)
        const count = counts.get(key)! + 1
        if (!list || count > Math.max(...allowedSetCounts(n.exclusion[key])))
          continue
        counts.set(key, count)
        walk(i + 1, [...box, list])
        counts.set(key, count - 1)
      }
    }
    walk(0, [])
    return boxes
  }

  const allowed = (key: ArtifactSetKey, count: number) =>
    !!n.requiredSet || allowedSetCounts(n.exclusion[key]).includes(count)
  const has = (shape: SetShape) => n.shapes.includes(shape)
  const setsIn = (idxs: number[]) =>
    [...ids[idxs[0]!]!.keys()].filter((key) =>
      idxs.every((i) => ids[i]!.has(key))
    )
  const pooled = (i: number, avoid: ArtifactSetKey[]) =>
    [...ids[i]!]
      .filter(([key]) => !avoid.includes(key) && allowed(key, 1))
      .flatMap(([, list]) => list)
  const fixed = (
    assign: [number, ArtifactSetKey][],
    free: [number, string[]][]
  ) => {
    const box: string[][] = slots.map(() => [])
    for (const [i, key] of assign) box[i] = ids[i]!.get(key) ?? []
    for (const [i, list] of free) box[i] = list
    push(box)
  }
  const range = slots.map((_, i) => i)
  const combos = (idxs: number[], k: number): number[][] =>
    k === 0
      ? [[]]
      : idxs.flatMap((i, j) =>
          combos(idxs.slice(j + 1), k - 1).map((rest) => [i, ...rest])
        )

  if (has('4+1')) {
    for (const off of range) {
      const main = range.filter((i) => i !== off)
      const sets = n.requiredSet
        ? setsIn(main).filter((key) => key === n.requiredSet)
        : setsIn(main).filter((key) => allowed(key, 4))
      for (const set of sets)
        fixed(
          main.map((i) => [i, set]),
          [
            [
              off,
              [
                ...pooled(off, [set]),
                // 5pc anchored to the flower-off box
                ...(off === 0 && has('5pc') && allowed(set, 5)
                  ? (ids[off]!.get(set) ?? [])
                  : []),
              ],
            ],
          ]
        )
    }
  } else if (has('5pc')) {
    for (const set of setsIn(range).filter((key) => allowed(key, 5)))
      fixed(
        range.map((i) => [i, set]),
        []
      )
  }

  if (has('2+2+1')) {
    for (const off of range) {
      const rest = range.filter((i) => i !== off)
      // The 3 pairings of the other four slots
      for (const pairA of combos(rest.slice(1), 1).map((c) => [
        rest[0]!,
        ...c,
      ])) {
        const pairB = rest.filter((i) => !pairA.includes(i))
        for (const a of setsIn(pairA).filter((key) => allowed(key, 2)))
          for (const b of setsIn(pairB).filter(
            (key) => key !== a && allowed(key, 2)
          )) {
            const triple = (pair: number[], key: ArtifactSetKey) =>
              has('3+2') && allowed(key, 3) && off === Math.min(off, ...pair)
                ? (ids[off]!.get(key) ?? [])
                : []
            fixed(
              [
                ...pairA.map((i) => [i, a] as [number, ArtifactSetKey]),
                ...pairB.map((i) => [i, b] as [number, ArtifactSetKey]),
              ],
              [
                [
                  off,
                  [
                    ...pooled(off, [a, b]),
                    ...triple(pairA, a),
                    ...triple(pairB, b),
                  ],
                ],
              ]
            )
          }
      }
    }
  } else if (has('3+2')) {
    for (const triple of combos(range, 3)) {
      const pair = range.filter((i) => !triple.includes(i))
      for (const a of setsIn(triple).filter((key) => allowed(key, 3)))
        for (const b of setsIn(pair).filter(
          (key) => key !== a && allowed(key, 2)
        ))
          fixed(
            [
              ...triple.map((i) => [i, a] as [number, ArtifactSetKey]),
              ...pair.map((i) => [i, b] as [number, ArtifactSetKey]),
            ],
            []
          )
    }
  }

  if (has('3+1+1'))
    for (const triple of combos(range, 3)) {
      const [x, y] = range.filter((i) => !triple.includes(i)) as [
        number,
        number,
      ]
      for (const a of setsIn(triple).filter((key) => allowed(key, 3)))
        for (const b of ids[x]!.keys())
          if (b !== a)
            fixed(
              [
                ...triple.map((i) => [i, a] as [number, ArtifactSetKey]),
                [x, b],
              ],
              [[y, pooled(y, [a, b])]]
            )
    }

  if (has('2+1+1+1'))
    for (const pair of combos(range, 2)) {
      const [x, y, z] = range.filter((i) => !pair.includes(i)) as [
        number,
        number,
        number,
      ]
      for (const a of setsIn(pair).filter((key) => allowed(key, 2)))
        for (const b of ids[x]!.keys())
          if (b !== a)
            for (const c of ids[y]!.keys())
              if (c !== a && c !== b)
                fixed(
                  [
                    ...pair.map((i) => [i, a] as [number, ArtifactSetKey]),
                    [x, b],
                    [y, c],
                  ],
                  [[z, pooled(z, [a, b, c])]]
                )
    }

  if (has('1+1+1+1+1'))
    for (const a of ids[0]!.keys())
      for (const b of ids[1]!.keys())
        if (b !== a)
          for (const c of ids[2]!.keys())
            if (c !== a && c !== b)
              for (const d of ids[3]!.keys())
                if (d !== a && d !== b && d !== c)
                  fixed(
                    [
                      [0, a],
                      [1, b],
                      [2, c],
                      [3, d],
                    ],
                    [[4, pooled(4, [a, b, c, d])]]
                  )

  return boxes
}

/** Solver filter groups (see `setFilterBoxes`); weapons join every box. */
export function setFilterGroups({
  artsBySlot,
  weapons = [],
  config = {},
}: {
  artsBySlot: ArtsBySlot
  weapons?: ICachedWeapon[]
  config?: SetFilterConfig
}): Set<string>[] {
  const weaponIds = weapons.map((w) => w.id)
  return setFilterBoxes(artsBySlot, config).map(
    (box) => new Set([...weaponIds, ...box.flat()])
  )
}

/** Exact build count: the boxes are disjoint, so products just add. */
export function countSetFilterBuilds(
  artsBySlot: ArtsBySlot,
  config: SetFilterConfig = {},
  weapons: ICachedWeapon[] = []
): number {
  return (
    (weapons.length || 1) *
    setFilterBoxes(artsBySlot, config).reduce(
      (sum, box) => sum + box.reduce((n, list) => n * list.length, 1),
      0
    )
  )
}

export function isSetFilterEmpty(
  artsBySlot: ArtsBySlot,
  config: SetFilterConfig = {}
): boolean {
  return !setFilterBoxes(artsBySlot, config).length
}

/**
 * `[sets reaching 2, largest set count]` minima over the allowed
 * shapes (`[0, 6]` when no shape is allowed, so no build can pass).
 */
export function setFilterNodeMinima(config: SetFilterConfig): [number, number] {
  const { shapes } = normalizeSetFilter(config)
  if (!shapes.length) return [0, 6] // no build can pass
  return [
    Math.min(
      ...shapes.map((s) => shapeInfo[s].counts.filter((c) => c >= 2).length)
    ),
    Math.min(...shapes.map((s) => Math.max(...shapeInfo[s].counts))),
  ]
}
