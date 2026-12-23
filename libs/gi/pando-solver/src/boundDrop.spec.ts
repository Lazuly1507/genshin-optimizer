import type { SolverConfig } from '@genshin-optimizer/game-opt/solver'
import {
  cmpGE,
  lookup,
  prod,
  read,
  subscript,
  sum,
  sumfrac,
} from '@genshin-optimizer/pando/engine'
import { dropHopelessGroups } from './boundDrop'

function rng(seed: number) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
}

describe('dropHopelessGroups', () => {
  test('top-N builds survive dropping, hopeless groups go', () => {
    const rand = rng(7)
    const slots = [0, 1, 2].map((slot) =>
      [...Array(30)].map((_, i) => ({
        id: `s${slot}-${i}`,
        a: Math.floor(rand() * 40),
        b: Math.floor(rand() * 40),
      }))
    )
    const readA = read({ q: 'a' }, 'sum')
    const nodes = [
      sum(readA, prod(2, read({ q: 'b' }, 'sum'))),
      cmpGE(readA, 60, 1), // constraint: total a >= 60
    ]
    const minimum = [Number.NEGATIVE_INFINITY, 1]
    // 900 groups: slot0/slot1 pinned to one candidate each, slot2 free
    const filter: Set<string>[] = []
    for (const x of slots[0])
      for (const y of slots[1])
        filter.push(new Set([x.id, y.id, ...slots[2].map((c) => c.id)]))
    const cfg: SolverConfig<string> = {
      nodes,
      minimum,
      candidates: slots as unknown as SolverConfig<string>['candidates'],
      topN: 3,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    }
    const value = (build: (typeof slots)[0]) =>
      build.reduce((s, c) => s + c.a + 2 * c.b, 0)
    const feasible = (build: (typeof slots)[0]) =>
      build.reduce((s, c) => s + c.a, 0) >= 60
    const topBuilds = (groups: Set<string>[]) => {
      const seen = new Map<string, number>()
      for (const g of groups) {
        const cols = slots.map((col) => col.filter((c) => g.has(c.id)))
        for (const x of cols[0]!)
          for (const y of cols[1]!)
            for (const z of cols[2]!) {
              const build = [x, y, z]
              if (feasible(build))
                seen.set(build.map((c) => c.id).join(','), value(build))
            }
      }
      return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3)
    }
    const survivors = dropHopelessGroups(cfg)!
    expect(survivors.length).toBeLessThan(filter.length)
    expect(survivors.length).toBeGreaterThan(0)
    expect(topBuilds(survivors)).toEqual(topBuilds(filter))
  })

  test('computed NaN lookup branch keeps its group', () => {
    // Objective: k=0 builds score 100 * A/(A-15.5), k=1 builds score
    // 0, where A is the total `a`. In groups whose A range straddles
    // 15.5 the sumfrac branch range is NaN (unknown), even though
    // the best build overall (A=16, value 3200) lives in such a
    // group. Skipping that branch as if absent would bound the
    // group at 0 and drop it once greedy finds high feasible builds
    // elsewhere; the NaN must propagate and keep the group. The
    // s0-1/s1-5 group (k=1, A range entirely above 15.5) has a
    // finite 3200 bound but actual value 0, so a wrongly-dropping
    // implementation still returns a non-empty survivor list --
    // just without the best group.
    const slots = [
      [...Array(30)].map((_, i) => ({
        id: `s0-${i}`,
        k: i % 2,
        a: i === 0 ? 2 : i === 1 ? 11 : i % 2 ? 6 + (i % 4) : i % 6,
      })),
      [...Array(30)].map((_, i) => ({ id: `s1-${i}`, k: 0, a: i % 6 })),
      [...Array(30)].map((_, i) => ({ id: `s2-${i}`, k: 0, a: i % 10 })),
    ]
    const readA = read({ q: 'a' }, 'sum')
    const nodes = [
      prod(
        100,
        lookup(subscript(read({ q: 'k' }, 'sum'), ['x', 'y']), {
          x: sumfrac(readA, -15.5),
          y: 0,
        })
      ),
    ]
    const filter: Set<string>[] = []
    for (const x of slots[0])
      for (const y of slots[1])
        filter.push(new Set([x.id, y.id, ...slots[2].map((c) => c.id)]))
    const cfg: SolverConfig<string> = {
      nodes,
      minimum: [Number.NEGATIVE_INFINITY],
      candidates: slots as unknown as SolverConfig<string>['candidates'],
      topN: 100,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    }
    const value = (build: (typeof slots)[0]) => {
      const a = build.reduce((s, c) => s + c.a, 0)
      const k = build.reduce((s, c) => s + c.k, 0)
      return k === 0 ? (100 * a) / (a - 15.5) : 0
    }
    const topBuilds = (groups: Set<string>[]) => {
      const seen = new Map<string, number>()
      for (const g of groups) {
        const cols = slots.map((col) => col.filter((c) => g.has(c.id)))
        for (const x of cols[0]!)
          for (const y of cols[1]!)
            for (const z of cols[2]!) {
              const build = [x, y, z]
              seen.set(build.map((c) => c.id).join(','), value(build))
            }
      }
      return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 100)
    }
    const best = topBuilds(filter)[0]!
    expect(best[1]).toBe(3200)
    const [bestS0, bestS1] = best[0]
      .split(',')
      .map((id) => Number(id.split('-')[1]))
    const survivors = dropHopelessGroups(cfg)!
    expect(survivors).toContain(filter[bestS0! * 30 + bestS1!])
    expect(topBuilds(survivors)).toEqual(topBuilds(filter))
  })

  test('non-sum read keeps the original filter', () => {
    // The flat bound sums per-slot ranges; a `max` read would be
    // understated by it, so dropping must bail out entirely.
    const rand = rng(11)
    const slots = [0, 1, 2].map((slot) =>
      [...Array(30)].map((_, i) => ({
        id: `s${slot}-${i}`,
        a: Math.floor(rand() * 40),
        b: Math.floor(rand() * 40),
      }))
    )
    const filter: Set<string>[] = []
    for (const x of slots[0])
      for (const y of slots[1])
        filter.push(new Set([x.id, y.id, ...slots[2].map((c) => c.id)]))
    const cfg: SolverConfig<string> = {
      nodes: [sum(read({ q: 'a' }, 'max'), read({ q: 'b' }, 'sum'))],
      minimum: [Number.NEGATIVE_INFINITY],
      candidates: slots as unknown as SolverConfig<string>['candidates'],
      topN: 3,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    }
    expect(dropHopelessGroups(cfg)).toBe(cfg.filter)
  })

  test('fewer feasible builds than topN over 6 slots keeps top-N', () => {
    // 5 artifact slots + weapon. Only the all-`a=30` build reaches
    // the constraint, so there is 1 feasible build for topN=5: no
    // threshold exists and nothing may be dropped.
    const slots = [0, 1, 2, 3, 4, 5].map((slot) =>
      [...Array(8)].map((_, i) => ({
        id: `s${slot}-${i}`,
        a: i === 0 ? 30 : i % 5,
        b: (slot * 7 + i * 11) % 40,
      }))
    )
    const readA = read({ q: 'a' }, 'sum')
    const nodes = [
      sum(readA, prod(2, read({ q: 'b' }, 'sum'))),
      cmpGE(readA, 170, 1),
    ]
    const filter: Set<string>[] = []
    for (const x of slots[0]!)
      for (const y of slots[1]!)
        for (const z of slots[2]!)
          for (const w of slots[3]!)
            filter.push(
              new Set([
                x.id,
                y.id,
                z.id,
                w.id,
                ...slots[4]!.map((c) => c.id),
                ...slots[5]!.map((c) => c.id),
              ])
            )
    const cfg: SolverConfig<string> = {
      nodes,
      minimum: [Number.NEGATIVE_INFINITY, 1],
      candidates: slots as unknown as SolverConfig<string>['candidates'],
      topN: 5,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    }
    const topBuilds = (groups: Set<string>[]) => {
      const seen = new Map<string, number>()
      for (const g of groups) {
        const cols = slots.map((col) => col.filter((c) => g.has(c.id)))
        const walk = (s: number, build: (typeof slots)[0]) => {
          if (s === cols.length) {
            if (build.reduce((sumA, c) => sumA + c.a, 0) >= 170)
              seen.set(
                build.map((c) => c.id).join(','),
                build.reduce((sumV, c) => sumV + c.a + 2 * c.b, 0)
              )
            return
          }
          for (const c of cols[s]!) walk(s + 1, [...build, c])
        }
        walk(0, [])
      }
      return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 5)
    }
    expect(topBuilds(filter)).toHaveLength(1)
    const survivors = dropHopelessGroups(cfg)!
    expect(survivors).toBe(cfg.filter)
    expect(topBuilds(survivors)).toEqual(topBuilds(filter))
  })

  test('conditional + conversion writers: no bail, no wrongful drop', () => {
    // Objective mixes a conversion curve (sumfrac, EM-style) with a
    // conditional threshold writer; a group A style constraint reads
    // `b`. The flat bound must neither bail (returning the original
    // filter) nor drop a group holding a top build: survivors' top-3
    // feasible builds equal the full filter's (under = 0, diff = 0).
    const rand = rng(23)
    const slots = [0, 1, 2].map((slot) =>
      [...Array(30)].map((_, i) => ({
        id: `s${slot}-${i}`,
        a: Math.floor(rand() * 40),
        b: Math.floor(rand() * 40),
      }))
    )
    const readA = read({ q: 'a' }, 'sum')
    const readB = read({ q: 'b' }, 'sum')
    const nodes = [
      sum(prod(100, sumfrac(readA, 20)), cmpGE(readB, 50, 10), readB),
      cmpGE(readB, 40, 1),
    ]
    const minimum = [Number.NEGATIVE_INFINITY, 1]
    const filter: Set<string>[] = []
    for (const x of slots[0])
      for (const y of slots[1])
        filter.push(new Set([x.id, y.id, ...slots[2].map((c) => c.id)]))
    const cfg: SolverConfig<string> = {
      nodes,
      minimum,
      candidates: slots as unknown as SolverConfig<string>['candidates'],
      topN: 3,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    }
    const value = (build: (typeof slots)[0]) => {
      const a = build.reduce((s, c) => s + c.a, 0)
      const b = build.reduce((s, c) => s + c.b, 0)
      return (100 * a) / (a + 20) + (b >= 50 ? 10 : 0) + b
    }
    const topBuilds = (groups: Set<string>[]) => {
      const seen = new Map<string, number>()
      for (const g of groups) {
        const cols = slots.map((col) => col.filter((c) => g.has(c.id)))
        for (const x of cols[0]!)
          for (const y of cols[1]!)
            for (const z of cols[2]!) {
              const build = [x, y, z]
              if (build.reduce((s, c) => s + c.b, 0) >= 40)
                seen.set(build.map((c) => c.id).join(','), value(build))
            }
      }
      return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3)
    }
    const survivors = dropHopelessGroups(cfg)!
    expect(survivors).not.toBe(cfg.filter)
    expect(survivors.length).toBeLessThan(filter.length)
    expect(topBuilds(survivors)).toEqual(topBuilds(filter))
  })

  test('small filters are left alone', () => {
    const cfg: SolverConfig<string> = {
      nodes: [read({ q: 'a' }, 'sum')],
      minimum: [Number.NEGATIVE_INFINITY],
      candidates: [
        [{ id: 'x', a: 1 }],
      ] as unknown as SolverConfig<string>['candidates'],
      topN: 1,
      numWorkers: 1,
      setProgress: () => {},
      filter: [new Set(['x'])],
    }
    expect(dropHopelessGroups(cfg)).toBe(cfg.filter)
  })
})
