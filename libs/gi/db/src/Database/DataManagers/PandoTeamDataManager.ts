import type {
  CharacterKey,
  ElementWithPhyKey,
} from '@genshin-optimizer/gi/consts'
import {
  allAmplifyingReactionKeys,
  allCatalyzeReactionKeys,
  allCharacterKeys,
  allElementWithPhyKeys,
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
 * mapping and what was deliberately left out (flat `*_dmgInc`, reaction
 * DMG%, talent boosts, display-only stats, enemy stats already in M1b). */
export const pandoBonusMoves = [
  'normal',
  'charged',
  'plunging',
  'skill',
  'burst',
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
export type PandoMultiOptRow = {
  id?: string
  ref: { sheet: string; name: string; dim: string }
  weight: number
  field: PandoMultiOptField
  reaction: PandoMultiOptReaction
  /** M4a per-row crit mode; absent = the team crit mode. Optional, not a
   * `'team'` string, so a default row persists exactly its pre-M4a shape. */
  critMode?: PandoCritModeKey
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
  // Evaluate the optimization target and the stat filters as if the
  // optimized character were on-field (active-only buffs), while the saved
  // team and stats table keep the team context. Like `critMode` it persists
  // when the target `ref` changes; old saves parse to `false`.
  forceOnField: z.boolean().catch(false),
  ref: formulaRefSchema,
  collapsedOptCategories: z.array(z.string()).catch([]),
  optConfigId: z.string().optional().catch(undefined),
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

const storageHash = 'pandoTeam_'

export class PandoTeamDataManager extends DataManager<
  CharacterKey,
  'pandoTeams',
  PandoTeam,
  PandoTeam,
  ArtCharDatabase
> {
  constructor(database: ArtCharDatabase) {
    super(database, 'pandoTeams')
    for (const key of this.database.storage.keys) {
      if (
        key.startsWith(storageHash) &&
        !this.set(key.split(storageHash)[1] as CharacterKey, {})
      )
        this.database.storage.remove(key)
    }
  }
  override validate(obj: unknown): PandoTeam | undefined {
    const result = pandoTeamSchema.safeParse(obj)
    if (!result.success) return undefined
    const {
      ref: rawRef,
      optConfigId: rawOptConfigId,
      teammates: rawTeammates,
      activeMember: rawActiveMember,
      enemyRes: rawEnemyRes,
      enemyPreRes: legacyEnemyPreRes,
      bonusStats: rawBonusStats,
      multiOpt: rawMultiOpt,
      ...rest
    } = result.data
    const optConfigId =
      rawOptConfigId && this.database.pandoOptConfigs.get(rawOptConfigId)
        ? rawOptConfigId
        : undefined
    const teammates = persistTeammates(rawTeammates)
    return {
      ...rest,
      enemyRes: persistEnemyRes(rawEnemyRes, legacyEnemyPreRes),
      optConfigId,
      ref: persistFormulaRef(rawRef),
      teammates,
      activeMember: persistActiveMember(rawActiveMember, teammates),
      bonusStats: persistBonusStats(rawBonusStats),
      multiOpt: persistMultiOpt(rawMultiOpt),
    }
  }
  override toStorageKey(key: CharacterKey): string {
    return `${storageHash}${key}`
  }
  override toCacheKey(key: string): CharacterKey {
    return key.split(storageHash)[1] as CharacterKey
  }
  override get(key: CharacterKey): PandoTeam | undefined {
    return this.data[key]
  }
  getOrCreate(key: CharacterKey): PandoTeam {
    if (!this.keys.includes(key)) {
      this.set(key, initialPandoTeam())
    }
    this.ensureOptConfigId(key)
    return this.get(key) as PandoTeam
  }
  /** Every team has a solver config so Optimize and Builds share one document. */
  private ensureOptConfigId(key: CharacterKey) {
    const team = this.get(key)
    if (!team || team.optConfigId) return
    this.set(key, { optConfigId: this.database.pandoOptConfigs.new() })
  }
  /** Set one element's base RES. Callers must not `set` a partial
   * `enemyRes` themselves: `DataManager.set` merges shallowly, so a
   * partial record would replace the full one and reset the rest. */
  setEnemyRes(key: CharacterKey, ele: ElementWithPhyKey, value: number) {
    this.getOrCreate(key)
    this.set(key, (team) => ({
      enemyRes: { ...team.enemyRes, [ele]: value },
    }))
  }
  /** Set or remove (`undefined`) one manual bonus stat. Like
   * `setEnemyRes`, callers must not `set` a partial `bonusStats`
   * themselves: `DataManager.set` merges shallowly. */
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
   * object (`DataManager.set` merges shallowly, like `enemyRes`). */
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
    this.getOrCreate(key)
    this.set(key, (team) => {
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
  setTeammate(
    key: CharacterKey,
    slot: 0 | 1 | 2,
    teammateKey: CharacterKey | ''
  ) {
    this.getOrCreate(key)
    this.set(key, (team) => {
      const teammates = [...team.teammates] as PandoTeammates
      const next = teammateKey && teammateKey !== key ? teammateKey : ''
      const droppedMembers = new Set<string>()
      if (next) {
        for (let i = 0; i < teammates.length; i++) {
          if (i !== slot && teammates[i] === next) {
            teammates[i] = ''
            droppedMembers.add(pandoTeammateMembers[i]!)
          }
        }
      }
      if (teammates[slot] && teammates[slot] !== next)
        droppedMembers.add(pandoTeammateMembers[slot]!)
      teammates[slot] = next
      const nextTeam = {
        teammates,
        conditionals: droppedMembers.size
          ? team.conditionals.filter((c) => !droppedMembers.has(c.src))
          : team.conditionals,
      }
      return {
        ...nextTeam,
        activeMember: persistActiveMember(team.activeMember, teammates),
      }
    })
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
