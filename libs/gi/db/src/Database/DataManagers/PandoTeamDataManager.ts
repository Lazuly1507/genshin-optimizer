import type {
  CharacterKey,
  ElementWithPhyKey,
} from '@genshin-optimizer/gi/consts'
import {
  allAmplifyingReactionKeys,
  allCatalyzeReactionKeys,
  allCharacterKeys,
  allElementWithPhyKeys,
  allTransformativeReactionKeys,
} from '@genshin-optimizer/gi/consts'
import { z } from 'zod'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import { DataManager } from '../DataManager'

export const pandoCritModeKeys = ['avg', 'crit', 'nonCrit'] as const
export type PandoCritModeKey = (typeof pandoCritModeKeys)[number]

/** Extra party slots (main is always member `0`). */
export const pandoTeammateMembers = ['1', '2', '3'] as const
export type PandoTeammateMember = (typeof pandoTeammateMembers)[number]
/** Calc `src` keys: main `0` plus teammate slots. */
export const pandoMembers = ['0', ...pandoTeammateMembers] as const
export type PandoMember = (typeof pandoMembers)[number]
export type PandoTeammates = [
  CharacterKey | '',
  CharacterKey | '',
  CharacterKey | '',
]
const emptyTeammates: PandoTeammates = ['', '', '']

const pandoConditionalSchema = z.object({
  sheet: z.string(),
  src: z.string(),
  dst: z.string().nullable(),
  condKey: z.string(),
  condValue: z.number(),
})
export type PandoTeamConditional = z.infer<typeof pandoConditionalSchema>

// `.catch(undefined)`, not just `.optional()`: a malformed saved ref
// (wrong types, a string, null, a future shape) must only drop the ref.
// Without it the whole team schema fails, `validate` returns undefined,
// and the manager constructor removes the storage key — the saved team,
// its conditionals and its teammates are deleted over one bad ref.
const formulaRefSchema = z
  .object({
    sheet: z.string(),
    name: z.string(),
    dim: z.string(),
  })
  .optional()
  .catch(undefined)

/** Base enemy RES per element, as a fraction (0.1 = 10%), keyed by the
 * formula `ele` dimension: Physical plus the seven elements. Stellar is
 * a transformative-reaction family (`trans`), not an `ele`, so it has no
 * RES of its own — its variants carry a real element. Same list and 10%
 * default as the legacy `enemyOverride` / `EnemyEditor` oracle. */
export type PandoEnemyRes = Record<ElementWithPhyKey, number>
export const pandoEnemyResDefault = 0.1
/** Immunity sentinel, same as the legacy oracle: `custom('res')` maps any
 * RES >= 0.75 to `1 / (1 + 4x)`, so this is exactly 0 DMG, shreds
 * included, and it survives JSON (finite). */
export const pandoEnemyResImmunity = Number.MAX_VALUE

// Each element `.catch(undefined)` on its own: one malformed element must
// not reset the other seven (a record schema would fail wholesale), and a
// missing/malformed `enemyRes` falls back to `{}` so the legacy single
// `enemyPreRes` below can still seed every element.
const enemyResValue = () => z.number().finite().optional().catch(undefined)
const enemyResSchema = z
  .object({
    physical: enemyResValue(),
    anemo: enemyResValue(),
    geo: enemyResValue(),
    electro: enemyResValue(),
    hydro: enemyResValue(),
    pyro: enemyResValue(),
    cryo: enemyResValue(),
    dendro: enemyResValue(),
  })
  .catch({})

/** Single derivation of the saved per-element RES: a stored element wins,
 * a missing one takes the legacy single `enemyPreRes` (pre-M1b saves keep
 * exactly the RES they were computed with, on every element), and only a
 * save with neither gets the 10% default. `validate` writes the full
 * record back and drops `enemyPreRes`, so migration happens once. */
function persistEnemyRes(
  raw: Partial<PandoEnemyRes>,
  legacy: number | undefined
): PandoEnemyRes {
  return Object.fromEntries(
    allElementWithPhyKeys.map((ele) => [
      ele,
      raw[ele] ?? legacy ?? pandoEnemyResDefault,
    ])
  ) as PandoEnemyRes
}

/** Manual bonus stats ("Buff Khác", M1c) for the optimized character
 * only, like the legacy BonusStatsCard on the optimize tab (the oracle
 * stores them per team character, but a Pando team is keyed by its main
 * character and teammates are references; food/Abyss-style external
 * effects target the character being optimized). Key names and units are
 * the oracle's `InputPremodKey` ones: a trailing `_` is percent points
 * (`20` = 20%), everything else is flat. Only keys with a live Pando
 * bucket are offered — see `bonusStatsEntries` in gi/formula-ui for the
 * mapping. Deliberately left out: `all_dmgInc` (an untagged flat would
 * leak into heal/shield/param/special rows through `formula.base`),
 * talent boosts, display-only stats, enemy stats already in M1b. */
export const pandoBonusMoves = [
  'normal',
  'charged',
  'plunging',
  'skill',
  'burst',
] as const
/** Every reaction with a Reaction Bonus bucket: 14 transformative +
 * 2 amplifying + 2 catalyze. */
export const pandoBonusReactions = [
  ...allTransformativeReactionKeys,
  ...allAmplifyingReactionKeys,
  ...allCatalyzeReactionKeys,
] as const
/** Transformative reactions that can CRIT (the oracle's
 * `crittableTransformativeReactions` in gi/keymap, restated because
 * gi/db must not depend on gi/keymap). */
export const pandoBonusCritTrans = [
  'lunarcharged',
  'burning',
  'bloom',
  'burgeon',
  'hyperbloom',
  'lunarbloom',
  'swirl',
  'lunarcrystallize',
  'stellarconduct',
  'stellarswirl',
] as const
export const pandoBonusStatKeys = [
  'hp',
  'hp_',
  'atk',
  'atk_',
  'def',
  'def_',
  'eleMas',
  'enerRech_',
  'critRate_',
  'critDMG_',
  'heal_',
  'shield_',
  'base_hp',
  'base_atk',
  'base_def',
  'all_dmg_',
  ...allElementWithPhyKeys.map((ele) => `${ele}_dmg_` as const),
  ...pandoBonusMoves.map((move) => `${move}_dmg_` as const),
  // Flat DMG Increase: move x5 + element x8 (`formula.base.<tag>`) and
  // transformative x14 (`trans.dmgInc.<trans>`). No `all_dmgInc`.
  ...pandoBonusMoves.map((move) => `${move}_dmgInc` as const),
  ...allElementWithPhyKeys.map((ele) => `${ele}_dmgInc` as const),
  ...allTransformativeReactionKeys.map((trans) => `${trans}_dmgInc` as const),
  // Reaction DMG% x18 (`premod.dmg_.<reaction>`).
  ...pandoBonusReactions.map((rxn) => `${rxn}_dmg_` as const),
  // Scoped CRIT Rate: element x8 + move x5 + crittable trans x10
  // (`premod.critRate_.<tag>`).
  ...[...allElementWithPhyKeys, ...pandoBonusMoves, ...pandoBonusCritTrans].map(
    (tag) => `${tag}_critRate_` as const
  ),
] as const
export type PandoBonusStatKey = (typeof pandoBonusStatKeys)[number]
export type PandoBonusStats = Partial<Record<PandoBonusStatKey, number>>

// Per-value `.catch(undefined)`: one malformed stat must not wipe the rest
// (a plain record of numbers would fail wholesale), and a non-object
// `bonusStats` falls back to `{}` instead of killing the saved team.
const bonusStatsSchema = z
  .record(z.string(), z.number().finite().optional().catch(undefined))
  .catch({})

/** Keep only known keys with finite values. Zero is kept: it is a row the
 * user just added and has not filled in yet (injection skips it, so the
 * calc stays bit-for-bit at baseline). */
function persistBonusStats(
  raw: Record<string, number | undefined>
): PandoBonusStats {
  return Object.fromEntries(
    pandoBonusStatKeys.flatMap((key) =>
      raw[key] === undefined ? [] : [[key, raw[key]]]
    )
  )
}

/** Multi-Opt (M2): a weighted sum of formula rows. Crit mode, bonus
 * stats, enemy and every tick stay team-global; a row is a ref, a weight,
 * its field context and (M4a) its reaction override
 * (M2.5c tri-state: saved team / forced on-field / nobody on-field --
 * the same strings as `FieldContext` in gi/formula, restated here because
 * gi/db must not depend on gi/formula). `id` is a UI identity only. */
export const pandoMultiOptFields = ['team', 'onField', 'offField'] as const
export type PandoMultiOptField = (typeof pandoMultiOptFields)[number]
/** M4a per-row reaction override: `team` inherits the enemy amp/cata,
 * `none` forces no reaction, a named reaction applies exactly that one
 * (the other bucket off). Same strings as `RowReaction` in gi/formula,
 * restated for the same dependency reason as the field tri-state. */
export const pandoMultiOptReactions = [
  'team',
  'none',
  ...allAmplifyingReactionKeys,
  ...allCatalyzeReactionKeys,
] as const
export type PandoMultiOptReaction = (typeof pandoMultiOptReactions)[number]
/** Đợt B per-row infusion override: absent inherits, a named element (or
 * physical) replaces overridable/team infusion. Same strings as
 * `RowInfusion` in gi/formula, restated for the dependency direction. */
export const pandoMultiOptInfusions = [
  'physical',
  'pyro',
  'hydro',
  'cryo',
  'electro',
] as const
export type PandoMultiOptInfusion = (typeof pandoMultiOptInfusions)[number]
export type PandoMultiOptRow = {
  id?: string
  ref: { sheet: string; name: string; dim: string }
  weight: number
  field: PandoMultiOptField
  reaction: PandoMultiOptReaction
  /** M4a per-row crit mode; absent = the team crit mode. Optional, not a
   * `'team'` string, so a default row persists exactly its pre-M4a shape. */
  critMode?: PandoCritModeKey
  /** Đợt B per-row infusion; absent = inherit. Optional like critMode so
   * a default row persists exactly its pre-Đợt-B shape. */
  infusion?: PandoMultiOptInfusion
}
export type PandoMultiOpt = { enabled: boolean; rows: PandoMultiOptRow[] }
export const pandoMultiOptDefault: PandoMultiOpt = { enabled: false, rows: [] }

// Per-row `.optional().catch(undefined)`, deliberately NOT the
// `conditionals` shape (`z.array(...).catch([])` wipes the whole array over
// one bad element): one malformed row drops only itself, the good rows
// around it and the rest of the team survive. Inside a row, a bad
// field/`id` falls back on its own (see `persistMultiOptField`), and a
// weight that is missing,
// NaN, infinite, negative or not a number takes the safe default 1 instead
// of dropping a row whose ref is fine (weight 0 is kept: a row the user
// muted; a zero total is a controlled error at derivation time, M2b).
// Only a malformed `ref` drops the row -- there is nothing safe to guess.
const multiOptRowSchema = z
  .object({
    id: z.string().optional().catch(undefined),
    ref: z.object({ sheet: z.string(), name: z.string(), dim: z.string() }),
    weight: z.number().finite().min(0).catch(1),
    // Unknown on purpose: migration must tell "absent" (pre-M2.5c save,
    // read the legacy boolean below) from "present but malformed" (that
    // row alone falls back to `team`, never a guessed context).
    field: z.unknown().optional(),
    // Pre-M2.5c per-row boolean. Read only to seed `field`; never written.
    forceOnField: z.boolean().optional().catch(undefined),
    // Pre-M4a saves have no reaction: `.catch('team')` also covers a
    // malformed one, so that row alone inherits the team reaction.
    reaction: z.enum(pandoMultiOptReactions).catch('team'),
    // Absent (pre-M4a / default row) or malformed: that row alone
    // inherits the team crit mode.
    critMode: z.enum(pandoCritModeKeys).optional().catch(undefined),
    // Absent (pre-Đợt-B / default row) or malformed: inherit infusion.
    infusion: z.enum(pandoMultiOptInfusions).optional().catch(undefined),
  })
  .optional()
  .catch(undefined)
const multiOptSchema = z
  .object({
    enabled: z.boolean().catch(false),
    rows: z.array(multiOptRowSchema).catch([]),
  })
  .catch({ enabled: false, rows: [] })

/** One row's field context: a valid stored tri-state wins; a malformed
 * one makes THAT row `team` (rows around it and the team survive); a
 * pre-M2.5c row migrates its boolean (`true` -> `onField`, `false` or
 * missing -> `team`). `validate` writes only `field` back, so migration
 * happens once. */
function persistMultiOptField(row: {
  field?: unknown
  forceOnField?: boolean
}): PandoMultiOptField {
  if (row.field !== undefined)
    return (pandoMultiOptFields as readonly unknown[]).includes(row.field)
      ? (row.field as PandoMultiOptField)
      : 'team'
  return row.forceOnField ? 'onField' : 'team'
}

function persistMultiOpt(raw: {
  enabled: boolean
  rows: Array<
    | (Omit<PandoMultiOptRow, 'field'> & {
        field?: unknown
        forceOnField?: boolean
      })
    | undefined
  >
}): PandoMultiOpt {
  return {
    enabled: raw.enabled,
    rows: raw.rows.flatMap((row) => {
      if (!row?.ref.sheet || !row.ref.name || !row.ref.dim) return []
      return [
        {
          ...(row.id ? { id: row.id } : {}),
          ref: { ...row.ref },
          weight: row.weight,
          field: persistMultiOptField(row),
          reaction: row.reaction,
          ...(row.critMode ? { critMode: row.critMode } : {}),
          ...(row.infusion ? { infusion: row.infusion } : {}),
        },
      ]
    }),
  }
}

const pandoTeamSchema = z.object({
  conditionals: z.array(pandoConditionalSchema).catch([]),
  enemyLvl: z.number().catch(100),
  enemyRes: enemyResSchema,
  // Pre-M1b single RES for every element. Read only to seed `enemyRes`
  // (see `persistEnemyRes`); never written back.
  enemyPreRes: z.number().finite().optional().catch(undefined),
  enemyDefRed_: z.number().catch(0),
  enemyDefIgn: z.number().catch(0),
  amp: z.enum(['', ...allAmplifyingReactionKeys]).catch(''),
  cata: z.enum(['', ...allCatalyzeReactionKeys]).catch(''),
  critMode: z.enum(pandoCritModeKeys).catch('avg'),
  // Beta 7.3.50 gate, Unreleased on by default: saves predating this field
  // (or with a malformed value) parse to `true`, an explicit `false` is
  // kept. The formula engine itself defaults to 0 = official; the UI
  // injects `beta7350Entry(team.beta7350)` into the calc entries. Never
  // store the gate as a `conditionals` entry: its `src` is null, which
  // `pandoConditionalSchema` rejects, and the array `.catch([])` would
  // wipe every conditional on the team.
  beta7350: z.boolean().catch(true),
  // Elemental resonance ticks, same shape as `beta7350` but default off
  // (WR conditionals start off): saves predating them parse to `false`.
  // Never store them as `conditionals` entries either — their engine
  // src/dst are null, which `pandoConditionalSchema` rejects.
  enemyFrozen: z.boolean().catch(false),
  hasShield: z.boolean().catch(false),
  geoResShred: z.boolean().catch(false),
  nearbyDendro1: z.boolean().catch(false),
  nearbyDendro2: z.boolean().catch(false),
  // Polestar stacks: -1 = off/unset (default, no buffs), 0..12 = stack.
  // Injected encoded zero-is-off (stack + 1); never a DB conditional.
  polestarStacks: z.number().int().min(-1).max(12).catch(-1),
  // Superconduct / oppInsidePole Physical RES ticks, default off.
  superconduct: z.boolean().catch(false),
  oppInsidePole: z.boolean().catch(false),
  // Evaluate the optimization target and the stat filters as if the
  // optimized character were on-field (active-only buffs), while the saved
  // team and stats table keep the team context. Like `critMode` it persists
  // when the target `ref` changes; old saves parse to `false`.
  forceOnField: z.boolean().catch(false),
  ref: formulaRefSchema,
  collapsedOptCategories: z.array(z.string()).catch([]),
  optConfigId: z.string().optional().catch(undefined),
  // M5 loadout: reference to a `pandoSavedBuilds` record, per member
  // (picked into `memberConfigSchema` below, like `optConfigId`).
  // `.catch(undefined)` so a malformed value drops only the reference,
  // never the team. Unlike `optConfigId` it is NOT filtered against
  // existing builds in `persistMemberConfig`: GOOD import runs
  // `pandoTeams` before `pandoSavedBuilds` (see `dataManagers` order),
  // so a dangling-at-validate-time id is usually a build that has not
  // been imported yet — dropping it would silently break the link.
  // `resolveMemberGear` reports a genuinely deleted build at read time.
  savedBuildId: z.string().optional().catch(undefined),
  teammates: z
    .tuple([z.string().catch(''), z.string().catch(''), z.string().catch('')])
    .catch(emptyTeammates),
  activeMember: z.enum(pandoMembers).catch('0'),
  // M1c manual bonus stats; old saves parse to `{}` (no entries injected).
  bonusStats: bonusStatsSchema,
  // M2 Multi-Opt; old saves parse to `{ enabled: false, rows: [] }`, which
  // is exactly the single-target behaviour.
  multiOpt: multiOptSchema,
})
type ParsedPandoTeam = z.infer<typeof pandoTeamSchema>
export type PandoFormulaRef = {
  sheet: string
  name: string
  dim: string
}
export type PandoTeam = Omit<
  ParsedPandoTeam,
  | 'ref'
  | 'teammates'
  | 'activeMember'
  | 'enemyRes'
  | 'enemyPreRes'
  | 'bonusStats'
  | 'multiOpt'
> & {
  enemyRes: PandoEnemyRes
  ref: PandoFormulaRef | undefined
  teammates: PandoTeammates
  activeMember: PandoMember
  bonusStats: PandoBonusStats
  multiOpt: PandoMultiOpt
}

export function initialPandoTeam(): PandoTeam {
  const { enemyRes, enemyPreRes, bonusStats, multiOpt, ...parsed } =
    pandoTeamSchema.parse({})
  const teammates = persistTeammates(parsed.teammates)
  return {
    ...parsed,
    enemyRes: persistEnemyRes(enemyRes, enemyPreRes),
    ref: persistFormulaRef(parsed.ref),
    teammates,
    activeMember: persistActiveMember(parsed.activeMember, teammates),
    bonusStats: persistBonusStats(bonusStats),
    multiOpt: persistMultiOpt(multiOpt),
  }
}

/** Member `src` keys present in the calc (`0` plus occupied teammate slots). */
export function pandoTeamSrcKeys(teammates: PandoTeammates): string[] {
  const keys = ['0']
  teammates.forEach((ck, i) => {
    if (ck) keys.push(pandoTeammateMembers[i]!)
  })
  return keys
}

function persistFormulaRef(
  raw: ParsedPandoTeam['ref']
): PandoFormulaRef | undefined {
  if (!raw?.sheet || !raw.name || !raw.dim) return undefined
  return { sheet: raw.sheet, name: raw.name, dim: raw.dim }
}

function persistTeammates(raw: readonly string[]): PandoTeammates {
  return [0, 1, 2].map((i) => {
    const key = raw[i] ?? ''
    return isPandoTeamCharacterKey(key) ? key : ''
  }) as PandoTeammates
}

function persistActiveMember(
  raw: string,
  teammates: PandoTeammates
): PandoMember {
  if (raw === '0') return '0'
  const slot = pandoTeammateMembers.findIndex((m) => m === raw)
  if (slot >= 0 && teammates[slot]) return raw as PandoMember
  return '0'
}

/**
 * Many teams keyed by `teamId` (team-UI step 1). The stored record splits
 * the old flat `PandoTeam` in two:
 *
 * - team level: `name`, `members` (4 slots, slot `0` is the old main),
 *   `onField` (the old `activeMember`), `conditionals` (keyed by member
 *   `src` slot, so teammate ticks stay with the team), enemy
 *   level/RES/DEF, `beta7350` and the 5 resonance ticks (dedicated
 *   booleans, never `src: null` conditional entries);
 * - per member (`memberConfigs[characterKey]`): optimization target
 *   `ref`, `multiOpt`, `critMode`, reaction `amp`/`cata`, `bonusStats`,
 *   `forceOnField`, `optConfigId`, `collapsedOptCategories`, and (M5)
 *   `savedBuildId` — everything that belongs to optimizing ONE
 *   character, so step 2 can switch tabs inside a team without members
 *   overwriting each other.
 *
 * Equipment loadouts are a reference, not a copy: `savedBuildId` points
 * at a shared `pandoSavedBuilds` record (absent = the member's equipped
 * gear from `database.chars`); see `resolveMemberGear`.
 *
 * `primaryFor` marks the one team the step-1 shim serves for a character
 * (see `PandoTeamDataManager`); `''` for every other team.
 */
export type PandoTeamMemberConfig = Pick<
  PandoTeam,
  | 'amp'
  | 'cata'
  | 'critMode'
  | 'forceOnField'
  | 'ref'
  | 'collapsedOptCategories'
  | 'optConfigId'
  | 'savedBuildId'
  | 'bonusStats'
  | 'multiOpt'
>
export type PandoTeamMembers = [
  CharacterKey | '',
  CharacterKey | '',
  CharacterKey | '',
  CharacterKey | '',
]
export type PandoTeamRecord = Pick<
  PandoTeam,
  | 'conditionals'
  | 'enemyLvl'
  | 'enemyRes'
  | 'enemyDefRed_'
  | 'enemyDefIgn'
  | 'beta7350'
  | 'enemyFrozen'
  | 'hasShield'
  | 'geoResShred'
  | 'nearbyDendro1'
  | 'nearbyDendro2'
  | 'polestarStacks'
  | 'superconduct'
  | 'oppInsidePole'
> & {
  name: string
  members: PandoTeamMembers
  onField: PandoMember
  primaryFor: CharacterKey | ''
  memberConfigs: Partial<Record<CharacterKey, PandoTeamMemberConfig>>
}
/** Cache value: the stored record plus its flat `PandoTeam` projection
 * (the primary character's, else slot `0`'s, point of view), so every
 * pre-step-1 caller keeps reading `teammates`/`ref`/`multiOpt`/... off
 * the same object. `deCache` strips the projection back off, so storage
 * and GOOD export only ever hold the record — no duplicated state. */
export type PandoTeamCached = PandoTeamRecord & PandoTeam & { id: string }
/** The `DataManager` generic "storage" surface: a record, optionally
 * carrying flat shim patch fields (`set(key, { critMode })`). What is
 * actually written to storage is `deCache`'s clean record. */
type PandoTeamSurface = PandoTeamRecord & PandoTeam

const memberConfigKeys = [
  'amp',
  'cata',
  'critMode',
  'forceOnField',
  'ref',
  'collapsedOptCategories',
  'optConfigId',
  'savedBuildId',
  'bonusStats',
  'multiOpt',
] as const
const recordKeys = [
  'name',
  'members',
  'onField',
  'primaryFor',
  'memberConfigs',
  'conditionals',
  'enemyLvl',
  'enemyRes',
  'enemyPreRes',
  'enemyDefRed_',
  'enemyDefIgn',
  'beta7350',
  'enemyFrozen',
  'hasShield',
  'geoResShred',
  'nearbyDendro1',
  'nearbyDendro2',
  'polestarStacks',
  'superconduct',
  'oppInsidePole',
] as const

// Field schemas are picked from the legacy flat schema, not restated, so
// every `.catch(...)` above (beta gate, ticks, per-element RES, per-row
// Multi-Opt, ...) protects the record exactly as it protected the flat
// team. On top of that: a malformed member config drops only that member
// (`.optional().catch(undefined)` per entry, `.catch({})` for a
// non-object map), a malformed `members` entry empties only that slot,
// and teams are stored one storage key each — one broken field or one
// broken team can never wipe the other teams.
const memberConfigSchema = pandoTeamSchema.pick({
  amp: true,
  cata: true,
  critMode: true,
  forceOnField: true,
  ref: true,
  collapsedOptCategories: true,
  optConfigId: true,
  savedBuildId: true,
  bonusStats: true,
  multiOpt: true,
})
const pandoTeamRecordSchema = pandoTeamSchema
  .pick({
    conditionals: true,
    enemyLvl: true,
    enemyRes: true,
    enemyPreRes: true,
    enemyDefRed_: true,
    enemyDefIgn: true,
    beta7350: true,
    enemyFrozen: true,
    hasShield: true,
    geoResShred: true,
    nearbyDendro1: true,
    nearbyDendro2: true,
    polestarStacks: true,
    superconduct: true,
    oppInsidePole: true,
  })
  .extend({
    name: z.string().catch(''),
    // An array, not a tuple: a wrong-length save keeps the slots it has
    // (`persistMembers` pads/truncates) instead of catching wholesale.
    members: z.array(z.string().catch('')).catch([]),
    onField: z.enum(pandoMembers).catch('0'),
    primaryFor: z.string().catch(''),
    memberConfigs: z
      .record(z.string(), memberConfigSchema.optional().catch(undefined))
      .catch({}),
  })

function defaultMemberConfig(): PandoTeamMemberConfig {
  const team = initialPandoTeam()
  return Object.fromEntries(
    memberConfigKeys.map((key) => [key, team[key]])
  ) as PandoTeamMemberConfig
}

function persistMemberConfig(
  raw: z.infer<typeof memberConfigSchema>,
  optConfigExists: (id: string) => boolean
): PandoTeamMemberConfig {
  const { ref, optConfigId, savedBuildId, bonusStats, multiOpt, ...rest } = raw
  return {
    ...rest,
    ref: persistFormulaRef(ref),
    optConfigId:
      optConfigId && optConfigExists(optConfigId) ? optConfigId : undefined,
    // Dangling ids are kept on purpose (see the schema comment); only
    // the empty string, which is not an id, normalizes away.
    savedBuildId: savedBuildId || undefined,
    bonusStats: persistBonusStats(bonusStats),
    multiOpt: persistMultiOpt(multiOpt),
  }
}

/** Exactly 4 slots of known characters, no duplicates (first slot wins).
 * A primary team always holds its character in slot `0` — that invariant
 * is what makes the flat shim projection identical to the old team. */
function persistMembers(
  raw: readonly string[],
  primaryFor: CharacterKey | ''
): PandoTeamMembers {
  const members = [0, 1, 2, 3].map((i) => {
    const key = raw[i] ?? ''
    return isPandoTeamCharacterKey(key) ? key : ''
  }) as PandoTeamMembers
  if (primaryFor) {
    members.forEach((key, i) => {
      if (i && key === primaryFor) members[i] = ''
    })
    members[0] = primaryFor
  }
  const seen = new Set<string>()
  members.forEach((key, i) => {
    if (!key) return
    if (seen.has(key)) members[i] = ''
    else seen.add(key)
  })
  return members
}

function persistOnField(raw: string, members: PandoTeamMembers): PandoMember {
  if (members[Number(raw)]) return raw as PandoMember
  const first = members.findIndex((key) => key)
  return (first >= 0 ? String(first) : '0') as PandoMember
}

function persistRecord(
  obj: unknown,
  optConfigExists: (id: string) => boolean
): PandoTeamRecord | undefined {
  const result = pandoTeamRecordSchema.safeParse(obj)
  if (!result.success) return undefined
  const {
    enemyRes,
    enemyPreRes,
    members: rawMembers,
    onField,
    primaryFor: rawPrimaryFor,
    memberConfigs: rawConfigs,
    ...rest
  } = result.data
  const primaryFor = isPandoTeamCharacterKey(rawPrimaryFor) ? rawPrimaryFor : ''
  const members = persistMembers(rawMembers, primaryFor)
  return {
    ...rest,
    enemyRes: persistEnemyRes(enemyRes, enemyPreRes),
    members,
    onField: persistOnField(onField, members),
    primaryFor,
    memberConfigs: Object.fromEntries(
      Object.entries(rawConfigs).flatMap(([key, config]) =>
        config && isPandoTeamCharacterKey(key)
          ? [[key, persistMemberConfig(config, optConfigExists)]]
          : []
      )
    ),
  }
}

function initialRecord(primaryFor: CharacterKey | '' = ''): PandoTeamRecord {
  const team = initialPandoTeam()
  return {
    name: '',
    members: persistMembers([], primaryFor),
    onField: '0',
    primaryFor,
    memberConfigs: primaryFor ? { [primaryFor]: defaultMemberConfig() } : {},
    conditionals: team.conditionals,
    enemyLvl: team.enemyLvl,
    enemyRes: team.enemyRes,
    enemyDefRed_: team.enemyDefRed_,
    enemyDefIgn: team.enemyDefIgn,
    beta7350: team.beta7350,
    enemyFrozen: team.enemyFrozen,
    hasShield: team.hasShield,
    geoResShred: team.geoResShred,
    nearbyDendro1: team.nearbyDendro1,
    nearbyDendro2: team.nearbyDendro2,
    polestarStacks: team.polestarStacks,
    superconduct: team.superconduct,
    oppInsidePole: team.oppInsidePole,
  }
}

/** Flat `PandoTeam` view of a record from its primary character's (else
 * slot `0`'s) point of view: that member's config, the other three
 * slots as `teammates`, `onField` as `activeMember`. For a primary team
 * this is bit-for-bit the team the old character-keyed manager served. */
function projectTeam(record: PandoTeamRecord): PandoTeam {
  const perspective = record.primaryFor || record.members[0]
  const config =
    (perspective && record.memberConfigs[perspective]) || defaultMemberConfig()
  const { name, members, onField, primaryFor, memberConfigs, ...teamLevel } =
    record
  return {
    ...teamLevel,
    ...config,
    teammates: [members[1], members[2], members[3]],
    activeMember: onField,
  }
}

export type PandoTeamProjection = {
  /** Flat `PandoTeam` with the active member at calc `src '0'`. */
  team: PandoTeam
  /** Projected slot order (`members[0]` is the active character). */
  members: PandoTeamMembers
  canonToProj: Record<PandoMember, PandoMember>
  projToCanon: Record<PandoMember, PandoMember>
}

const isPandoMember = (s: string): s is PandoMember =>
  (pandoMembers as readonly string[]).includes(s)

/** Translate one conditional's slot references. `dst: null` (untargeted)
 * and references that are not member slots pass through untouched, so the
 * round trip is lossless even for stale/malformed entries the calc drops. */
function translateConditional(
  c: PandoTeamConditional,
  map: Record<PandoMember, PandoMember>
): PandoTeamConditional {
  return {
    ...c,
    src: isPandoMember(c.src) ? map[c.src] : c.src,
    dst: c.dst !== null && isPandoMember(c.dst) ? map[c.dst] : c.dst,
  }
}

/**
 * Project a team for one member (team-UI step 2): the active member
 * becomes calc `src '0'` and the whole existing `/optimize` (calc,
 * solver config, signature, preview) runs on the flat result unchanged.
 *
 * The mapping is the transposition of the active slot with slot `0`,
 * every other slot keeping its place — a total bijection on `'0'..'3'`,
 * empty slots included. That choice is deliberate over compacting the
 * remaining members into `'1'..'3'`: projecting slot `0` is the identity
 * (a pre-step-2 primary team keeps its exact calc and opt signature, no
 * false stale banner even with an empty middle slot), an empty middle
 * slot stays where the calc already handles it, and every projected slot
 * has exactly one canonical slot to write back to. Deterministic either
 * way; e.g. Hu Tao `0` on-field, Yelan `1`: Yelan's tab has Hu Tao at
 * projected `'1'` and `activeMember '1'` — the on-field character does
 * not change just because another tab is open.
 *
 * `conditionals` are stored by slot (`src`, and `dst` for targeted
 * ticks), so both are translated; writes go through the inverse mapping
 * (`updateProjectedTeam` & friends), never by guessing a character.
 * Member config is the active member's own (`memberConfigs[active]`,
 * defaults if they were never optimized); enemy, beta gate and resonance
 * ticks are the team's. `undefined` if the character is not a member.
 */
export function projectTeamForMember(
  record: PandoTeamRecord,
  activeCharKey: CharacterKey
): PandoTeamProjection | undefined {
  const slot = record.members.indexOf(activeCharKey)
  if (slot < 0) return undefined
  const active = String(slot) as PandoMember
  const swap = (m: PandoMember): PandoMember =>
    m === '0' ? active : m === active ? '0' : m
  const canonToProj = Object.fromEntries(
    pandoMembers.map((m) => [m, swap(m)])
  ) as Record<PandoMember, PandoMember>
  // A transposition is its own inverse; keep both names so call sites say
  // which direction they mean instead of relying on that fact.
  const projToCanon = { ...canonToProj }
  const members = pandoMembers.map(
    (proj) => record.members[Number(projToCanon[proj])] ?? ''
  ) as PandoTeamMembers
  const config = record.memberConfigs[activeCharKey] ?? defaultMemberConfig()
  const { onField } = record
  return {
    members,
    canonToProj,
    projToCanon,
    team: {
      // Explicit team fields, not a rest spread: callers pass the cached
      // object, whose `id` and flat primary shim must not leak into a
      // member's projection (the calc and signature would ignore them,
      // but two identical teams must project identically).
      enemyLvl: record.enemyLvl,
      enemyRes: record.enemyRes,
      enemyDefRed_: record.enemyDefRed_,
      enemyDefIgn: record.enemyDefIgn,
      beta7350: record.beta7350,
      enemyFrozen: record.enemyFrozen,
      hasShield: record.hasShield,
      geoResShred: record.geoResShred,
      nearbyDendro1: record.nearbyDendro1,
      nearbyDendro2: record.nearbyDendro2,
      polestarStacks: record.polestarStacks,
      superconduct: record.superconduct,
      oppInsidePole: record.oppInsidePole,
      ...config,
      conditionals: record.conditionals.map((c) =>
        translateConditional(c, canonToProj)
      ),
      teammates: [members[1], members[2], members[3]],
      // `persistOnField` already repairs stored records; a hand-built
      // record whose on-field slot is empty falls back to the active tab.
      activeMember: record.members[Number(onField)]
        ? canonToProj[onField]
        : '0',
    },
  }
}

/** Apply a record patch, a flat shim patch, or a whole imported object
 * (either shape) onto a record, then let `persistRecord` re-validate the
 * result. Team/record fields replace directly; `teammates`/`activeMember`
 * map onto `members`/`onField`; member fields merge into the perspective
 * member's config only, so other members' configs are never touched. */
function applyTeamPatch(
  record: PandoTeamRecord,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...record }
  for (const key of recordKeys) if (key in patch) next[key] = patch[key]
  // A pre-M1b object carries only the legacy single RES: the base
  // record's default `enemyRes` must not shadow it (see
  // `persistEnemyRes` — a stored element wins over the legacy value).
  if ('enemyPreRes' in patch && !('enemyRes' in patch)) delete next['enemyRes']
  if (Array.isArray(patch['teammates'])) {
    const members = Array.isArray(next['members']) ? next['members'] : []
    next['members'] = [members[0] ?? '', ...patch['teammates'].slice(0, 3)]
  }
  if ('activeMember' in patch && !('onField' in patch))
    next['onField'] = patch['activeMember']
  const memberPatch = Object.fromEntries(
    memberConfigKeys.flatMap((key) => (key in patch ? [[key, patch[key]]] : []))
  )
  if (Object.keys(memberPatch).length) {
    const primaryFor =
      typeof next['primaryFor'] === 'string' ? next['primaryFor'] : ''
    const members = Array.isArray(next['members']) ? next['members'] : []
    const perspective = primaryFor || members[0]
    if (isPandoTeamCharacterKey(perspective)) {
      const configs =
        next['memberConfigs'] && typeof next['memberConfigs'] === 'object'
          ? { ...(next['memberConfigs'] as Record<string, unknown>) }
          : {}
      const existing = configs[perspective]
      configs[perspective] = {
        ...(existing && typeof existing === 'object' ? existing : {}),
        ...memberPatch,
      }
      next['memberConfigs'] = configs
    }
  }
  return next
}

const legacyStorageHash = 'pandoTeam_'
const storageHash = 'pandoTeamById_'
/** Deterministic id of a character's primary team: migrating the same
 * legacy save (storage or GOOD import) twice lands on the same record,
 * so migration is idempotent by construction. `generateKey` ids for new
 * teams (`pandoTeam_<n>`) can never collide with it. */
export function pandoPrimaryTeamId(characterKey: CharacterKey): string {
  return `pandoTeam_primary_${characterKey}`
}

/**
 * Teams keyed by `teamId`, with a step-1 compatibility shim: `get`/`set`/
 * `remove` also accept a `characterKey` and resolve it to that
 * character's PRIMARY team (`primaryFor`), serving/writing the flat
 * `PandoTeam` projection, and notifying listeners registered under either
 * key. `/optimize`, `CharCalcProvider`, `optSignature` and Generate
 * therefore behave exactly as before.
 *
 * Deliberate step-1 boundary: asking for a character who is only a
 * teammate in someone else's team still creates that character's own
 * primary team (the old behaviour) instead of rotating slots/`src` keys
 * to re-project the other team — conditional ticks are keyed by slot, so
 * a guessed rotation could silently move ticks. Step 2 (team tabs) owns
 * that decision.
 */
export class PandoTeamDataManager extends DataManager<
  string,
  'pandoTeams',
  PandoTeamCached,
  PandoTeamSurface,
  ArtCharDatabase
> {
  constructor(database: ArtCharDatabase) {
    super(database, 'pandoTeams')
    const keys = [...this.database.storage.keys]
    // Current records first, so a legacy key left behind by an
    // interrupted migration never overwrites the migrated team.
    for (const key of keys) {
      if (!key.startsWith(storageHash)) continue
      const teamId = key.slice(storageHash.length)
      const record = teamId && this.persist(this.database.storage.get(key))
      // A team that does not even parse as an object is skipped, its
      // storage key left untouched; every other team loads normally.
      if (record) this.commit(teamId, record)
    }
    for (const key of keys) {
      if (!key.startsWith(legacyStorageHash) || key.startsWith(storageHash))
        continue
      const characterKey = key.slice(legacyStorageHash.length)
      if (!isPandoTeamCharacterKey(characterKey)) continue
      const teamId = pandoPrimaryTeamId(characterKey)
      if (this.data[teamId]) {
        this.database.storage.remove(key)
        continue
      }
      const legacy = this.database.storage.get(key)
      const record =
        legacy &&
        typeof legacy === 'object' &&
        this.persist(
          applyTeamPatch(initialRecord(characterKey), {
            ...(legacy as Record<string, unknown>),
          })
        )
      if (!record) continue
      this.commit(teamId, record)
      // The old key goes only after the migrated record is written.
      this.database.storage.remove(key)
    }
  }
  private persist(obj: unknown): PandoTeamRecord | undefined {
    return persistRecord(obj, (id) => !!this.database.pandoOptConfigs.get(id))
  }
  private commit(
    teamId: string,
    record: PandoTeamRecord,
    notify = true
  ): PandoTeamCached {
    const oldPrimary = this.data[teamId]?.primaryFor
    const isNew = !this.data[teamId]
    const cached: PandoTeamCached = {
      ...record,
      ...projectTeam(record),
      id: teamId,
    }
    this.setCached(teamId, cached)
    // Shim listeners follow the characterKey, record listeners the
    // teamId; both must see every write.
    for (const key of new Set([oldPrimary, record.primaryFor]))
      if (key) this.trigger(key, 'update', cached)
    if (isNew && notify) {
      this.trigger(teamId, 'new', cached)
      if (record.primaryFor) this.trigger(record.primaryFor, 'new', cached)
    }
    return cached
  }
  override validate(obj: unknown, key?: string): PandoTeamSurface | undefined {
    const base = isPandoTeamCharacterKey(key)
      ? initialRecord(key)
      : initialRecord()
    const record =
      obj && typeof obj === 'object'
        ? this.persist(applyTeamPatch(base, obj as Record<string, unknown>))
        : undefined
    return record && { ...record, ...projectTeam(record) }
  }
  override toStorageKey(key: string): string {
    return `${storageHash}${key}`
  }
  override toCacheKey(key: string): string {
    return key.slice(storageHash.length)
  }
  override deCache(cached: PandoTeamCached): PandoTeamSurface {
    const {
      id,
      teammates,
      activeMember,
      amp,
      cata,
      critMode,
      forceOnField,
      ref,
      collapsedOptCategories,
      optConfigId,
      savedBuildId,
      bonusStats,
      multiOpt,
      ...record
    } = cached
    return record as PandoTeamSurface
  }
  /** Primary team of a character, if one exists. */
  private primaryTeam(characterKey: CharacterKey): PandoTeamCached | undefined {
    return (
      this.data[pandoPrimaryTeamId(characterKey)]?.primaryFor === characterKey
        ? this.data[pandoPrimaryTeamId(characterKey)]
        : Object.values(this.data).find(
            (team) => team?.primaryFor === characterKey
          )
    ) as PandoTeamCached | undefined
  }
  private resolve(key: string): PandoTeamCached | undefined {
    return (
      this.data[key] ??
      (isPandoTeamCharacterKey(key) ? this.primaryTeam(key) : undefined)
    )
  }
  override get(key: string | '' | undefined): PandoTeamCached | undefined {
    return key ? this.resolve(key) : undefined
  }
  override getStorage(key: string): PandoTeamSurface {
    return this.database.storage.get(
      this.toStorageKey(this.resolve(key)?.id ?? key)
    )
  }
  /**
   * One write path for records, flat shim patches and GOOD import
   * (`importGOOD` calls `set(ele.id, ele)`): an existing teamId or a
   * character's primary team is patched; an unknown characterKey creates
   * its primary team (this is also where a legacy GOOD entry, whose `id`
   * IS the characterKey, migrates); any other unknown key is a new teamId
   * record. The merged result is always re-validated as a whole.
   */
  override set(
    key: string,
    valueOrFunc:
      | Partial<PandoTeamSurface>
      | ((v: PandoTeamSurface) => Partial<PandoTeamSurface> | void | false),
    notify = true
  ): boolean {
    const existing = this.resolve(key)
    if (typeof valueOrFunc === 'function' && !existing) {
      this.trigger(key, 'invalid', valueOrFunc)
      return false
    }
    const value =
      typeof valueOrFunc === 'function'
        ? (valueOrFunc(existing as PandoTeamCached) ?? {})
        : valueOrFunc
    if (value === false) return false
    // A demoted primary team (step 2: its slot `0` was edited) keeps the
    // deterministic id, so a fresh primary for that character must not
    // land on it and overwrite the team the user still has.
    const primaryId = isPandoTeamCharacterKey(key)
      ? pandoPrimaryTeamId(key)
      : undefined
    const teamId =
      existing?.id ??
      (primaryId
        ? this.data[primaryId]
          ? this.generateKey()
          : primaryId
        : key)
    const base = existing
      ? (this.deCache(existing) as unknown as PandoTeamRecord)
      : initialRecord(isPandoTeamCharacterKey(key) ? key : '')
    const record = this.persist(
      applyTeamPatch(base, value as Record<string, unknown>)
    )
    if (!record) {
      this.trigger(key, 'invalid', value)
      return false
    }
    this.commit(teamId, record, notify)
    return true
  }
  override remove(key: string, notify = true) {
    const team = this.resolve(key)
    if (!team) return undefined
    delete this.data[team.id]
    this.removeStorageEntry(team.id)
    if (notify) {
      this.trigger(team.id, 'remove', team)
      if (team.primaryFor && team.primaryFor !== team.id)
        this.trigger(team.primaryFor, 'remove', team)
    }
    // Listeners stay registered (unlike the base class): a mounted shim
    // hook must see the team come back if it is recreated.
    return team
  }
  getOrCreate(key: CharacterKey): PandoTeamCached {
    if (!this.primaryTeam(key)) this.set(key, {})
    this.ensureOptConfigId(key)
    return this.primaryTeam(key) as PandoTeamCached
  }
  /** Every primary team has a solver config so Optimize and Builds share one document. */
  private ensureOptConfigId(key: CharacterKey) {
    const team = this.primaryTeam(key)
    if (!team || team.optConfigId) return
    this.set(key, { optConfigId: this.database.pandoOptConfigs.new() })
  }

  // ---- Team CRUD for step 2 (no UI wired yet) ----
  createTeam(name = '', members: readonly (CharacterKey | '')[] = []): string {
    const teamId = this.generateKey()
    const record = { ...initialRecord(), name, members: [...members] }
    this.commit(teamId, this.persist(record) ?? initialRecord())
    return teamId
  }
  /** Deep copy under a new id. Never primary, and each member's solver
   * config is cloned (generated builds dropped) so optimizing the copy
   * cannot overwrite the original's config or results. A member's
   * `savedBuildId` loadout reference is copied as-is (`structuredClone`
   * of the record): both teams point at the same saved build, the build
   * record itself is not cloned. */
  duplicateTeam(teamId: string): string | undefined {
    const team = this.data[teamId]
    if (!team) return undefined
    const record = structuredClone(
      this.deCache(team) as unknown as PandoTeamRecord
    )
    record.primaryFor = ''
    record.name = record.name ? `${record.name} (2)` : ''
    for (const config of Object.values(record.memberConfigs)) {
      if (!config?.optConfigId) continue
      const existing = this.database.pandoOptConfigs.get(config.optConfigId)
      config.optConfigId = existing
        ? this.database.pandoOptConfigs.new({
            ...existing,
            generatedBuildListId: undefined,
          })
        : undefined
    }
    const newId = this.generateKey()
    this.commit(newId, this.persist(record) ?? record)
    return newId
  }
  renameTeam(teamId: string, name: string): boolean {
    return !!this.data[teamId] && this.set(teamId, { name })
  }
  /** Safe even for the last team (and for an unknown id): the database
   * simply holds no teams, and `getOrCreate` can start over. */
  deleteTeam(teamId: string): boolean {
    return !!this.data[teamId] && !!this.remove(teamId)
  }
  teamsContaining(characterKey: CharacterKey): PandoTeamCached[] {
    return this.values.filter((team) => team.members.includes(characterKey))
  }
  /** Set one of the 4 slots: a character already in another slot moves
   * (their conditionals and on-field state move with them, `src` and
   * targeted `dst` alike), conditionals sourced at or targeted at the
   * dropped occupant go with them, `onField` is repaired. Slot `0` is
   * editable since step 2; changing a primary team's slot `0` demotes it
   * (`primaryFor: ''`) instead of silently refusing — that character
   * gets a fresh primary on demand, never overwriting this team (see
   * `set`). Per-member configs of removed characters are kept, so putting
   * a character back restores their optimization setup. */
  setTeamMember(
    teamId: string,
    slot: 0 | 1 | 2 | 3,
    characterKey: CharacterKey | ''
  ) {
    const team = this.data[teamId]
    if (!team || team.members[slot] === characterKey) return
    const members = [...team.members] as PandoTeamMembers
    const oldSlot = characterKey ? members.indexOf(characterKey) : -1
    if (oldSlot >= 0) members[oldSlot] = ''
    members[slot] = characterKey
    // One slot reference under this edit: the moving character's old slot
    // becomes the target, the target's old occupant is gone, everything
    // else (including non-slot strings) is untouched.
    const mapRef = (s: string): string | undefined =>
      oldSlot >= 0 && s === String(oldSlot)
        ? String(slot)
        : s === String(slot)
          ? undefined
          : s
    const conditionals = team.conditionals.flatMap((c) => {
      const src = mapRef(c.src)
      const dst = c.dst === null ? null : mapRef(c.dst)
      return src === undefined || dst === undefined ? [] : [{ ...c, src, dst }]
    })
    this.set(teamId, {
      members,
      conditionals,
      primaryFor:
        team.primaryFor && members[0] === team.primaryFor
          ? team.primaryFor
          : '',
      onField: persistOnField(
        oldSlot >= 0 && team.onField === String(oldSlot)
          ? String(slot)
          : team.onField,
        members
      ),
    })
  }
  /** Swap two canonical slots: members, every conditional `src`/`dst`
   * reference and `onField` swap together, so nobody's ticks change
   * owner. Demotes a primary team whose character leaves slot `0`. */
  swapTeamMembers(teamId: string, a: 0 | 1 | 2 | 3, b: 0 | 1 | 2 | 3) {
    const team = this.data[teamId]
    if (!team || a === b) return
    const members = [...team.members] as PandoTeamMembers
    ;[members[a], members[b]] = [members[b]!, members[a]!]
    const map = Object.fromEntries(
      pandoMembers.map((m) => [
        m,
        m === String(a) ? String(b) : m === String(b) ? String(a) : m,
      ])
    ) as Record<PandoMember, PandoMember>
    this.set(teamId, {
      members,
      conditionals: team.conditionals.map((c) => translateConditional(c, map)),
      primaryFor:
        team.primaryFor && members[0] === team.primaryFor
          ? team.primaryFor
          : '',
      onField: persistOnField(map[team.onField], members),
    })
  }

  // ---- Projected writes (step 2 character tabs) ----
  // The character tab edits the flat projection; these are the only way
  // back, so a tick or a config field can never land on the wrong member
  // or on the character's primary team instead of the open team.

  /** Every optimized member has their own solver config in this team. */
  ensureTeamMemberOptConfig(teamId: string, characterKey: CharacterKey) {
    const team = this.data[teamId]
    if (!team?.members.includes(characterKey)) return
    const config = team.memberConfigs[characterKey]
    if (
      config?.optConfigId &&
      this.database.pandoOptConfigs.get(config.optConfigId)
    )
      return
    this.set(teamId, {
      memberConfigs: {
        ...team.memberConfigs,
        [characterKey]: {
          ...(config ?? defaultMemberConfig()),
          optConfigId: this.database.pandoOptConfigs.new(),
        },
      },
    })
  }
  /** Apply a flat projected patch: team fields replace directly,
   * `conditionals`/`activeMember`/`teammates` translate back through the
   * inverse mapping, member fields merge into the active member's config
   * only. `false` if the character is no longer in the team. */
  updateProjectedTeam(
    teamId: string,
    activeCharKey: CharacterKey,
    patch: Partial<PandoTeam>
  ): boolean {
    const team = this.data[teamId]
    const projection = team && projectTeamForMember(team, activeCharKey)
    if (!team || !projection) return false
    const { canonToProj, projToCanon } = projection
    const record: Record<string, unknown> = {}
    for (const key of [
      'enemyLvl',
      'enemyRes',
      'enemyDefRed_',
      'enemyDefIgn',
      'beta7350',
      'enemyFrozen',
      'hasShield',
      'geoResShred',
      'nearbyDendro1',
      'nearbyDendro2',
      'polestarStacks',
      'superconduct',
      'oppInsidePole',
    ] as const)
      if (key in patch) record[key] = patch[key]
    if (patch.conditionals)
      record['conditionals'] = patch.conditionals.map((c) =>
        translateConditional(c, projToCanon)
      )
    if (patch.activeMember && projection.members[Number(patch.activeMember)])
      record['onField'] = projToCanon[patch.activeMember]
    if (patch.teammates) {
      const projected = [activeCharKey, ...patch.teammates]
      const members = pandoMembers.map(
        (canon) => projected[Number(canonToProj[canon])] ?? ''
      ) as PandoTeamMembers
      record['members'] = members
      if (team.primaryFor && members[0] !== team.primaryFor)
        record['primaryFor'] = ''
    }
    const memberPatch = Object.fromEntries(
      memberConfigKeys.flatMap((key) =>
        key in patch ? [[key, patch[key]]] : []
      )
    )
    if (Object.keys(memberPatch).length)
      record['memberConfigs'] = {
        ...team.memberConfigs,
        [activeCharKey]: {
          ...(team.memberConfigs[activeCharKey] ?? defaultMemberConfig()),
          ...memberPatch,
        },
      }
    return this.set(teamId, record as Partial<PandoTeamSurface>)
  }
  setProjectedConditional(
    teamId: string,
    activeCharKey: CharacterKey,
    sheet: string,
    condKey: string,
    src: string,
    dst: string | null,
    condValue: number
  ) {
    const team = this.data[teamId]
    const projection = team && projectTeamForMember(team, activeCharKey)
    if (!team || !projection) return
    const c = translateConditional(
      { sheet, src, dst, condKey, condValue },
      projection.projToCanon
    )
    this.writeConditional(teamId, c.sheet, c.condKey, c.src, c.dst, condValue)
  }
  /** Projected teammate slot (`0..2` = projected `'1'..'3'`) to its one
   * canonical slot. Picking the active character clears, like the legacy
   * `setTeammate`. */
  setProjectedTeammate(
    teamId: string,
    activeCharKey: CharacterKey,
    slot: 0 | 1 | 2,
    teammateKey: CharacterKey | ''
  ) {
    const team = this.data[teamId]
    const projection = team && projectTeamForMember(team, activeCharKey)
    if (!projection) return
    const canon = projection.projToCanon[String(slot + 1) as PandoMember]
    this.setTeamMember(
      teamId,
      Number(canon) as 0 | 1 | 2 | 3,
      teammateKey === activeCharKey ? '' : teammateKey
    )
  }
  setProjectedEnemyRes(
    teamId: string,
    activeCharKey: CharacterKey,
    ele: ElementWithPhyKey,
    value: number
  ) {
    const team = this.data[teamId]
    if (!team) return
    this.updateProjectedTeam(teamId, activeCharKey, {
      enemyRes: { ...team.enemyRes, [ele]: value },
    })
  }
  setProjectedBonusStat(
    teamId: string,
    activeCharKey: CharacterKey,
    stat: PandoBonusStatKey,
    value: number | undefined
  ) {
    const team = this.data[teamId]
    if (!team) return
    const bonusStats = {
      ...team.memberConfigs[activeCharKey]?.bonusStats,
    }
    if (value === undefined) delete bonusStats[stat]
    else bonusStats[stat] = value
    this.updateProjectedTeam(teamId, activeCharKey, { bonusStats })
  }
  private writeConditional(
    teamId: string,
    sheet: string,
    condKey: string,
    src: string,
    dst: string | null,
    condValue: number
  ) {
    this.set(teamId, (team) => {
      const next = team.conditionals.filter(
        (c) =>
          !(
            c.sheet === sheet &&
            c.condKey === condKey &&
            c.src === src &&
            c.dst === dst
          )
      )
      if (condValue) next.push({ sheet, src, dst, condKey, condValue })
      return { conditionals: next }
    })
  }

  /** Set one element's base RES. Callers must not `set` a partial
   * `enemyRes` themselves: `set` replaces the field, so a partial record
   * would reset the rest. */
  setEnemyRes(key: CharacterKey, ele: ElementWithPhyKey, value: number) {
    this.getOrCreate(key)
    this.set(key, (team) => ({
      enemyRes: { ...team.enemyRes, [ele]: value },
    }))
  }
  /** Set or remove (`undefined`) one manual bonus stat. Like
   * `setEnemyRes`, callers must not `set` a partial `bonusStats`
   * themselves: `set` replaces the field. */
  setBonusStat(
    key: CharacterKey,
    stat: PandoBonusStatKey,
    value: number | undefined
  ) {
    this.getOrCreate(key)
    this.set(key, (team) => {
      const bonusStats = { ...team.bonusStats }
      if (value === undefined) delete bonusStats[stat]
      else bonusStats[stat] = value
      return { bonusStats }
    })
  }
  /** Replace the whole Multi-Opt config. Callers always pass the full
   * object (`set` replaces the field, like `enemyRes`). */
  setMultiOpt(key: CharacterKey, multiOpt: PandoMultiOpt) {
    this.getOrCreate(key)
    this.set(key, { multiOpt })
  }
  setConditional(
    key: CharacterKey,
    sheet: string,
    condKey: string,
    src: string,
    dst: string | null,
    condValue: number
  ) {
    const team = this.getOrCreate(key)
    this.writeConditional(team.id, sheet, condKey, src, dst, condValue)
  }
  setTeammate(
    key: CharacterKey,
    slot: 0 | 1 | 2,
    teammateKey: CharacterKey | ''
  ) {
    const team = this.getOrCreate(key)
    this.setTeamMember(
      team.id,
      (slot + 1) as 1 | 2 | 3,
      teammateKey === key ? '' : teammateKey
    )
  }
  setActiveMember(key: CharacterKey, member: PandoMember) {
    this.getOrCreate(key)
    this.set(key, (team) => ({
      activeMember: persistActiveMember(member, team.teammates),
    }))
  }
}

export function isPandoTeamCharacterKey(
  key: string | undefined
): key is CharacterKey {
  return !!key && (allCharacterKeys as readonly string[]).includes(key)
}
