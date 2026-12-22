import type {
  Command,
  Response,
} from '@genshin-optimizer/game-opt/solver/workerHandle'
import { custom, read } from '@genshin-optimizer/pando/engine'

/**
 * The optimizer worker runs in a fresh realm: importing the main-thread
 * formula package (which registers `custom('res')` there) registers
 * nothing in the worker, whose `customOps` registry starts empty. This
 * spec therefore imports only the GI worker entry -- never
 * `@genshin-optimizer/gi/formula` -- after `vi.resetModules()`, and
 * feeds it the detached DMG-shaped node the optimizer sends when enemy
 * RES varies with the candidates (e.g. Zhongli's HP-scaling beta
 * resonance shred, or a VV/Deepwood set-count shred): `custom('res',
 * read)` surviving the main-thread global prune. A constant RES folds
 * to a constant before the worker and never crashed, which is why HP
 * objectives and many DMG generates worked while this shape died in
 * the worker's first range pass reading `.range` of `undefined`.
 */
test('GI worker realm registers custom(res) and preserves error stacks', async () => {
  const responses: Response[] = []
  vi.stubGlobal('postMessage', (res: Response) => responses.push(res))
  // A DedicatedWorkerGlobalScope already has an `onmessage` property;
  // Node's global does not, and strict-mode assignment would throw.
  vi.stubGlobal('onmessage', null)
  vi.resetModules()
  await import('./optimizeWorker')
  const handler = globalThis.onmessage as (ev: {
    data: Command
  }) => Promise<void>
  expect(handler).toBeTypeOf('function')

  const settled = () =>
    responses.reduce(
      (n, r) => n + (r.ty === 'progress' ? r.computed + r.skipped : 0),
      0
    )
  const waitSettled = async (total: number) => {
    const deadline = Date.now() + 5000
    while (
      !responses.some((r) => r.ty === 'err') &&
      settled() < total &&
      Date.now() < deadline
    )
      await new Promise((r) => setTimeout(r, 5))
    expect(responses.filter((r) => r.ty === 'err')).toEqual([])
    expect(settled()).toEqual(total)
  }

  const candidates = [
    [
      { id: 'plain' as any, res: 0 },
      { id: 'shred' as any, res: -0.2 },
    ],
    [{ id: 'only' as any, res: 0 }],
  ]
  await handler({
    data: {
      ty: 'init',
      nodes: [custom('res', read({ q: 'res' }, 'sum'))],
      minimum: [Number.NEGATIVE_INFINITY],
      candidates,
      topN: 2,
    },
  })

  // One group: `add` -> `spreadSubworks` -> `splitSubwork` -> `prune`
  // ranges the custom node (the 16-thread shape, one group per worker).
  await handler({
    data: {
      ty: 'add',
      works: [{ ids: [['plain', 'shred'], ['only']], count: 2 }],
    },
  })
  await waitSettled(2)

  // Two groups at once: `add` bounds each group with
  // `constraintMaxima` before pruning (the 1-thread shape).
  await handler({
    data: {
      ty: 'add',
      works: [
        { ids: [['plain'], ['only']], count: 1 },
        { ids: [['shred'], ['only']], count: 1 },
      ],
    },
  })
  await waitSettled(4)

  const builds = responses.flatMap((r) => (r.ty === 'progress' ? r.builds : []))
  // res(-0.2) = 1 - 0.5 * -0.2 = 1.1 beats res(0) = 1
  expect(Math.max(...builds.map((b) => b.value))).toBeCloseTo(1.1, 12)

  // A second init throws inside the worker; the error response must
  // carry the stack, not just `${error}`, so the UI Alert can show it.
  responses.length = 0
  await handler({
    data: { ty: 'init', nodes: [], minimum: [], candidates: [], topN: 1 },
  })
  const err = responses.find((r) => r.ty === 'err')
  expect(err).toBeDefined()
  if (err?.ty === 'err') {
    expect(err.msg).toContain('already initialized')
    expect(err.stack).toContain('already initialized')
  }
  vi.unstubAllGlobals()
})
