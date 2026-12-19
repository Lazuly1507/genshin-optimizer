import { allBoolConditionals, conditionalEntries, reader } from '../util'

export const { enemyFrozen } = allBoolConditionals('static', 'both')
/**
 * Global beta 7.3.50 gate (sheet `static`, src/dst null, like
 * `enemyFrozen`). Engine default is 0 = official 7.3.0, so no beta delta
 * leaks into official builds or tests that do not inject it; the DB/UI
 * phase injects 1 by default for new and existing saves (Unreleased on by
 * default). Pure-beta entities (Pingmo/Qingping kits, beta weapons) are
 * not gated: they do not exist in official. Entities that exist live but
 * gain a beta delta (e.g. EmpyreanSojourn's +30% team effect on top of its
 * live +25%) gate only the delta. Beta-only formulas also carry an entry
 * `cond` matching their base gate: cond '' removes them from the live
 * listing (UI/optimizer path) but does not zero a direct/stale-target
 * read, and the engine has no per-formula total multiplier to do so safely.
 */
export const { beta7350 } = allBoolConditionals('static', 'both')
/** The one src:null/dst:null entry that turns the beta gate on or off. */
export const beta7350Entry = (on = true) =>
  conditionalEntries('static', null as never, null)('beta7350', on ? 1 : 0)
export const { hasShield } = allBoolConditionals('static', 'dst')
/** Dest-ignored, src-scoped. Injected from `pandoContextEntries` (solo = that member). */
export const { isActive } = allBoolConditionals('dyn', 'dst')

/** `isActive` of the buff destination (active teammate), not the wielder. */
export const destIsActive = reader.max.withTag({
  et: 'target',
  sheet: 'dyn',
  qt: 'cond',
  q: 'isActive',
  src: null,
  name: null,
  region: null,
  ele: null,
  move: null,
  trans: null,
  amp: null,
  cata: null,
})
