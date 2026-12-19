import type { NumTagFree } from '@genshin-optimizer/pando/engine'
import {
  addCustomOperation,
  cmpGE,
  compile as compileDag,
  custom,
  prod,
  read,
  sum,
} from '@genshin-optimizer/pando/engine'
import type { Candidate } from './common.js'
import { compile } from './worker.js'

type ID = any

// Counts its own calls, so a test can see which builds reach the objective.
// `calc.toString` is inlined into the generated loop, hence `globalThis`.
addCustomOperation('countCalls', {
  range: ([r]) => r!,
  monotonicity: () => [{ inc: true, dec: false }],
  calc: (x) => {
    const g = globalThis as any
    g.__hotLoopCalls = (g.__hotLoopCalls ?? 0) + 1
    return x[0]!
  },
})

const a = read({ q: 'a' }, 'sum')
const b = read({ q: 'b' }, 'sum')
const c = read({ q: 'c' }, 'sum')
const shared = sum(a, b) // in both the objective and a constraint
const objective = prod(
  shared,
  sum(c, 2),
  cmpGE(a, 10, 1.5, 1) // a branch, computed as before
) as NumTagFree
const nodes = [objective, shared, c] as NumTagFree[]

/**
 * The loop as it was before hoisting/early-exit, stated directly: the
 * engine's own `compile` still sums every read over all the slots in one
 * expression and computes the whole DAG, then the old checks apply --
 * `minimum > value` rejects, so equality and `NaN` pass, and `m > value`
 * drops a build under the threshold. Candidates here are far too few for
 * the `out.length > 3000` cleanup to raise `m`.
 */
function reference(
  nodes: NumTagFree[],
  minimum: number[],
  candidates: Candidate[][],
  m: number
) {
  const evaluate = compileDag(nodes, 'q', candidates.length)
  let failed = 0
  const results: { ids: unknown[]; value: number }[] = []
  const walk = (slot: number, pick: Candidate[]) => {
    if (slot === candidates.length) {
      const values = evaluate(pick as Record<string, number>[])
      if (minimum.some((min, i) => !!i && min > values[i]!)) failed++
      else if (!(m > values[0]!))
        results.push({ ids: pick.map((c) => c.id), value: values[0]! })
      return
    }
    for (const cnd of candidates[slot]!) walk(slot + 1, [...pick, cnd])
  }
  walk(0, [])
  return { failed, results }
}

function expectIdentical(
  got: ReturnType<ReturnType<typeof compile>>,
  want: ReturnType<typeof reference>
) {
  expect(got.failed).toBe(want.failed)
  expect(got.results.map((r) => r.ids)).toEqual(want.results.map((r) => r.ids))
  // bit for bit, not close: Object.is tells -0 from +0 and accepts NaN
  got.results.forEach((r, i) =>
    expect(Object.is(r.value, want.results[i]!.value)).toBe(true)
  )
}

/** Deterministic candidates: missing keys, -0, and magnitudes far enough
 * apart that any reordering of the additions would show in the last bits. */
function awkwardCandidates(): Candidate[][] {
  let s = 0x12345678
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return (s >>> 0) / 4294967296
  }
  const pool = [
    0,
    -0,
    1,
    -1,
    0.1,
    1e16,
    -1e16,
    1e-9,
    123456.789,
    46.6,
    2 ** 53,
    -(2 ** 53),
  ]
  return [...Array(6)].map((_, slot) =>
    [...Array(slot < 4 ? 4 : 3)].map((_, i) => {
      // 2304 builds: under the cleanup threshold
      const cnd: Record<string, any> = { id: `s${slot}-${i}` as ID }
      for (const k of ['a', 'b', 'c'])
        if (rnd() > 0.25) cnd[k] = pool[Math.floor(rnd() * pool.length)]
      return cnd as Candidate
    })
  )
}

test('hoisted reads and early exit are bit-identical to the old loop', () => {
  const candidates = awkwardCandidates()
  for (const minimum of [
    [Number.NEGATIVE_INFINITY],
    [Number.NEGATIVE_INFINITY, 0],
    [Number.NEGATIVE_INFINITY, -1e15, 0.1],
    [Number.NEGATIVE_INFINITY, 1e16, Number.NEGATIVE_INFINITY],
  ]) {
    const used = nodes.slice(0, Math.max(minimum.length, 1))
    const f = compile(used, minimum, 5, 'q', 6)
    for (const m of [Number.NEGATIVE_INFINITY, 0, 1e18])
      expectIdentical(f(candidates, m), reference(used, minimum, candidates, m))
  }
})

test('constraint boundary, NaN and missing stats keep the old semantics', () => {
  // objective = a + b, constraint a + b >= 10 (the very same node)
  const f = compile(
    [shared, shared] as NumTagFree[],
    [Number.NEGATIVE_INFINITY, 10],
    5,
    'q',
    6
  )
  const slot = (id: string, vals: Record<string, number>) => [
    { id: id as ID, ...vals },
  ]
  const empty = [...Array(5)].map((_, i) => slot(`e${i}`, {}))
  const run = (vals: Record<string, number>) =>
    f([slot('w', vals), ...empty], Number.NEGATIVE_INFINITY)

  expect(run({ a: 6, b: 4 })).toEqual({
    failed: 0, // exactly the minimum passes
    results: [{ ids: ['w', 'e0', 'e1', 'e2', 'e3', 'e4'], value: 10 }],
  })
  expect(run({ a: 6, b: 3.999999999999 })).toEqual({ failed: 1, results: [] })
  // `??0` is only null/undefined: NaN propagates, and `10 > NaN` is false,
  // so a NaN constraint passed before and still passes
  const nan = run({ a: Number.NaN, b: 1 })
  expect(nan.failed).toBe(0)
  expect(nan.results).toHaveLength(1)
  expect(nan.results[0]!.value).toBeNaN()
  // a stat missing from all six slots reads as 0
  expect(run({})).toEqual({ failed: 1, results: [] })
  const zero = compile(
    [a] as NumTagFree[],
    [Number.NEGATIVE_INFINITY],
    5,
    'q',
    6
  )(
    [...Array(6)].map((_, i) => slot(`z${i}`, i ? {} : { a: -0 })),
    Number.NEGATIVE_INFINITY
  )
  expect(Object.is(zero.results[0]!.value, 0)).toBe(true) // trailing +0
})

test('a rejected build never reaches the objective', () => {
  const counted = custom('countCalls', prod(shared, c)) as NumTagFree
  const f = compile(
    [counted, a] as NumTagFree[],
    [Number.NEGATIVE_INFINITY, 10],
    5,
    'q',
    6
  )
  const candidates = [
    [...Array(10)].map((_, i) => ({ id: `w${i}` as ID, a: i, b: 1, c: 2 })),
    ...[...Array(5)].map((_, i) => [
      { id: `x${i}a` as ID, a: 1 },
      { id: `x${i}b` as ID, a: 0 },
    ]),
  ] as Candidate[][]
  ;(globalThis as any).__hotLoopCalls = 0
  const { failed, results } = f(candidates, Number.NEGATIVE_INFINITY)
  const total = 10 * 2 ** 5
  expect(failed).toBeGreaterThan(0)
  expect(results).toHaveLength(total - failed)
  // the objective ran once per passing build, not once per build
  expect((globalThis as any).__hotLoopCalls).toBe(total - failed)
})

test('hot loops are cached by body, thresholds stay parameters', () => {
  const candidates = awkwardCandidates()
  const f = compile(nodes, [Number.NEGATIVE_INFINITY, 0, 0.1], 5, 'q', 6)
  // the objective threshold is a parameter, not part of the body: a raised
  // minimum[0] must hit the cache and still be honoured when passed in
  expect(compile(nodes, [1e18, 0, 0.1], 5, 'q', 6)).toBe(f)
  expect(f(candidates, 1e40).results).toEqual([])
  expect(
    f(candidates, Number.NEGATIVE_INFINITY).results.length
  ).toBeGreaterThan(0)
  // anything the body embeds is a different loop
  expect(
    compile(nodes, [Number.NEGATIVE_INFINITY, 1, 0.1], 5, 'q', 6)
  ).not.toBe(f)
  expect(
    compile(nodes, [Number.NEGATIVE_INFINITY, 0, 0.1], 10, 'q', 6)
  ).not.toBe(f)
  expect(
    compile(nodes, [Number.NEGATIVE_INFINITY, 0, 0.1], 5, 'q', 5)
  ).not.toBe(f)
  // a cached loop serves other candidates, capturing nothing of the first
  const other = awkwardCandidates().map((cnds) =>
    cnds.map((cnd) => ({ ...cnd, id: `o-${cnd.id}` as ID, a: 3 }))
  )
  expectIdentical(
    f(other, Number.NEGATIVE_INFINITY),
    reference(
      nodes,
      [Number.NEGATIVE_INFINITY, 0, 0.1],
      other,
      Number.NEGATIVE_INFINITY
    )
  )
  // and the cache is bounded: flooding it evicts the least recent body
  for (let i = 0; i < 200; i++)
    compile(nodes, [Number.NEGATIVE_INFINITY, 1000 + i, 0.1], 5, 'q', 6)
  expect(
    compile(nodes, [Number.NEGATIVE_INFINITY, 0, 0.1], 5, 'q', 6)
  ).not.toBe(f)
})
