import { prod, read, sum } from '@genshin-optimizer/pando/engine'
import type { Progress } from './common.js'
import { buildCount } from './common.js'
import { Worker } from './worker.js'

type ID = any

test('Worker', () => {
  const readA = read({ q: 'a' }, 'sum')
  const readB = read({ q: 'b' }, 'sum')
  const nodes = [prod(readA, sum(readB, 2))]
  const candidates = [...Array(7)].map((_) => [
    ...[...Array(10)].map((_, i) => ({ id: `t${i}` as ID, a: i, b: 10 - i })),
    ...[...Array(9)].map((_, i) => ({ id: `b${i}` as ID, a: i, b: 9 - i })),
  ])
  const ids = candidates.map((cnds) => cnds.map((c) => c.id))
  const worker = new Worker({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY],
    candidates,
    topN: 1,
  })

  worker.add([{ ids, count: buildCount(ids) }])
  expect(total(worker.progress)).toEqual(buildCount(ids))

  const report = worker.resetProgress()
  expect(report.computed).toEqual(0) // compute during `worker.compute` only
  let totalProgress = report.skipped
  let rem = report.remaining

  while (worker.hasWork()) {
    worker.compute()

    const report = worker.resetProgress()
    expect(total(report)).toEqual(rem)
    totalProgress += report.computed + report.skipped
    rem = report.remaining
  }

  const { builds } = worker.resetProgress()
  expect(totalProgress).toEqual(buildCount(ids))
  expect(builds.length).toEqual(1)
  expect(builds[0].ids).toHaveLength(7)
  expect(builds[0].value).toEqual(36 * 36)
})

function total(progress: Progress): number {
  return progress.computed + progress.skipped + progress.remaining
}

test('groups are bounded, ordered, and skipped only when hopeless', () => {
  const nodes = [read({ q: 'a' }, 'sum'), read({ q: 'b' }, 'sum')]
  const candidates = [
    [
      { id: 'low' as ID, a: 1, b: 10 },
      { id: 'mid' as ID, a: 9, b: 10 },
      { id: 'hi' as ID, a: 10, b: 10 },
      { id: 'tie' as ID, a: 10, b: 10 },
      { id: 'bad' as ID, a: 20, b: 0 }, // best objective, fails b >= 5
    ],
  ]
  const worker = new Worker({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY, 5],
    candidates,
    topN: 2,
  })
  // one group per candidate, worst first on purpose
  worker.add(
    ['low', 'mid', 'hi', 'tie', 'bad'].map((id) => ({
      ids: [[id]],
      count: 1,
    }))
  )
  let computed = 0
  let skipped = 0
  let builds: { ids: unknown[]; value: number }[] = []
  while (worker.hasWork()) {
    const r = worker.resetProgress() // as in workerHandle
    computed += r.computed
    skipped += r.skipped
    worker.compute()
  }
  const r = worker.resetProgress()
  computed += r.computed
  skipped += r.skipped
  builds = r.builds
  // the tie at the threshold survives, the constraint failure does not
  expect(builds.map((b) => b.value)).toEqual([10, 10])
  expect(new Set(builds.flatMap((b) => b.ids))).toEqual(new Set(['hi', 'tie']))
  // 'bad' is emptied by the pre-check and 'low' by its stored bound once
  // the threshold rose, so only hi/tie/mid reach the hot loop
  expect(computed).toEqual(3)
  expect(skipped).toEqual(2)
})
