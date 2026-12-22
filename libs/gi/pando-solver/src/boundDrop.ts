import type { SolverConfig } from '@genshin-optimizer/game-opt/solver'
import { compile, prune } from '@genshin-optimizer/pando/engine'

/**
 * Drop filter groups that provably cannot contain a top-N build.
 *
 * Why: a 2+2+1 set filter partitions into thousands of exact boxes, and
 * the worker pays one `constraintMaxima` interval pass plus a `prune`
 * fixpoint per group -- measured ~0.26ms/group, dwarfing enumeration
 * (hot loop ~12ms of a ~640ms synthetic 204-artifact solve; maxima
 * alone ~420ms). Almost every group is hopeless once a decent
 * threshold is known, but the worker only learns that after bounding
 * every group itself.
 *
 * Here the same interval bound is computed with a flat typed-array
 * evaluator (no per-group Map/object allocation, candidate ranges
 * cached per slot subset): ~9us/group, bit-identical to
 * `constraintMaxima` on the benchmark DAG. A threshold comes from real
 * feasible builds found by greedy per-slot improvement inside the
 * highest-bound groups; every evaluated trial build that satisfies
 * the constraints counts, so the top-N-th feasible value is usually
 * close to the true top-N threshold. A group whose objective bound is
 * strictly below that threshold (minus a floating-point margin) has
 * every build beaten by at least topN distinct feasible builds, so
 * dropping it cannot change the top-N result, ties included. Groups
 * whose constraint bound cannot reach a constraint minimum are
 * dropped for the same reason the worker's maxima pre-check skips
 * them.
 *
 * The bound runs on the globally pruned problem (the same `prune` the
 * Solver constructor runs), so candidate subsets match what the
 * worker would see; survivor groups keep their original id sets.
 * Anything unrecognized -- a custom op, a non-finite threshold, fewer
 * than topN feasible builds -- keeps every group.
 */

/** Below this many groups the bound pass costs more than it saves. */
const minGroupsToDrop = 512

type DagNode = {
  op: string
  x: DagNode[]
  br: DagNode[]
  ex?: unknown
  tag?: Record<string, string>
}

const OP: Record<string, number> = {
  const: 0,
  read: 1,
  sum: 2,
  prod: 3,
  min: 4,
  max: 5,
  thres: 6,
  match: 7,
  sumfrac: 8,
  subscript: 9,
  lookup: 10,
}

/**
 * The flat read below sums per-slot candidate ranges, which only
 * bounds a `sum` read keyed by `q`. An explicit other accumulator
 * (`prod`/`min`/`max`/`unique`) or a missing key would silently
 * understate the bound, so bail out and keep every group. `ex`
 * undefined is the solver's sum: `compile` sums every read over the
 * slots, and `prune`'s reaffine rewrites weighted sums into fresh
 * reads with no `ex` -- rejecting those would disable dropping
 * entirely. Because reaffine also erases an explicit accumulator,
 * the original DAG is scanned with this same predicate before
 * pruning (see `dropHopelessGroups`).
 */
function hasUnsafeRead(n: DagNode): boolean {
  return (
    n.op === 'read' && ((n.ex !== undefined && n.ex !== 'sum') || !n.tag?.['q'])
  )
}

/**
 * Flat interval evaluator over the constraint roots of a pruned DAG.
 * Mirrors `computeNodeRanges` in the engine's prune.ts, including its
 * branch-decision rules, so bounds match `constraintMaxima`.
 */
function makeBounder(roots: DagNode[], candidates: { id: string }[][]) {
  const order: DagNode[] = []
  const seen = new Set<DagNode>()
  const visit = (n: DagNode) => {
    if (seen.has(n)) return
    seen.add(n)
    n.x.forEach(visit)
    n.br.forEach(visit)
    order.push(n)
  }
  roots.forEach(visit)
  if (order.some((n) => !(n.op in OP))) return undefined
  if (order.some(hasUnsafeRead)) return undefined

  const idx = new Map(order.map((n, i) => [n, i]))
  const readKeys: string[] = []
  for (const n of order)
    if (n.op === 'read' && !readKeys.includes(n.tag!['q']!))
      readKeys.push(n.tag!['q']!)
  const keyIdx = new Map(readKeys.map((k, i) => [k, i]))

  const N = order.length
  const opCode = new Int8Array(N)
  const childStart = new Int32Array(N)
  const childCount = new Int32Array(N)
  const brStart = new Int32Array(N)
  const constVal = new Float64Array(N)
  const readKey = new Int32Array(N).fill(-1)
  const subscriptArr: (number[] | undefined)[] = new Array(N)
  const lookupTable: (Record<string, number> | undefined)[] = new Array(N)
  const children: number[] = []
  const branches: number[] = []
  order.forEach((n, i) => {
    opCode[i] = OP[n.op]!
    childStart[i] = children.length
    childCount[i] = n.x.length
    n.x.forEach((c) => children.push(idx.get(c)!))
    brStart[i] = branches.length
    n.br.forEach((c) => branches.push(idx.get(c)!))
    if (n.op === 'const')
      constVal[i] = typeof n.ex === 'number' ? n.ex : Number.NaN
    if (n.op === 'read') readKey[i] = keyIdx.get(n.tag!['q']!)!
    if (n.op === 'subscript' && Array.isArray(n.ex))
      subscriptArr[i] = n.ex as number[]
    if (n.op === 'lookup') lookupTable[i] = n.ex as Record<string, number>
  })
  const childArr = Int32Array.from(children)
  const brArr = Int32Array.from(branches)
  const rootIdx = roots.map((n) => idx.get(n)!)
  const mins = new Float64Array(N)
  const maxs = new Float64Array(N)

  const candById = candidates.map(
    (cnds) =>
      new Map(
        cnds.map((c) => [c.id, c as { id: string } & Record<string, number>])
      )
  )
  // Slot subsets repeat heavily across boxes (a fixed pair slot, the
  // pooled off slot), so cache each subset's per-key candidate ranges.
  const rangeCache = new Map<string, Float64Array>()
  const slotRanges = (slot: number, ids: string[]): Float64Array => {
    const cacheKey = `${slot}|${ids.join(',')}`
    let r = rangeCache.get(cacheKey)
    if (r) return r
    r = new Float64Array(readKeys.length * 2)
    readKeys.forEach((key, k) => {
      let mn = Number.POSITIVE_INFINITY
      let mx = Number.NEGATIVE_INFINITY
      for (const id of ids) {
        const v = candById[slot]!.get(id)?.[key] ?? 0
        if (v < mn) mn = v
        if (v > mx) mx = v
      }
      r[k * 2] = ids.length ? mn : 0
      r[k * 2 + 1] = ids.length ? mx : 0
    })
    rangeCache.set(cacheKey, r)
    return r
  }

  /** Upper bound of every root over one group's per-slot id lists. */
  return (idsBySlot: string[][]): number[] => {
    const slotR = idsBySlot.map((ids, s) => slotRanges(s, ids))
    for (let i = 0; i < N; i++) {
      const op = opCode[i]
      const cs = childStart[i]!
      const cc = childCount[i]!
      if (op === 0) {
        mins[i] = maxs[i] = constVal[i]!
      } else if (op === 1) {
        const k = readKey[i]! * 2
        let mn = 0
        let mx = 0
        for (const r of slotR) {
          mn += r[k]!
          mx += r[k + 1]!
        }
        mins[i] = mn
        maxs[i] = mx
      } else if (op === 2) {
        let mn = 0
        let mx = 0
        for (let j = 0; j < cc; j++) {
          const c = childArr[cs + j]!
          mn += mins[c]!
          mx += maxs[c]!
        }
        mins[i] = mn
        maxs[i] = mx
      } else if (op === 3) {
        let mn = 1
        let mx = 1
        for (let j = 0; j < cc; j++) {
          const c = childArr[cs + j]!
          const a = mn * mins[c]!
          const b = mn * maxs[c]!
          const d = mx * mins[c]!
          const e = mx * maxs[c]!
          mn = Math.min(a, b, d, e)
          mx = Math.max(a, b, d, e)
        }
        mins[i] = mn
        maxs[i] = mx
      } else if (op === 4 || op === 5) {
        let mn = op === 4 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY
        let mx = mn
        for (let j = 0; j < cc; j++) {
          const c = childArr[cs + j]!
          mn = op === 4 ? Math.min(mn, mins[c]!) : Math.max(mn, mins[c]!)
          mx = op === 4 ? Math.min(mx, maxs[c]!) : Math.max(mx, maxs[c]!)
        }
        mins[i] = mn
        maxs[i] = mx
      } else if (op === 6 || op === 7) {
        const a = brArr[brStart[i]!]!
        const b = brArr[brStart[i]! + 1]!
        let branch = -1
        if (op === 6) {
          if (mins[a]! >= maxs[b]!) branch = 0
          else if (maxs[a]! < mins[b]!) branch = 1
        } else if (maxs[a]! < mins[b]! || maxs[b]! < mins[a]!) branch = 1
        else if (
          mins[a] === maxs[a] &&
          mins[a] === mins[b] &&
          mins[b] === maxs[b]
        )
          branch = 0
        if (branch >= 0) {
          const c = childArr[cs + branch]!
          mins[i] = mins[c]!
          maxs[i] = maxs[c]!
        } else {
          let mn = Number.POSITIVE_INFINITY
          let mx = Number.NEGATIVE_INFINITY
          for (let j = 0; j < cc; j++) {
            const c = childArr[cs + j]!
            mn = Math.min(mn, mins[c]!)
            mx = Math.max(mx, maxs[c]!)
          }
          mins[i] = mn
          maxs[i] = mx
        }
      } else if (op === 8) {
        const c0 = childArr[cs]!
        const c1 = childArr[cs + 1]!
        if (mins[c0]! + mins[c1]! > 0 || maxs[c0]! + maxs[c1]! < 0) {
          const f = (x: number, c: number) => x / (x + c)
          const vals = [
            f(mins[c0]!, mins[c1]!),
            f(mins[c0]!, maxs[c1]!),
            f(maxs[c0]!, mins[c1]!),
            f(maxs[c0]!, maxs[c1]!),
          ]
          mins[i] = Math.min(...vals)
          maxs[i] = Math.max(...vals)
        } else {
          mins[i] = maxs[i] = Number.NaN
        }
      } else if (op === 9) {
        const arr = subscriptArr[i]
        if (!arr || typeof arr[0] !== 'number') {
          mins[i] = maxs[i] = Number.NaN
        } else {
          const br = brArr[brStart[i]!]!
          let mn = Number.POSITIVE_INFINITY
          let mx = Number.NEGATIVE_INFINITY
          const start = Math.max(0, Math.ceil(mins[br]!))
          const last = Math.min(maxs[br]!, arr.length - 1)
          for (let j = start; j <= last; j++) {
            mn = Math.min(mn, arr[j]!)
            mx = Math.max(mx, arr[j]!)
          }
          if (mn > mx) mn = mx = Number.NaN
          mins[i] = mn
          maxs[i] = mx
        }
      } else {
        // lookup: branch decided only by a constant key, else union
        const br = brArr[brStart[i]!]!
        const table = lookupTable[i]
        const branch =
          table && mins[br] === maxs[br] ? (table[mins[br]!] ?? 0) : undefined
        if (branch !== undefined && branch < cc) {
          const c = childArr[cs + branch]!
          mins[i] = mins[c]!
          maxs[i] = maxs[c]!
        } else {
          let mn = Number.POSITIVE_INFINITY
          let mx = Number.NEGATIVE_INFINITY
          for (let j = 0; j < cc; j++) {
            const c = childArr[cs + j]!
            // Only a constant NaN branch (the absent default, or a
            // non-numeric constant) may be skipped: it yields no
            // finite build, so it cannot raise the bound. A NaN
            // range from a computed branch means "unknown", not
            // "absent" -- propagate it so the group is kept.
            if (opCode[c] === 0 && Number.isNaN(constVal[c]!)) continue
            if (Number.isNaN(mins[c]!) || Number.isNaN(maxs[c]!)) {
              mn = mx = Number.NaN
              break
            }
            mn = Math.min(mn, mins[c]!)
            mx = Math.max(mx, maxs[c]!)
          }
          if (mn > mx) mn = mx = Number.NaN
          mins[i] = mn
          maxs[i] = mx
        }
      }
    }
    return rootIdx.map((i) => maxs[i]!)
  }
}

/**
 * `cfg.filter` with hopeless groups removed (see file header), or the
 * original filter when dropping is not provably safe or not worth it.
 */
export function dropHopelessGroups(
  cfg: SolverConfig<string>
): Set<string>[] | undefined {
  const filter = cfg.filter
  if (!filter || filter.length <= minGroupsToDrop) return filter
  // Scan the original constraint roots before `prune`: its reaffine
  // pass rewrites reads without their accumulator, which would hide
  // an explicit non-`sum` read from `makeBounder`'s check.
  const seen = new Set<DagNode>()
  const visit = (n: DagNode): boolean => {
    if (seen.has(n)) return false
    seen.add(n)
    return hasUnsafeRead(n) || n.x.some(visit) || n.br.some(visit)
  }
  if (
    (cfg.nodes.slice(0, cfg.minimum.length) as unknown as DagNode[]).some(visit)
  )
    return filter
  const { nodes, minimum, candidates } = prune(
    cfg.nodes,
    cfg.candidates,
    'q',
    cfg.minimum,
    cfg.topN
  )
  const roots = nodes.slice(0, minimum.length) as unknown as DagNode[]
  const bound = makeBounder(roots, candidates)
  if (!bound) return filter

  const allIds = candidates.map((slot) => slot.map((c) => c.id))
  const groups = filter.map((allowed) =>
    allIds.map((ids) => ids.filter((id) => allowed.has(id)))
  )
  // A group with an empty slot after the global prune contains no
  // build at all; drop it up front instead of bounding it (an empty
  // slot's zero range could otherwise look like a finite bound).
  const alive = groups.flatMap((g, i) =>
    g.some((ids) => !ids.length) ? [] : [i]
  )
  if (!alive.length) return filter
  const bounds = new Map(alive.map((i) => [i, bound(groups[i]!)]))

  // Threshold: topN-th best distinct feasible build found greedily in
  // the highest-bound groups. Trial builds are real builds from those
  // groups; constraint-satisfying ones all count toward the threshold.
  const candById = candidates.map((cnds) => new Map(cnds.map((c) => [c.id, c])))
  const evaluate = compile(nodes, 'q', candidates.length)
  const feasible = new Map<string, number>()
  // NaN bounds (unknown, kept by the drop rule below) sort last for
  // the greedy search; this only orders the search, never drops.
  const boundKey = (i: number) => {
    const b = bounds.get(i)![0]!
    return Number.isNaN(b) ? Number.NEGATIVE_INFINITY : b
  }
  const order = [...alive].sort((a, b) =>
    boundKey(b) > boundKey(a) ? 1 : boundKey(b) < boundKey(a) ? -1 : 0
  )
  const greedyGroups = Math.min(200, Math.max(50, cfg.topN * 2))
  for (const gi of order.slice(0, greedyGroups)) {
    const cols = groups[gi]!.map((ids, s) =>
      ids.map((id) => candById[s]!.get(id)!)
    )
    if (cols.some((c) => !c.length)) continue
    const pick = cols.map((c) => c[0]!)
    const record = (trial: typeof pick) => {
      const vals = evaluate(trial)
      if (Number.isFinite(vals[0]) && minimum.every((m, i) => vals[i]! >= m))
        feasible.set(trial.map((c) => c.id).join(','), vals[0]!)
      return vals[0]!
    }
    record(pick)
    for (let pass = 0; pass < 2; pass++)
      for (let s = 0; s < cols.length; s++) {
        let best = pick[s]!
        let bestVal = Number.NEGATIVE_INFINITY
        for (const c of cols[s]!) {
          const trial = [...pick]
          trial[s] = c
          const v = record(trial)
          if (v > bestVal) {
            bestVal = v
            best = c
          }
        }
        pick[s] = best
      }
  }
  const feasVals = [...feasible.values()].sort((a, b) => b - a)
  const threshold = feasVals[cfg.topN - 1]
  if (threshold === undefined || !Number.isFinite(threshold)) return filter
  // Floating-point margin: only drop groups beaten by a clear gap.
  const margin = 1e-9 * Math.max(1, Math.abs(threshold))

  const survivors = alive
    .filter((i) => {
      const b = bounds.get(i)!
      if (b[0]! < threshold - margin) return false
      return minimum.every(
        (m, j) => j === 0 || !(b[j]! < m - 1e-9 * Math.max(1, Math.abs(m)))
      )
    })
    .map((i) => filter[i]!)
  return survivors.length ? survivors : filter
}
