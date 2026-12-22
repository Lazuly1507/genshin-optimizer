import type { BaseRead, NumTagFree } from '@genshin-optimizer/pando/engine'
import {
  constraintMaxima,
  executionStr,
  traverse,
} from '@genshin-optimizer/pando/engine'
import type { BuildResult, Candidate, Progress, Work } from './common.js'
import { splitThreshold } from './common.js'
import { splitSubwork } from './split.js'

const cleanThreshold = 3000 // clean results if there are more results than this

export interface WorkerConfig {
  nodes: NumTagFree[]
  minimum: number[]
  candidates: Candidate[][]
  topN: number
}

export type Subwork = {
  nodes: NumTagFree[]
  minimum: number[]
  candidates: Candidate[][]
  count: number
  /** Upper bound per constraint of `nodes`/`minimum`, if computed */
  maxima?: number[] | undefined
}

export class Worker {
  nodes: NumTagFree[]
  minimum: number[]
  candidates: Map<Candidate['id'], Candidate>[]
  topN: number

  subworks: Subwork[] = []
  builds: BuildResult[] = []

  progress: Progress = {
    computed: 0,
    failed: 0,
    skipped: 0,
    remaining: 0,
    total: 0,
  }

  constructor(cfg: WorkerConfig) {
    this.nodes = cfg.nodes
    this.minimum = cfg.minimum
    this.candidates = cfg.candidates.map(
      (cnds) => new Map(cnds.map((c) => [c.id, c]))
    )
    this.topN = cfg.topN
  }

  add(works: Work[]): void {
    const { subworks, progress, candidates } = this
    works.forEach((w) => (progress.remaining += w.count))
    const added = works.map(
      ({ ids, count, maxima }): Subwork => ({
        nodes: this.nodes,
        minimum: this.minimum,
        candidates: ids.map((ids, slot) =>
          ids.map((id) => candidates[slot].get(id)!)
        ),
        count,
        maxima,
      })
    )
    if (added.length > 1) {
      // Most promising group first: one interval-range pass per group (no
      // fixpoint), done here so each worker bounds only its own share.
      // Solving high-bound groups first raises the top-N threshold early,
      // which is what lets the pre-check in `prune`/`splitSubwork` discard
      // the rest cheaply; the stored `maxima` are reused there. A single
      // work (e.g. rainbow) gains nothing and is left alone. Subworks are
      // popped from the back, so sort ascending by objective bound; a `NaN`
      // bound bounds nothing, so treat it as infinite. The sort is stable,
      // keeping the original order among equal bounds.
      for (const w of added)
        w.maxima ??= constraintMaxima(
          w.nodes,
          w.candidates,
          'q',
          w.minimum.length
        )
      const bound = (w: Subwork) => {
        const m = w.maxima![0]!
        return Number.isNaN(m) ? Number.POSITIVE_INFINITY : m
      }
      added.sort((a, b) => bound(a) - bound(b) || 0) // NaN if both infinite
    }
    subworks.unshift(...added)
    if (subworks.length === works.length) this.spreadSubworks()
  }

  steal(maxKeep: number): Work[] {
    const { subworks, progress } = this
    // Never steal the last subwork: `steal` moves whole subworks (the
    // splitting lives in `spreadSubworks`, for counts over
    // `splitThreshold`), so taking the only one just hands the same work
    // back to the solver and can ping-pong it between idle workers
    // without any of them reaching `compute`. A large rainbow group is
    // unaffected: `spreadSubworks` has already split it into many
    // subworks, and only the final <= `splitThreshold` tail stays put.
    if (subworks.length <= 1) return []
    maxKeep = Math.floor(Math.max(maxKeep, splitThreshold))
    let quota = progress.remaining - maxKeep // steal a little more than this
    if (quota <= 0) return []

    const stealLen = subworks.findIndex((w) => (quota -= w.count) <= 0) + 1
    const stealing = subworks.splice(0, stealLen || subworks.length)
    progress.remaining = maxKeep + quota
    return stealing.map(({ candidates, count, maxima }) => ({
      ids: candidates.map((cnds) => cnds.map((c) => c.id)),
      count,
      maxima,
    }))
  }

  hasWork(): boolean {
    return !!this.subworks.length
  }

  compute(): void {
    const subwork = this.subworks.pop()
    if (!subwork) return
    this.spreadSubworks()

    const { progress, topN } = this
    const { nodes, minimum, candidates, count } = subwork
    const f = compile(nodes, minimum, topN, 'q', candidates.length)
    const { failed, results } = f(candidates, this.minimum[0])
    progress.computed += count
    progress.failed += failed
    progress.remaining -= count
    this.builds.push(...results)
  }

  setOptThreshold(threshold: number): void {
    this.minimum[0] = threshold
    this.builds = this.builds.filter((b) => b.value >= threshold)
  }

  resetProgress(): { builds: BuildResult[] } & Progress {
    const { progress, topN, builds, minimum } = this
    builds.sort((a, b) => b.value - a.value).splice(topN)
    if (builds.length === topN) minimum[0] = builds[topN - 1].value

    const out = { builds: [...builds], ...progress }
    progress.computed = 0
    progress.failed = 0
    progress.skipped = 0
    return out
  }

  /** Ensure the last subwork is smaller than `splitThreshold` */
  spreadSubworks(): void {
    const { subworks, minimum } = this
    while (subworks.length) {
      const subwork = subworks.pop()!
      subwork.minimum[0] = minimum[0] // in case the threshold was updated
      const splitted = splitSubwork(subwork, this)
      if (Array.isArray(splitted)) subworks.push(...splitted)
      else {
        subworks.push(splitted)
        return
      }
    }
  }
}

type HotLoop = (
  candidates: Candidate[][],
  m0: number
) => { failed: number; results: BuildResult[] }

/**
 * Compiled hot loops by code body, least recently used first. Every
 * subwork used to get a fresh `new Function`, so the JIT re-optimized the
 * same loop from scratch each time (and a subwork is at most
 * `splitThreshold` builds, so it may never reach the top tier). The body
 * embeds everything the loop depends on -- the pruned DAG with its
 * constants, the constraint minima, `topN`, the slot count -- while the
 * candidates and the objective threshold stay parameters, so an identical
 * body is an identical loop and nothing stale can be captured. Bodies
 * differ when `prune` folds different constants (e.g. set counts fixed
 * within a group), hence the cap: a worker lives for one Generate, and
 * even a billion-build constrained problem measured 141 distinct bodies
 * over 924 subworks, so the hot ones stay resident.
 */
const hotLoopCache = new Map<string, HotLoop>()
const hotLoopCacheCap = 128

export function compile(
  nodes: NumTagFree[],
  minimum: number[],
  topN: number,
  dynTagCat: string,
  slotCount: number
): HotLoop {
  const slotIds = [...new Array(slotCount)].map((_, i) => i)
  const cnds = slotIds.map((i) => `cnds${i}`) // cnds0, cnds1, ..
  const cs = slotIds.map((i) => `c${i}`) // c0, c1, ..

  // A read is the sum of one key over the slots, and only the innermost
  // slot changes per build: accumulate each key loop by loop
  // (`p{i}_{j}` = sum of key `j` over slots `0..i`) instead of redoing
  // all the lookups and additions for every build. The additions keep
  // their exact left-to-right order, `??0` and trailing `+0` included,
  // so every read is bit-identical to the un-hoisted sum (`NaN` still
  // propagates, `-0` still ends up `+0`). The last slot stays inline in
  // the DAG, so a key only the objective needs is not even added for a
  // build a constraint rejects. `prune`'s reaffine has already folded
  // affine combinations into single dense candidate keys, so these keys
  // are the whole per-build input.
  const keys: string[] = []
  if (slotCount > 1)
    traverse(nodes, (n, visit) => {
      n.x.forEach(visit)
      n.br.forEach(visit)
      if (n.op === 'read' && !keys.includes(n.tag[dynTagCat]!))
        keys.push(n.tag[dynTagCat]!)
    })
  const readStr = ({ tag }: BaseRead) => {
    const key = tag[dynTagCat]
    if (slotCount < 2)
      return `+(${cs.map((c) => `(${c}['${key}']??0)`).join('+')}+0)`
    const j = keys.indexOf(key!)
    return `+(p${slotCount - 2}_${j}+(${cs[slotCount - 1]}['${key}']??0)+0)`
  }

  // Constraints first, objective only for the builds that pass: most
  // builds of a constrained problem fail a constraint, and the objective
  // DAG is the expensive part. The check is the old one verbatim -- a
  // build equal to a minimum passes, a `NaN` constraint passes too
  // (`m > NaN` is false) -- and rejected builds never reached `out`, so
  // the threshold raising and the traversal order are untouched. Nodes
  // shared between a constraint and the objective are computed once, in
  // the constraint phase.
  const names = new Map<NumTagFree, string>()
  const phases: string[] = []
  if (minimum.length > 1) {
    phases.push(
      `const ${executionStr(nodes.slice(1, minimum.length), 'x', readStr, names).str}`
    )
    const constraints = minimum.map(
      (m, i) => !!i && `${m}>${names.get(nodes[i]!)}`
    ) // exclude opt threshold
    phases.push(`if(${constraints.join('||')}){failed+=1;continue}`)
  }
  const rest = executionStr(
    [nodes[0]!, ...nodes.slice(minimum.length)],
    'x',
    readStr,
    names
  ).str
  if (rest) phases.push(`const ${rest}`)

  const ids = cs.map((c) => `${c}['id']`)
  const lenCheck = `if(${cleanThreshold}<out.length){
  out.sort((a,b)=>b.value-a.value).splice(${topN})
  m=out[${topN - 1}].value
}`
  const partials = (i: number) =>
    i >= slotCount - 1 || !keys.length
      ? ''
      : `const ${keys
          .map(
            (k, j) =>
              `p${i}_${j}=${i ? `p${i - 1}_${j}+` : ''}(${cs[i]}['${k}']??0)`
          )
          .join(',')};`
  const forEachO = slotIds.map(
    (i) => `for(const ${cs[i]} of ${cnds[i]}){${partials(i)}`
  )
  const forEachC = slotIds.map((i) => (i === 1 ? `}${lenCheck}` : '}'))
  const body = `'use strict';
const[${cnds}]=candidates,out=[];let failed=0
${forEachO.join('')}
  ${phases.join('\n  ')}
  if(m>${names.get(nodes[0]!)})continue
  out.push({ids:[${ids}],value:${names.get(nodes[0]!)}})
${forEachC.join('')}
return{failed,results:out}`

  const cached = hotLoopCache.get(body)
  if (cached) {
    hotLoopCache.delete(body) // refresh recency
    hotLoopCache.set(body, cached)
    return cached
  }
  const f = new Function('candidates', 'm', body) as HotLoop
  hotLoopCache.set(body, f)
  if (hotLoopCache.size > hotLoopCacheCap)
    hotLoopCache.delete(hotLoopCache.keys().next().value!)
  return f
}
