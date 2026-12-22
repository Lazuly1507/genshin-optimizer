import { prod, read } from '@genshin-optimizer/pando/engine'
import type { Progress } from './common.js'
import { buildCount } from './common.js'
import { Solver } from './solver.js'
import { Worker } from './worker.js'
import type { Command, Response } from './workerHandle.js'

/**
 * In-process stand-in for the Web Worker global, mirroring
 * `workerHandle.ts` message-for-message on top of the real `Worker`
 * class, so `Solver`'s give/steal distribution runs for real.
 */
class FakeWorker {
  static instances: FakeWorker[] = []
  static failOnAdd = false

  onmessage: ((ev: { data: Response }) => void) | null = null
  computed = 0
  private worker: Worker | undefined
  private running = false
  private terminated = false

  constructor() {
    FakeWorker.instances.push(this)
  }

  terminate() {
    this.terminated = true
  }

  postMessage(cmd: Command) {
    setTimeout(() => void this.process(cmd), 0)
  }

  private emit(res: Response) {
    if (!this.terminated) this.onmessage?.({ data: res })
  }

  private async process(cmd: Command): Promise<void> {
    try {
      switch (cmd.ty) {
        case 'init':
          this.worker = new Worker(cmd)
          this.emit({
            ty: 'progress',
            idle: true,
            ...this.worker.resetProgress(),
          })
          break
        case 'config':
          this.worker!.setOptThreshold(cmd.threshold)
          break
        case 'work?': {
          const works = this.worker!.steal(cmd.maxKeep)
          if (works.length) this.emit({ ty: 'add', works })
          break
        }
        case 'add':
          if (FakeWorker.failOnAdd) throw new Error('boom')
          this.worker!.add(cmd.works)
          await this.processAllWorks()
          break
      }
    } catch (error) {
      this.emit({
        ty: 'err',
        msg: `${error}`,
        stack: error instanceof Error ? error.stack : undefined,
      })
    }
  }

  private async processAllWorks(): Promise<void> {
    if (this.running) return
    this.running = true
    const worker = this.worker!
    let idle: boolean
    do {
      await new Promise((r) => setTimeout(r))
      idle = worker.subworks.length <= 1
      const report = worker.resetProgress()
      this.computed += report.computed
      this.emit({ ty: 'progress', idle, ...report })
      worker.compute()
    } while (worker.hasWork())
    this.running = false
    const report = worker.resetProgress()
    this.computed += report.computed
    this.emit({ ty: 'progress', idle: !idle, ...report })
  }
}

beforeEach(() => {
  FakeWorker.instances = []
  FakeWorker.failOnAdd = false
  vi.stubGlobal('Worker', FakeWorker)
})
afterEach(() => vi.unstubAllGlobals())

const nodes = [prod(read({ q: 'a' }, 'sum'), read({ q: 'b' }, 'sum'))]

/** `n` candidates trading `a` against `b`, so prune keeps them all. */
const tradeoff = (prefix: string, n: number) =>
  [...Array(n)].map((_, i) => ({ id: `${prefix}${i}` as any, a: i, b: n - i }))

async function solve(
  cfg: Omit<
    ConstructorParameters<typeof Solver<string>>[0],
    'nodes' | 'minimum' | 'setProgress'
  >
) {
  let progress: Progress | undefined
  const solver = new Solver<string>({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY],
    setProgress: (p) => (progress = p),
    ...cfg,
  })
  const results = await solver.results
  return { results, progress: progress! }
}

describe.each([16, 1])('5 large groups, %i worker(s)', (numWorkers) => {
  test('completes with computed + skipped === total and correct top-N', async () => {
    // Mirrors a pinned-4pc filter: 5 groups of 1,244 builds each.
    const slot0 = [...Array(5)].map((_, i) => ({
      id: `g${i}` as any,
      a: i,
      b: 0,
    }))
    const slot1 = tradeoff('s', 1244)
    const filter = slot0.map((g) => new Set([g.id, ...slot1.map((c) => c.id)]))
    const { results, progress } = await solve({
      candidates: [slot0, slot1],
      filter,
      topN: 5,
      numWorkers,
    })
    expect(progress.total).toEqual(5 * 1244)
    expect(progress.computed + progress.skipped).toEqual(progress.total)
    expect(progress.remaining).toEqual(0)
    expect(results).toHaveLength(5)
    // Best group is g4; best slot1 split maximises (4 + i)(1244 - i).
    const best = Math.max(...slot1.map((c) => (4 + c.a) * c.b))
    expect(results[0].value).toEqual(best)
    expect(results[0].ids[0]).toEqual('g4')
  })
})

test('1 group over 4,148 builds, 1 worker: no self-steal loop', async () => {
  const slot0 = [{ id: 'only' as any, a: 0, b: 0 }]
  const slot1 = tradeoff('s', 5000)
  const { results, progress } = await solve({
    candidates: [slot0, slot1],
    filter: [new Set(['only', ...slot1.map((c) => c.id)])],
    topN: 3,
    numWorkers: 1,
  })
  expect(progress.total).toEqual(5000)
  expect(progress.computed + progress.skipped).toEqual(5000)
  expect(results).toHaveLength(3)
  expect(results[0].value).toEqual(2500 * 2500)
})

test('rainbow: 1 large group, 16 workers, still shares load', async () => {
  const candidates = [
    tradeoff('x', 260),
    tradeoff('y', 260),
    tradeoff('z', 260),
  ]
  const { results, progress } = await solve({
    candidates,
    topN: 5,
    numWorkers: 16,
  })
  expect(progress.total).toEqual(260 ** 3)
  expect(progress.computed + progress.skipped).toEqual(progress.total)
  // sum a + sum b = 780, maximised at 390 * 390
  expect(results[0].value).toEqual(390 * 390)
  const sharing = FakeWorker.instances.filter((w) => w.computed > 0)
  expect(sharing.length).toBeGreaterThan(1)
}, 30_000)

test('steal never takes the last subwork, but splits share', () => {
  const small = new Worker({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY],
    candidates: [[{ id: 'a' as any, a: 1, b: 1 }], tradeoff('s', 1244)],
    topN: 1,
  })
  small.add([
    { ids: [['a'], tradeoff('s', 1244).map((c) => c.id)], count: 1244 },
  ])
  expect(small.subworks).toHaveLength(1)
  expect(small.steal(0)).toEqual([])
  expect(small.hasWork()).toBe(true)

  const candidates = [
    tradeoff('x', 150),
    tradeoff('y', 150),
    tradeoff('z', 150),
  ]
  const rainbow = new Worker({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY],
    candidates,
    topN: 1,
  })
  const ids = candidates.map((cnds) => cnds.map((c) => c.id))
  rainbow.add([{ ids, count: buildCount(ids) }])
  // spreadSubworks split the > splitThreshold group, so stealing whole
  // subworks still shares load and always leaves work behind.
  expect(rainbow.subworks.length).toBeGreaterThan(1)
  const stolen = rainbow.steal(0)
  expect(stolen.length).toBeGreaterThan(0)
  expect(rainbow.subworks.length).toBeGreaterThanOrEqual(1)
})

test('worker error rejects instead of hanging silently', async () => {
  FakeWorker.failOnAdd = true
  const solver = new Solver<string>({
    nodes,
    minimum: [Number.NEGATIVE_INFINITY],
    candidates: [[{ id: 'a' as any, a: 1, b: 1 }], tradeoff('s', 10)],
    topN: 1,
    numWorkers: 2,
    setProgress: () => {},
  })
  const error = await solver.results.catch((e: unknown) => e)
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toContain('boom')
  expect((error as Error).message).toContain('(Worker Error)')
  // The worker-side stack survives postMessage for the UI Alert.
  expect((error as Error).stack).toContain('boom')
})
