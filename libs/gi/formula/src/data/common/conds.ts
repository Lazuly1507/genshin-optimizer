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
// Resonance ticks are party-level booleans (src/dst null, like `beta7350`),
// stored as dedicated PandoTeam fields and injected via `resonanceEntries`;
// engine default 0 = off, matching WR. `hasShield` was src-scoped but had
// no injector and no other reader, so it is global now; the on-field scope
// of Enduring Rock's DMG bonus comes from `isActive` in resonance.ts.
export const { hasShield } = allBoolConditionals('static', 'both')
/** Enduring Rock: -20% enemy Geo RES, 15s after dealing DMG while shielded. */
export const { geoResShred } = allBoolConditionals('static', 'both')

export type ResonanceTicks = {
  enemyFrozen: boolean
  hasShield: boolean
  geoResShred: boolean
  nearbyDendro1: boolean
  nearbyDendro2: boolean
}
/** The src:null/dst:null entries for the 5 resonance ticks (missing = off). */
export const resonanceEntries = (ticks: Partial<ResonanceTicks> = {}) => [
  ...(['enemyFrozen', 'hasShield', 'geoResShred'] as const).map((k) =>
    conditionalEntries('static', null as never, null)(k, ticks[k] ? 1 : 0)
  ),
  ...(['nearbyDendro1', 'nearbyDendro2'] as const).map((k) =>
    conditionalEntries('reso', null as never, null)(k, ticks[k] ? 1 : 0)
  ),
]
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
