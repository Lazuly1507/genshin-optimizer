import type { Calculator } from './calculator'
import type { Read } from './data/util'

export interface BetaCalculationAuditClaim {
  readonly id: string
  readonly source: {
    readonly entityId: string
    readonly version: string
    readonly locale: 'en' | 'chs'
    readonly path: string
    readonly text: string
  }
  readonly formula: Read
  readonly expected: number
  readonly tolerance: number
}

export interface BetaCalculationAuditResult {
  readonly claimId: string
  readonly source: BetaCalculationAuditClaim['source']
  readonly formulaRef: string
  readonly expected: number
  readonly actual: number
  /** Signed difference: actual - expected. */
  readonly delta: number
  readonly tolerance: number
  readonly matches: boolean
}

function context(claim: BetaCalculationAuditClaim): string {
  return `${claim.id} source=${claim.source.version}/${claim.source.locale}:${claim.source.entityId}/${claim.source.path} formula=${claim.formula}`
}

/** Compares an independently derived beta oracle with the app's Calculator value. */
export function evaluateBetaCalculationAudit(
  calculator: Calculator,
  claim: BetaCalculationAuditClaim
): BetaCalculationAuditResult {
  if (!Number.isFinite(claim.expected)) {
    throw new Error(`Invalid expected value for ${context(claim)}`)
  }
  if (!Number.isFinite(claim.tolerance) || claim.tolerance < 0) {
    throw new Error(`Invalid tolerance for ${context(claim)}`)
  }

  let value: unknown
  try {
    value = calculator.compute(claim.formula).val
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Calculator failed for ${context(claim)}: ${detail}`)
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(
      `Calculator returned a non-finite numeric value for ${context(claim)}: ${String(value)}`
    )
  }

  const delta = value - claim.expected
  return {
    claimId: claim.id,
    source: claim.source,
    formulaRef: String(claim.formula),
    expected: claim.expected,
    actual: value,
    delta,
    tolerance: claim.tolerance,
    matches: Math.abs(delta) <= claim.tolerance,
  }
}

export function formatBetaCalculationAuditMismatch(
  result: BetaCalculationAuditResult
): string {
  return (
    `[beta-audit:${result.claimId}] ` +
    `${result.source.version}/${result.source.locale}:${result.source.entityId}/${result.source.path} ` +
    `formula=${result.formulaRef} ` +
    `expected=${result.expected} actual=${result.actual} ` +
    `delta=${result.delta} tolerance=${result.tolerance}`
  )
}
