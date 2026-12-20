import type { Preset } from '@genshin-optimizer/game-opt/engine'
import type { Member, Tag } from './data/util'
import type { FormulaCatalogEntry, FormulaRef } from './formulaRef'
import { lookupFormulaRef, validateFormulaRef } from './formulaRef'
import type { FieldContext } from './util'
import { fieldContextForForceOnField, presetForFieldContext } from './util'

/**
 * Single Source of Truth for the optimization objective (M2b, root
 * `AGENTS.md` rule 4): the solver caller, the equipped-build preview, the
 * builds delta and the readiness/warning UI all derive from this one pure
 * function, so they can never disagree about which rows run, in which
 * field context, or whether the config is runnable at all.
 *
 * Structural input types on purpose: `gi/formula` must not depend on
 * `gi/db` (rule 1), and the saved `PandoTeam` / `PandoMultiOpt` shapes
 * satisfy these as they are.
 *
 * Semantics, decided here and nowhere else:
 * - Multi-Opt off is EXACTLY the pre-M2 single target: one row, weight 1,
 *   the team `forceOnField` flag, so the frame (and therefore the detached
 *   solver nodes and the top build) is bit-identical to the old code.
 * - One enabled row at weight 1 is that same single target for its ref and
 *   context, stat filters included (`statFilterPreset` in gi/pando-solver
 *   follows a single explicit-preset frame, `offField`/`preset5` too).
 * - M2.5c tri-state per row: `team` / `onField` / `offField` (nobody
 *   on-field, see `OFF_FIELD_PRESET`). The single target keeps its boolean,
 *   so Multi-Opt off stays bit-identical; `offField` is a row-only context.
 * - Several rows are several frames in ONE solver config: one `detach`,
 *   one objective node `sum(weight x read)`, one compile per worker. Each
 *   read pins its own preset, so a forced row eats on-field-only buffs and
 *   a team row in the same sum does not. With more than one frame the stat
 *   filters stay in the team context (no single context could honestly
 *   describe a mixed sum); the UI says so.
 * - A weight-0 row stays visible in the preview (contribution 0) but is
 *   not a frame, so muting every row but one is still single-target.
 * - Rows whose ref no longer resolves, or whose weight is not finite and
 *   >= 0, are dropped and counted (`invalidCount`), never guessed.
 * - No valid row / a zero total weight is a controlled `error` with no
 *   frames, not a crash and not a silent fall-back to the single target:
 *   the caller disables Generate and shows why.
 * - Crit mode, reaction, bonus stats, enemy and every tick are calc-global
 *   and therefore shared by all rows by construction; the MVP row has no
 *   per-row override to diverge with.
 */
export type OptTargetRowInput = {
  id?: string
  ref: { sheet: string; name: string; dim: string }
  weight: number
  field: FieldContext
}
export type OptTargetInput = {
  ref?: { sheet: string; name: string; dim: string }
  forceOnField: boolean
  multiOpt: { enabled: boolean; rows: readonly OptTargetRowInput[] }
  memberKeys: readonly Member[]
  activeMember?: string
}
export type ResolvedOptTargetRow = {
  /** Index into the stored rows (0 for the single target), for UI mapping. */
  index: number
  id?: string
  ref: FormulaRef
  entry: FormulaCatalogEntry
  tag: Tag
  weight: number
  fieldContext: FieldContext
  /** `undefined` = team context, exactly as the solver frames expect. */
  preset: Preset | undefined
}
export type OptTargetFrame = {
  tag: Tag
  multiplier: number
  preset?: Preset
}
export type OptTargetError = 'noTarget' | 'emptyRows' | 'zeroWeight'
export type OptTargetDerivation = {
  enabled: boolean
  rows: ResolvedOptTargetRow[]
  /** Solver frames: the weight > 0 rows, or `[]` while `error` is set. */
  frames: OptTargetFrame[]
  totalWeight: number
  invalidCount: number
  error?: OptTargetError
}

function resolveRow(
  row: OptTargetRowInput,
  index: number,
  memberKeys: readonly Member[],
  activeMember: string | undefined
): ResolvedOptTargetRow | undefined {
  if (!Number.isFinite(row.weight) || row.weight < 0) return undefined
  const looked = lookupFormulaRef(validateFormulaRef(row.ref))
  if (!looked) return undefined
  const fieldContext = row.field
  return {
    index,
    ...(row.id ? { id: row.id } : {}),
    ref: looked.ref,
    entry: looked.entry,
    tag: looked.tag,
    weight: row.weight,
    fieldContext,
    preset: presetForFieldContext(fieldContext, memberKeys, activeMember),
  }
}

export function deriveOptTarget(input: OptTargetInput): OptTargetDerivation {
  const { memberKeys, activeMember } = input
  if (!input.multiOpt.enabled) {
    const row = input.ref
      ? resolveRow(
          {
            ref: input.ref,
            weight: 1,
            field: fieldContextForForceOnField(input.forceOnField),
          },
          0,
          memberKeys,
          activeMember
        )
      : undefined
    return row
      ? {
          enabled: false,
          rows: [row],
          frames: [{ tag: row.tag, multiplier: 1, preset: row.preset }],
          totalWeight: 1,
          invalidCount: 0,
        }
      : {
          enabled: false,
          rows: [],
          frames: [],
          totalWeight: 0,
          invalidCount: 0,
          error: 'noTarget',
        }
  }
  const rows: ResolvedOptTargetRow[] = []
  let invalidCount = 0
  input.multiOpt.rows.forEach((row, index) => {
    const resolved = resolveRow(row, index, memberKeys, activeMember)
    if (resolved) rows.push(resolved)
    else invalidCount++
  })
  const totalWeight = rows.reduce((sum, row) => sum + row.weight, 0)
  const error: OptTargetError | undefined = !rows.length
    ? 'emptyRows'
    : totalWeight === 0
      ? 'zeroWeight'
      : undefined
  return {
    enabled: true,
    rows,
    frames: error
      ? []
      : rows
          .filter((row) => row.weight > 0)
          .map((row) => ({
            tag: row.tag,
            multiplier: row.weight,
            preset: row.preset,
          })),
    totalWeight,
    invalidCount,
    ...(error ? { error } : {}),
  }
}

/** The objective value of one build from its per-row values: the same
 * `sum(weight x value)` the solver node computes, for previews/deltas. */
export function weightedOptTotal(
  entries: ReadonlyArray<{ weight: number; value: number }>
): number {
  return entries.reduce((sum, { weight, value }) => sum + weight * value, 0)
}
