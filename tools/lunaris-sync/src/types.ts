/**
 * Core types for the Lunaris beta-data overlay.
 *
 * Design rules (see docs/genshin-optimizer-easy.md):
 * - Beta data is an overlay on top of official data, never a replacement.
 * - New beta entities are labelled `beta`; existing entities whose numbers
 *   change in beta are patched and labelled `beta-modified`.
 * - Every coefficient is classified by type. Flat/base DMG increase,
 *   DMG Bonus % and independent multipliers are three different things and
 *   must never be folded into one another.
 */

export type EntityKind = 'character' | 'weapon' | 'artifact'
export type LunarisDataKind = 'char' | 'weapon' | 'artifact'
export type SourceLocale = 'en' | 'chs'

export interface RawEntitySnapshot {
  version: string
  locale: SourceLocale
  fetchedAt: string
  lists: Record<LunarisDataKind, Record<string, unknown>>
  details: Record<LunarisDataKind, Record<string, unknown>>
}

export type ReleaseStatus = 'released' | 'beta' | 'beta-modified'
export type SyncDeltaKind = 'params-modified' | 'text-only' | 'hyperlink-only'

export interface DescriptionAlignmentIssue {
  source: string
  language: 'zh' | 'en'
  text: string
}

/**
 * Coefficient buckets in the damage formula:
 *
 *   dmg = (base + flatDmgInc)
 *       * (1 + dmgBonus)              // summed bucket
 *       * prod(1 + independentMulti)  // each multiplies independently
 *       * critFactor * defFactor * resFactor * reactionMulti
 */
export type CoefficientType =
  /** Talent scaling, e.g. 242.2% ATK / %HP / %DEF / %EM. */
  | 'talent-scaling'
  /** Flat/base DMG increase added to base DMG (e.g. +150, or % of a stat as flat). */
  | 'flat-dmg-inc'
  /** DMG Bonus %; summed with other DMG Bonus into one bucket. */
  | 'dmg-bonus'
  /** Independent multiplier; multiplies separately from DMG Bonus. */
  | 'independent-multi'
  | 'crit-rate'
  | 'crit-dmg'
  | 'res-shred'
  | 'def-shred'
  | 'def-ignore'
  | 'reaction-bonus'
  | 'stat-bonus'
  /** Non-damage numbers: energy, duration, stacks, levels, speed, etc. */
  | 'utility'
  /** Template not recognised: must be flagged, never guessed. */
  | 'unknown'

export interface Coefficient {
  type: CoefficientType
  /** Numeric value as written in game text: 150 means 150 (flat) or 150%. */
  value: number
  /** True when the value is a percentage (150%), false for flat numbers. */
  isPercent: boolean
  /** For talent-scaling / stat-based flat: which stat it scales with. */
  scalingStat?: 'atk' | 'hp' | 'def' | 'eleMas'
  /** Source description (Chinese preferred, English kept for cross-check). */
  textZh?: string
  textEn?: string
  /** Classifier template that produced this type, for auditability. */
  matchedTemplate?: string
  /** Set when the clause has no semantic counterpart in the other locale. */
  alignment?: 'zh-only' | 'en-only'
  confidence: 'high' | 'medium' | 'low'
}

export interface GameEntity {
  /** Original game ID (avatar 10000142, weapon 15501, artifact set 15001). */
  id: number
  kind: EntityKind
  /** Display name (English) and Chinese name when available. */
  name: string
  nameZh?: string
  status: ReleaseStatus
  /** Data version this entity was synced from, e.g. "7.3.50". */
  dataVersion?: string
  /** Live version at sync time, e.g. "7.3". */
  liveVersion?: string
  /** Mechanics-relevant detail change classification for the sync report. */
  deltaType?: Exclude<SyncDeltaKind, 'hyperlink-only'>
  descriptionAlignmentIssues?: DescriptionAlignmentIssue[]
  /** Base stats at max level/ascension when known (Lv.90). */
  baseStats?: Record<string, number>
  coefficients: Coefficient[]
  /** Raw source payload kept for diffing; never edited by hand. */
  raw?: unknown
}

export interface FieldDiff {
  field: string
  before: unknown
  after: unknown
}

export interface OverlayResult {
  /** Entities after applying (or not applying) the beta overlay. */
  entities: GameEntity[]
  added: GameEntity[]
  modified: { entity: GameEntity; diffs: FieldDiff[] }[]
  /** Validation/classification warnings that need a human look. */
  warnings: string[]
}

export interface SyncReport {
  dataVersion: string
  liveVersion: string
  unreleased: boolean
  fetchedAt: string
  counts: {
    added: number
    modified: number
    unchanged: number
    hyperlinkOnly: number
  }
  warnings: string[]
  errors: string[]
}
