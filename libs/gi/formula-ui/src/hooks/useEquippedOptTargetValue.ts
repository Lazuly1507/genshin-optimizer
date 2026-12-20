import { useEquippedOptTargetRows } from './useOptTarget'

/**
 * Optimization-objective value for the currently equipped build: the single
 * target, or the Multi-Opt weighted total, in exactly the field contexts
 * the solver frames use (one derivation, see `useOptTarget`). `undefined`
 * while the objective is not runnable, so deltas never compare against a
 * config Generate would refuse.
 */
export function useEquippedOptTargetValue(): number | undefined {
  return useEquippedOptTargetRows().total
}
