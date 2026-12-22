import type {
  AnyNode,
  ReRead,
  TagMapEntries,
} from '@genshin-optimizer/pando/engine'
import {
  compileTagMapValues,
  constant,
  TagMapSubset,
} from '@genshin-optimizer/pando/engine'
import { Calculator } from './calculator'
import { keys, values } from './data'
import type { Tag } from './data/util'
// Registers `custom('res')` in this realm; the optimizer worker entry
// imports the same leaf module for its own realm (see resCustomOp.ts).
import './resCustomOp'

export * from './betaCalculationAudit'
export { Calculator } from './calculator'
export * from './conditionalUtil'
export type {
  PhysicalResTicks,
  ResonanceTicks,
} from './data/common/conds'
export {
  beta7350Entry,
  physicalResEntries,
  polestarStacksEntry,
  resonanceEntries,
} from './data/common/conds'
export * from './data/util'
export * from './formulaCatalog'
export * from './formulaCatalogBuild'
export * from './formulaRef'
export * from './formulaText'
export * from './meta'
export * from './optTarget'
export * from './util'
export * from './weaponCandidate'

export function genshinCalculatorWithValues(extras: TagMapEntries<number>) {
  return genshinCalculatorWithEntries(
    extras.map(({ tag, value }) => ({ tag, value: constant(value) }))
  )
}
export function genshinCalculatorWithEntries(
  extras: TagMapEntries<AnyNode | ReRead>
) {
  const extraEntries = compileTagMapValues(keys, extras)
  const calc = new Calculator(keys, values, extraEntries)
  // Own property so `withTag` clones (Object.assign) carry it along.
  ;(calc as any).__extraEntries = extras
  return calc
}

/** Derived calc with additional entries on top of `calc`'s own extras.
 * Used by the optimizer to inject candidate-weapon entries for exactly
 * the candidate keys, leaving the display calc untouched. `calc` may be
 * a `withTag` clone: clones copy the extras property via Object.assign. */
export function calculatorWithExtraEntries(
  calc: Calculator,
  extras: TagMapEntries<AnyNode | ReRead>
): Calculator {
  if (!extras.length) return calc
  const base = (calc as any).__extraEntries as
    | TagMapEntries<AnyNode | ReRead>
    | undefined
  if (!base)
    throw new Error(
      'calculatorWithExtraEntries: calc was not built by genshinCalculatorWithEntries'
    )
  const derived = genshinCalculatorWithEntries([...base, ...extras])
  // Preserve the input calc's default tag (e.g. { src: '0' } from a
  // withTag clone); it lives on cache.tag in the engine.
  const defaultTag = (calc as any).cache?.tag as Record<string, unknown> | undefined
  return defaultTag && Object.keys(defaultTag).length
    ? derived.withTag(defaultTag as never)
    : derived
}

/** Create a Tag Map that allows looking up a value using a tag. */
export function createTagMap<V>(entries: Array<{ tag: Tag; value: V }>) {
  return new TagMapSubset(keys, compileTagMapValues(keys, entries))
}
