import { addCustomOperation } from '@genshin-optimizer/pando/engine'

/**
 * The one production custom operation: enemy RES multiplier
 * (`custom('res', preRes)` in `data/common/dmg.ts`).
 *
 * This leaf module is the single source for its range/monotonicity/calc
 * and must be imported once per realm that ranges or compiles a DAG
 * containing it: `gi/formula`'s index imports it for the main thread,
 * and the GI optimizer worker entry imports it for the worker realm,
 * whose `customOps` registry starts empty (registrations do not cross
 * `postMessage`; only the node, carrying `ex: 'res'`, does). Importing
 * the formula index into the worker instead would pull all of `./data`
 * into the worker bundle, so keep this file free of data imports.
 */
const res = (args: (number | string)[]): number => {
  const x = args[0] as number
  if (x >= 0.75) return 1 / (1 + 4 * x)
  if (x >= 0) return 1 - x
  return 1 - 0.5 * x
}
addCustomOperation('res', {
  range: ([r]) => ({ min: res([r.max]), max: res([r.min]) }),
  monotonicity: (_) => [{ inc: false, dec: true }],
  calc: res,
})
