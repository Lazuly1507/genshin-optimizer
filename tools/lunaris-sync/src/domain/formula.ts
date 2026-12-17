export type ValueUnit = 'flat' | 'percent' | 'scalar'

export interface FormulaContext {
  readonly stats: Readonly<Record<string, number>>
  readonly flags: Readonly<Record<string, boolean>>
}

export interface FormulaTraceNode {
  readonly nodeId: string
  readonly kind: string
  readonly unit: ValueUnit
  readonly value: number
  readonly detail?: string
  readonly children: readonly FormulaTraceNode[]
}

export interface EvaluationResult {
  readonly value: number
  readonly unit: ValueUnit
  readonly trace: FormulaTraceNode
}

/** Error thrown when a formula node cannot be evaluated due to missing input or unit mismatch. */
export class FormulaEvaluationError extends Error {
  readonly nodeId: string

  constructor(nodeId: string, message: string) {
    super(`[${nodeId}] ${message}`)
    this.name = 'FormulaEvaluationError'
    this.nodeId = nodeId
  }
}

/** Polymorphic formula expression node returning both value and evaluation trace. */
export abstract class Formula {
  readonly nodeId: string
  readonly unit: ValueUnit

  constructor(nodeId: string, unit: ValueUnit) {
    this.nodeId = nodeId
    this.unit = unit
  }

  abstract evaluate(context: FormulaContext): EvaluationResult
}

export class Constant extends Formula {
  readonly value: number

  constructor(nodeId: string, value: number, unit: ValueUnit = 'scalar') {
    super(nodeId, unit)
    if (!Number.isFinite(value)) {
      throw new FormulaEvaluationError(nodeId, `Non-finite constant: ${value}`)
    }
    this.value = value
  }

  evaluate(): EvaluationResult {
    return {
      value: this.value,
      unit: this.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'Constant',
        unit: this.unit,
        value: this.value,
        children: [],
      },
    }
  }
}

export class ReadStat extends Formula {
  readonly statKey: string

  constructor(nodeId: string, statKey: string, unit: ValueUnit = 'flat') {
    super(nodeId, unit)
    this.statKey = statKey
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const raw = context.stats[this.statKey]
    if (raw === undefined || !Number.isFinite(raw)) {
      throw new FormulaEvaluationError(
        this.nodeId,
        `Missing required stat "${this.statKey}"`
      )
    }
    return {
      value: raw,
      unit: this.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'ReadStat',
        unit: this.unit,
        value: raw,
        detail: this.statKey,
        children: [],
      },
    }
  }
}

export interface DynamicCapSpec {
  readonly stat: string
  readonly multiplier: number
}

export interface ScaleFromStatOptions {
  readonly step?: number
  readonly threshold?: number
  readonly dynamicCap?: DynamicCapSpec | null
  readonly outputUnit?: ValueUnit
}

export class ScaleFromStat extends Formula {
  readonly statKey: string
  readonly ratio: number
  readonly ratioUnit: 'percent' | 'scalar'
  readonly step: number
  readonly threshold: number

  constructor(
    nodeId: string,
    statKey: string,
    ratio: number,
    ratioUnit: 'percent' | 'scalar' = 'percent',
    options: ScaleFromStatOptions = {}
  ) {
    super(nodeId, options.outputUnit ?? 'flat')
    this.statKey = statKey
    this.ratio = ratio
    this.ratioUnit = ratioUnit
    this.step = options.step ?? 1
    this.threshold = options.threshold ?? 0
    if (!Number.isFinite(this.step) || this.step <= 0) {
      throw new FormulaEvaluationError(nodeId, `Invalid step: ${this.step}`)
    }
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const statVal = context.stats[this.statKey]
    if (statVal === undefined || !Number.isFinite(statVal)) {
      throw new FormulaEvaluationError(
        this.nodeId,
        `Missing required stat "${this.statKey}"`
      )
    }
    const effective = Math.max(0, statVal - this.threshold) / this.step
    const factor = this.ratioUnit === 'percent' ? this.ratio / 100 : this.ratio
    const value =
      this.unit === 'percent' ? effective * this.ratio : effective * factor
    return {
      value,
      unit: this.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'ScaleFromStat',
        unit: this.unit,
        value,
        detail: `max(0, ${this.statKey} - ${this.threshold}) / ${this.step} * ${this.ratio}${this.ratioUnit === 'percent' ? '%' : ''}`,
        children: [],
      },
    }
  }
}

export class Add extends Formula {
  readonly operands: readonly Formula[]

  constructor(nodeId: string, operands: readonly Formula[], unit?: ValueUnit) {
    if (operands.length === 0) {
      throw new FormulaEvaluationError(nodeId, 'Add requires at least one operand')
    }
    const resolvedUnit = unit ?? operands[0].unit
    super(nodeId, resolvedUnit)
    this.operands = operands
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const children: FormulaTraceNode[] = []
    let sum = 0
    for (const op of this.operands) {
      const res = op.evaluate(context)
      if (res.unit !== this.unit) {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Unit mismatch: cannot add ${res.unit} (${op.nodeId}) into ${this.unit}`
        )
      }
      sum += res.value
      children.push(res.trace)
    }
    return {
      value: sum,
      unit: this.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'Add',
        unit: this.unit,
        value: sum,
        children,
      },
    }
  }
}

export class Multiply extends Formula {
  readonly operands: readonly Formula[]

  constructor(
    nodeId: string,
    operands: readonly Formula[],
    unit: ValueUnit = 'flat'
  ) {
    if (operands.length === 0) {
      throw new FormulaEvaluationError(
        nodeId,
        'Multiply requires at least one operand'
      )
    }
    super(nodeId, unit)
    this.operands = operands
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const children: FormulaTraceNode[] = []
    let product = 1
    for (const op of this.operands) {
      const res = op.evaluate(context)
      product *= res.value
      children.push(res.trace)
    }
    return {
      value: product,
      unit: this.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'Multiply',
        unit: this.unit,
        value: product,
        children,
      },
    }
  }
}

export class Cap extends Formula {
  readonly inner: Formula
  readonly minFormula?: Formula
  readonly maxFormula?: Formula

  constructor(
    nodeId: string,
    inner: Formula,
    bounds: { readonly min?: Formula; readonly max?: Formula }
  ) {
    super(nodeId, inner.unit)
    this.inner = inner
    this.minFormula = bounds.min
    this.maxFormula = bounds.max
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const innerRes = this.inner.evaluate(context)
    const children: FormulaTraceNode[] = [innerRes.trace]
    let value = innerRes.value

    if (this.minFormula) {
      const minRes = this.minFormula.evaluate(context)
      if (minRes.unit !== innerRes.unit) {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Cap min unit mismatch: expected ${innerRes.unit}, got ${minRes.unit}`
        )
      }
      children.push(minRes.trace)
      value = Math.max(value, minRes.value)
    }

    if (this.maxFormula) {
      const maxRes = this.maxFormula.evaluate(context)
      if (maxRes.unit !== innerRes.unit) {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Cap max unit mismatch: expected ${innerRes.unit}, got ${maxRes.unit}`
        )
      }
      children.push(maxRes.trace)
      value = Math.min(value, maxRes.value)
    }

    return {
      value,
      unit: innerRes.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'Cap',
        unit: innerRes.unit,
        value,
        children,
      },
    }
  }
}

export class Conditional extends Formula {
  readonly predicate: (context: FormulaContext) => boolean
  readonly whenTrue: Formula
  readonly whenFalse: Formula

  constructor(
    nodeId: string,
    predicate: (context: FormulaContext) => boolean,
    whenTrue: Formula,
    whenFalse: Formula
  ) {
    if (whenTrue.unit !== whenFalse.unit) {
      throw new FormulaEvaluationError(
        nodeId,
        `Conditional branch unit mismatch: ${whenTrue.unit} vs ${whenFalse.unit}`
      )
    }
    super(nodeId, whenTrue.unit)
    this.predicate = predicate
    this.whenTrue = whenTrue
    this.whenFalse = whenFalse
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const taken = this.predicate(context)
    const branch = taken ? this.whenTrue : this.whenFalse
    const res = branch.evaluate(context)
    return {
      value: res.value,
      unit: res.unit,
      trace: {
        nodeId: this.nodeId,
        kind: 'Conditional',
        unit: res.unit,
        value: res.value,
        detail: taken ? 'true' : 'false',
        children: [res.trace],
      },
    }
  }
}

export interface PostDmgMeta {
  readonly canCrit: boolean
  readonly inheritsDmgBonus: boolean
}

export interface PostDmgRecordSpec {
  readonly node: Formula
  readonly postDmgMeta: PostDmgMeta | null
}

export interface DamagePipelineSpec {
  readonly base: Formula
  readonly reactionMode?: 'standard' | 'lunar-reaction'
  readonly flatBonuses?: readonly Formula[]
  readonly dmgBonuses?: readonly Formula[]
  readonly independentMultipliers?: readonly Formula[]
  readonly postDmgRecords?: readonly PostDmgRecordSpec[]
}

/**
 * Evaluates standard damage stages:
 *   (base + sum(flatBonuses)) * (1 + sum(dmgBonuses%)) * prod(1 + independentMultipliers%)
 *   + sum(postDmgRecords)
 */
export class DamagePipeline extends Formula {
  readonly spec: DamagePipelineSpec

  constructor(nodeId: string, spec: DamagePipelineSpec) {
    super(nodeId, 'flat')
    this.spec = spec
  }

  evaluate(context: FormulaContext): EvaluationResult {
    const baseRes = this.spec.base.evaluate(context)
    if (baseRes.unit !== 'flat') {
      throw new FormulaEvaluationError(
        this.nodeId,
        `Base damage must be flat, got ${baseRes.unit}`
      )
    }

    const flatChildren: FormulaTraceNode[] = []
    let flatSum = 0
    for (const flatNode of this.spec.flatBonuses ?? []) {
      const res = flatNode.evaluate(context)
      if (res.unit !== 'flat') {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Flat bonus ${flatNode.nodeId} must have unit 'flat', got ${res.unit}`
        )
      }
      flatSum += res.value
      flatChildren.push(res.trace)
    }

    const bonusChildren: FormulaTraceNode[] = []
    let bonusPctSum = 0
    for (const bonusNode of this.spec.dmgBonuses ?? []) {
      const res = bonusNode.evaluate(context)
      if (res.unit !== 'percent') {
        throw new FormulaEvaluationError(
          this.nodeId,
          `DMG bonus ${bonusNode.nodeId} must have unit 'percent', got ${res.unit}`
        )
      }
      bonusPctSum += res.value
      bonusChildren.push(res.trace)
    }
    const bonusFactor = 1 + bonusPctSum / 100

    const indepChildren: FormulaTraceNode[] = []
    let indepProduct = 1
    for (const indepNode of this.spec.independentMultipliers ?? []) {
      const res = indepNode.evaluate(context)
      if (res.unit !== 'percent') {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Independent multiplier ${indepNode.nodeId} must have unit 'percent', got ${res.unit}`
        )
      }
      indepProduct *= 1 + res.value / 100
      indepChildren.push(res.trace)
    }

    const postChildren: FormulaTraceNode[] = []
    let postDmgSum = 0
    for (const record of this.spec.postDmgRecords ?? []) {
      const res = record.node.evaluate(context)
      if (res.unit !== 'flat') {
        throw new FormulaEvaluationError(
          this.nodeId,
          `Post-DMG record ${record.node.nodeId} must have unit 'flat', got ${res.unit}`
        )
      }
      postDmgSum += res.value
      postChildren.push({
        ...res.trace,
        detail: record.postDmgMeta
          ? `canCrit=${record.postDmgMeta.canCrit}, inheritsDmgBonus=${record.postDmgMeta.inheritsDmgBonus}`
          : 'postDmgMeta=null',
      })
    }

    const totalBase = baseRes.value + flatSum
    const coreTotal = totalBase * bonusFactor * indepProduct
    const total = coreTotal + postDmgSum

    const children: FormulaTraceNode[] = [
      baseRes.trace,
      {
        nodeId: `${this.nodeId}:flat`,
        kind: 'FlatBucket',
        unit: 'flat',
        value: flatSum,
        children: flatChildren,
      },
      {
        nodeId: `${this.nodeId}:dmgBonus`,
        kind: 'DamageBonusBucket',
        unit: 'scalar',
        value: bonusFactor,
        detail: `1 + ${bonusPctSum}%`,
        children: bonusChildren,
      },
      {
        nodeId: `${this.nodeId}:independent`,
        kind: 'IndependentMultiplierBucket',
        unit: 'scalar',
        value: indepProduct,
        children: indepChildren,
      },
    ]

    if (postChildren.length > 0) {
      children.push({
        nodeId: `${this.nodeId}:postDmgRecord`,
        kind: 'PostDmgRecordBucket',
        unit: 'flat',
        value: postDmgSum,
        children: postChildren,
      })
    }

    return {
      value: total,
      unit: 'flat',
      trace: {
        nodeId: this.nodeId,
        kind: 'DamagePipeline',
        unit: 'flat',
        value: total,
        detail: this.spec.reactionMode ?? 'standard',
        children,
      },
    }
  }
}
