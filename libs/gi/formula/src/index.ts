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

export function genshinCalculatorWithValues(extras: TagMapEntries<number>) {
  return genshinCalculatorWithEntries(
    extras.map(({ tag, value }) => ({ tag, value: constant(value) }))
  )
}
export function genshinCalculatorWithEntries(
  extras: TagMapEntries<AnyNode | ReRead>
) {
  const extraEntries = compileTagMapValues(keys, extras)
  return new Calculator(keys, values, extraEntries)
}

/** Create a Tag Map that allows looking up a value using a tag. */
export function createTagMap<V>(entries: Array<{ tag: Tag; value: V }>) {
  return new TagMapSubset(keys, compileTagMapValues(keys, entries))
}
