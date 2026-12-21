import type { PandoMultiOpt } from '@genshin-optimizer/gi/db'
import type { FormulaRef } from '@genshin-optimizer/gi/formula'

export const newMultiOptRowId = () =>
  `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`

/** A fresh row is always weight 1 in the team context, wherever it is
 * added from (panel menu or the Ctrl+Shift+K command dialog). */
export function appendMultiOptRow(
  multiOpt: PandoMultiOpt,
  ref: FormulaRef
): PandoMultiOpt {
  return {
    enabled: true,
    rows: [
      ...multiOpt.rows,
      {
        id: newMultiOptRowId(),
        ref,
        weight: 1,
        field: 'team',
        reaction: 'team',
      },
    ],
  }
}

/**
 * What picking a formula in the command dialog does (M2.5d). Multi-Opt on:
 * append a row and touch nothing else -- in particular never the single
 * `ref`, which is not the objective while rows are, and silently rewriting
 * it would ambush the user when Multi-Opt goes off again. Off: exactly the
 * old single-target pick. Pure, so the dialog and its test share it.
 */
export function commandTargetAction(
  multiOpt: PandoMultiOpt | undefined,
  ref: FormulaRef
):
  | { kind: 'addRow'; multiOpt: PandoMultiOpt }
  | { kind: 'single'; ref: FormulaRef } {
  return multiOpt?.enabled
    ? { kind: 'addRow', multiOpt: appendMultiOptRow(multiOpt, ref) }
    : { kind: 'single', ref }
}
