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
})
type ParsedPandoTeam = z.infer<typeof pandoTeamSchema>
export type PandoFormulaRef = {
  sheet: string
  name: string
  dim: string
}
export type PandoTeam = Omit<
  ParsedPandoTeam,
  'ref' | 'teammates' | 'activeMember' | 'enemyRes' | 'enemyPreRes'
> & {
  enemyRes: PandoEnemyRes
  ref: PandoFormulaRef | undefined
  teammates: PandoTeammates
  activeMember: PandoMember
}

export function initialPandoTeam(): PandoTeam {
  const { enemyRes, enemyPreRes, ...parsed } = pandoTeamSchema.parse({})
  const teammates = persistTeammates(parsed.teammates)
  return {
    ...parsed,
    enemyRes: persistEnemyRes(enemyRes, enemyPreRes),
    ref: persistFormulaRef(parsed.ref),
    teammates,
    activeMember: persistActiveMember(parsed.activeMember, teammates),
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
