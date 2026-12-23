import {
  zodBoolean,
  zodFilteredArray,
  zodNumericLiteralWithDefault,
} from '@genshin-optimizer/common/database'
import {
  removeUndefinedFields,
  validateValue,
} from '@genshin-optimizer/common/util'
import type {
  ArtifactSetKey,
  ElementWithPhyKey,
  MainStatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allAmplifyingReactionKeys,
  allArtifactSetKeys,
  allCatalyzeReactionKeys,
  allElementWithPhyKeys,
  allLocationCharacterKeys,
  allTransformativeReactionKeys,
  artSlotMainKeys,
  defaultOptArtifactLevel,
} from '@genshin-optimizer/gi/consts'
import { z } from 'zod'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import { DataManager } from '../DataManager'
import type {
  ArtSetExclusion,
  ArtSetExclusionKey,
} from './OptConfigDataManager'
import { allArtifactSetExclusionKeys } from './OptConfigDataManager'
import type { PandoGeneratedBuildList } from './PandoGeneratedBuildListDataManager'

export const pandoMaxBuildsToShowList = [1, 2, 3, 5, 10] as const
export const pandoMaxBuildsToShowDefault = 5

export const pandoStatFilterStatKeys = [
  'hp',
  'atk',
  'def',
  'hp_',
  'atk_',
  'def_',
  'eleMas',
  'enerRech_',
  'critRate_',
  'critDMG_',
  'dmg_',
  'heal_',
  'shield_',
  'atkSPD_',
  // Group B (low-cost buckets that already exist in the formula tag
  // map): `res_` is the character's own RES and always carries `ele`
  // (`<ele>_res_`, never the enemy RES shred); `reaction_dmg_` is the
  // per-reaction DMG Bonus bucket and always carries `reaction`
  // (`<reaction>_dmg_`). `baseDmg_`/`specialDmg_` are postponed and
  // `transformative_dmg_`/`elevated_` are not offered: no such bucket.
  'incHeal_',
  'moveSPD_',
  'cdRed_',
  'res_',
  'reaction_dmg_',
] as const
export type PandoStatFilterStatKey = (typeof pandoStatFilterStatKeys)[number]
export const pandoStatFilterStatQtKeys = ['final', 'premod', 'base'] as const
export type PandoStatFilterStatQtKey =
  (typeof pandoStatFilterStatQtKeys)[number]

export const pandoStatFilterMoveKeys = [
  'normal',
  'charged',
  'plunging',
  'skill',
  'burst',
] as const
export type PandoStatFilterMoveKey = (typeof pandoStatFilterMoveKeys)[number]

/** Every reaction with a DMG Bonus bucket: 14 transformative +
 * 2 amplifying + 2 catalyze (same list as `pandoBonusReactions`). */
export const pandoStatFilterReactionKeys = [
  ...allTransformativeReactionKeys,
  ...allAmplifyingReactionKeys,
  ...allCatalyzeReactionKeys,
] as const
export type PandoStatFilterReactionKey =
  (typeof pandoStatFilterReactionKeys)[number]

export type PandoStatFilterTag = {
  q: PandoStatFilterStatKey
  qt?: PandoStatFilterStatQtKey
  ele?: ElementWithPhyKey
  move?: PandoStatFilterMoveKey
  reaction?: PandoStatFilterReactionKey
}

const statFilterTagSchema = z.object({
  q: z.string(),
  qt: z.string().optional(),
  ele: z.string().optional(),
  move: z.string().optional(),
  reaction: z.string().optional(),
}) as z.ZodType<PandoStatFilterTag>

const statFilterSchema = z.object({
  tag: statFilterTagSchema,
  value: z.number().catch(0),
  isMax: zodBoolean(),
  disabled: zodBoolean(),
})

export type PandoStatFilter = z.infer<typeof statFilterSchema>
export type PandoStatFilters = PandoStatFilter[]

/** M4b set filter, stored on the per-member opt config (each team member
 * owns an `optConfigId`, so switching character tabs never overwrites
 * another member's filter). Structurally the solver's `SetFilterConfig`
 * (`gi/pando-solver`), restated here because gi/db must not depend on the
 * solver; `setFilterConfigOf` below is the one derivation from the stored
 * fields, and the solver helpers (`normalizeSetFilter`,
 * `setFilterSummary`, `isSetFilterEmpty`) derive everything else. */
export type PandoSetFilterConfig = {
  /** 4+1 and 5pc builds. */
  allow4pc: boolean
  /** 2+2+1 and 3+2 builds. */
  allow2pc2pc: boolean
  /** 3+1+1, 2+1+1+1 and five-singleton builds. */
  allowRainbow: boolean
  exclusion: ArtSetExclusion
  /** Pin at least 4 pieces of this set; overrides modes/exclusions. */
  requiredSet?: ArtifactSetKey
  /** If non-empty, only these sets may reach 4 pieces (`setFilter4`). */
  fourPcSets: ArtifactSetKey[]
  /** If non-empty, only these sets may reach 2-3 pieces (`setFilter2`). */
  twoPcSets: ArtifactSetKey[]
}

// Layered `.catch`, same disease as the team fields: a non-object catches
// to `{}`, an unknown/`Prayers*` key drops alone, a non-array entry drops
// alone, and inside an entry only the literal `2`/`4` values survive
// (deduped, sorted) -- one malformed set never wipes the other bans.
const artSetExclusionSchema = z
  .preprocess(
    (val) => {
      if (typeof val !== 'object' || val === null || Array.isArray(val))
        return {}
      const result: ArtSetExclusion = {}
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (!allArtifactSetExclusionKeys.includes(k as ArtSetExclusionKey))
          continue
        if (!Array.isArray(v)) continue
        const filtered = [...new Set(v.filter((n) => n === 2 || n === 4))].sort(
          (a, b) => a - b
        ) as (2 | 4)[]
        if (filtered.length) result[k as ArtSetExclusionKey] = filtered
      }
      return result
    },
    z.record(z.string(), z.array(z.union([z.literal(2), z.literal(4)])))
  )
  .catch({}) as z.ZodType<ArtSetExclusion>

export const mainStatAssumptionLevelSchema = z.union([
  z.literal(0),
  z.literal(4),
  z.literal(8),
  z.literal(12),
  z.literal(16),
  z.literal(20),
])
export type MainStatAssumptionLevel = z.infer<
  typeof mainStatAssumptionLevelSchema
>

const pandoOptConfigSchema = z.object({
  // Per-row catch: one malformed filter drops alone (filtered out in
  // `validate`); a plain array schema would `.catch([])` the whole
  // list and silently delete every valid filter beside the garbage.
  statFilters: z.array(statFilterSchema.nullable().catch(null)).catch([]),
  maxBuildsToShow: zodNumericLiteralWithDefault(
    pandoMaxBuildsToShowList,
    pandoMaxBuildsToShowDefault
  ),

  levelLow: z.number().int().min(0).max(20).catch(0),
  // Assume main stat level: project candidate main stats up to this
  // level at Generate time only; inventory levels never change.
  mainStatAssumptionLevel: mainStatAssumptionLevelSchema.catch(0),
  levelHigh: z.number().int().min(0).max(20).catch(defaultOptArtifactLevel),
  sands: zodFilteredArray(artSlotMainKeys.sands, [
    ...artSlotMainKeys.sands,
  ]) as z.ZodType<MainStatKey[]>,
  goblet: zodFilteredArray(artSlotMainKeys.goblet, [
    ...artSlotMainKeys.goblet,
  ]) as z.ZodType<MainStatKey[]>,
  circlet: zodFilteredArray(artSlotMainKeys.circlet, [
    ...artSlotMainKeys.circlet,
  ]) as z.ZodType<MainStatKey[]>,
  // M4b set filter. `setFilter2`/`setFilter4` keep their stored names and
  // become the pin lists (`twoPcSets`/`fourPcSets` above); `allowRainbow`
  // keeps its name and becomes the rainbow mode. `allow4pc`/`allow2pc2pc`
  // are optional-with-catch so migration can tell a pre-M4b save (absent)
  // from an explicit `false`; `validate` fills them in (see
  // `persistSetModes`), so the persisted config always carries booleans.
  setFilter2: zodFilteredArray(allArtifactSetKeys, []) as z.ZodType<
    ArtifactSetKey[]
  >,
  setFilter4: zodFilteredArray(allArtifactSetKeys, []) as z.ZodType<
    ArtifactSetKey[]
  >,
  allow4pc: z.boolean().optional().catch(undefined),
  allow2pc2pc: z.boolean().optional().catch(undefined),
  allowRainbow: zodBoolean(),
  artSetExclusion: artSetExclusionSchema,
  // Pin one 4pc set (legacy `requiredArtSet` name/semantics): overrides
  // the modes and exclusions in the solver. A malformed/unknown key drops
  // alone instead of failing the whole config.
  requiredArtSet: z
    .enum(
      allArtifactSetKeys as unknown as [ArtifactSetKey, ...ArtifactSetKey[]]
    )
    .optional()
    .catch(undefined),
  useEquipped: zodBoolean(),
  // M1d, same three fields as the legacy oracle config: characters whose
  // equipped artifacts are locked out of the search, individual excluded
  // artifact ids, and the oracle's temporary "use excluded artifacts
  // anyway" switch. Empty/false defaults keep old saves bit-for-bit.
  excludedLocations: zodFilteredArray(allLocationCharacterKeys, []),
  artExclusion: z.array(z.string()).catch([]),
  useExcludedArts: zodBoolean(),

  optWeapon: zodBoolean(),
  // Individual excluded weapon ids (like artExclusion): dropped from
  // candidates only while optWeapon is on. Dangling ids drop in validate.
  weaponExclusion: z.array(z.string()).catch([]),
  wlevelLow: z.number().int().min(0).max(90).catch(0),
  wlevelHigh: z.number().int().min(0).max(90).catch(90),
  useEquippedWeapon: zodBoolean(),

  // Same disease as the team `ref`: without `.catch(undefined)` a
  // malformed id fails the whole schema and the constructor deletes the
  // saved opt config. A well-typed but dangling id is dropped in
  // `validate` below.
  generatedBuildListId: z.string().optional().catch(undefined),
})

type ParsedPandoOptConfig = z.infer<typeof pandoOptConfigSchema>
export type PandoOptConfig = Omit<
  ParsedPandoOptConfig,
  'allow4pc' | 'allow2pc2pc' | 'statFilters'
> & {
  allow4pc: boolean
  allow2pc2pc: boolean
  statFilters: PandoStatFilters
}

/** M4b migration convention for the legacy `allowRainbow` boolean.
 * Pre-M4b saves have no `allow4pc`/`allow2pc2pc`:
 * - `allowRainbow: true` meant "no shape restriction" (every build shape
 *   passed, subject only to the pin lists), so it migrates to all three
 *   modes on;
 * - `allowRainbow: false` (also the old default) meant "4+1/5pc only"
 *   (the old rainbow filter groups), so it migrates to `allow4pc` only,
 *   keeping the old behaviour bit-for-bit in shape terms.
 * A present boolean always wins; only a missing/malformed one is derived,
 * so a half-corrupt new save keeps the half that survived. `validate`
 * writes both booleans back, so migration happens once. */
function persistSetModes(raw: {
  allow4pc?: boolean
  allow2pc2pc?: boolean
  allowRainbow: boolean
}): { allow4pc: boolean; allow2pc2pc: boolean } {
  return {
    allow4pc: raw.allow4pc ?? true,
    allow2pc2pc: raw.allow2pc2pc ?? raw.allowRainbow,
  }
}

/** The one derivation from stored fields to the solver/UI set filter. */
export function setFilterConfigOf(
  optConfig: PandoOptConfig
): PandoSetFilterConfig {
  return {
    allow4pc: optConfig.allow4pc,
    allow2pc2pc: optConfig.allow2pc2pc,
    allowRainbow: optConfig.allowRainbow,
    exclusion: optConfig.artSetExclusion,
    ...(optConfig.requiredArtSet
      ? { requiredSet: optConfig.requiredArtSet }
      : {}),
    fourPcSets: optConfig.setFilter4,
    twoPcSets: optConfig.setFilter2,
  }
}

const storageHash = 'pandoOptConfig_'

export class PandoOptConfigDataManager extends DataManager<
  string,
  'pandoOptConfigs',
  PandoOptConfig,
  PandoOptConfig,
  ArtCharDatabase
> {
  constructor(database: ArtCharDatabase) {
    super(database, 'pandoOptConfigs')
    for (const key of this.database.storage.keys)
      if (key.startsWith(storageHash) && !this.set(key, {}))
        this.database.storage.remove(key)
  }
  override validate(obj: unknown): PandoOptConfig | undefined {
    const result = pandoOptConfigSchema.safeParse(obj)
    if (!result.success) return undefined

    const {
      statFilters: rawStatFilters,
      generatedBuildListId: rawGeneratedBuildListId,
      artExclusion: rawArtExclusion,
      weaponExclusion: rawWeaponExclusion,
      excludedLocations: rawExcludedLocations,
      sands,
      goblet,
      circlet,
      allow4pc: rawAllow4pc,
      allow2pc2pc: rawAllow2pc2pc,
      setFilter2: rawSetFilter2,
      setFilter4: rawSetFilter4,
      ...rest
    } = result.data

    // Oracle business logic: only ids/characters that still exist. The
    // oracle also drops self here, but a Pando config key is a generated
    // id, not a character key, so self is guarded at the filter site
    // (the optimized character's own location is never locked out).
    // Import order is chars -> arts -> pandoOptConfigs, so GOOD refs
    // already exist when this runs.
    const artExclusion = [...new Set(rawArtExclusion)].filter((id) =>
      this.database.arts.keys.includes(id)
    )
    const weaponExclusion = [...new Set(rawWeaponExclusion)].filter((id) =>
      this.database.weapons.keys.includes(id)
    )
    const excludedLocations = rawExcludedLocations.filter((lk) =>
      this.database.chars.get(this.database.chars.LocationToCharacterKey(lk))
    )

    const statFilters = rawStatFilters.flatMap((statFilter) => {
      // A row the schema could not parse at all drops alone.
      if (!statFilter) return []
      const { tag, value, isMax, disabled } = statFilter
      const q = validateValue(tag.q, pandoStatFilterStatKeys)
      // Drop only the garbage element; valid filters survive a bad save.
      if (!q) return []
      let qt =
        validateValue(tag.qt, pandoStatFilterStatQtKeys) ??
        pandoStatFilterStatQtKeys[0]
      // shield_/atkSPD_ have no final/base vocabulary in the formula
      // tag map (premod only); heal_/dmg_ and every group B key have
      // no meaningful base (final = premod for these % buckets).
      if (q === 'shield_' || q === 'atkSPD_') qt = 'premod'
      else if (
        (q === 'heal_' ||
          q === 'dmg_' ||
          q === 'incHeal_' ||
          q === 'moveSPD_' ||
          q === 'cdRed_' ||
          q === 'res_' ||
          q === 'reaction_dmg_') &&
        qt === 'base'
      )
        qt = 'final'
      // `ele` scopes dmg_ (optional) and res_ (required: an untagged
      // res_ read gathers no writer, so a missing/garbage element
      // drops the row instead of silently constraining ~0).
      let ele = q === 'dmg_' || q === 'res_' ? tag.ele : undefined
      if (ele) ele = validateValue(ele, allElementWithPhyKeys)
      if (q === 'res_' && !ele) return []
      let move = q === 'dmg_' ? tag.move : undefined
      if (move) move = validateValue(move, pandoStatFilterMoveKeys)
      // `reaction` scopes reaction_dmg_ only and is required there:
      // without a valid reaction there is no bucket to constrain.
      const reaction =
        q === 'reaction_dmg_'
          ? validateValue(tag.reaction, pandoStatFilterReactionKeys)
          : undefined
      if (q === 'reaction_dmg_' && !reaction) return []

      return [
        {
          tag: removeUndefinedFields({
            q,
            qt,
            ele,
            move,
            reaction,
          }) as PandoStatFilterTag,
          value,
          isMax,
          disabled,
        },
      ]
    })

    const generatedBuildListId =
      rawGeneratedBuildListId &&
      this.database.pandoGeneratedBuildList.get(rawGeneratedBuildListId)
        ? rawGeneratedBuildListId
        : undefined

    return {
      ...rest,
      // M4b modes (migration in `persistSetModes`); pin lists deduped so
      // the signature/UI never see the same set twice.
      ...persistSetModes({
        allow4pc: rawAllow4pc,
        allow2pc2pc: rawAllow2pc2pc,
        allowRainbow: rest.allowRainbow,
      }),
      setFilter2: [...new Set(rawSetFilter2)],
      setFilter4: [...new Set(rawSetFilter4)],
      sands: sands.length ? sands : [...artSlotMainKeys.sands],
      goblet: goblet.length ? goblet : [...artSlotMainKeys.goblet],
      circlet: circlet.length ? circlet : [...artSlotMainKeys.circlet],
      statFilters,
      artExclusion,
      weaponExclusion,
      excludedLocations,
      generatedBuildListId,
    }
  }
  new(data: Partial<PandoOptConfig> = {}) {
    const id = this.generateKey()
    this.set(id, { ...initialPandoOptConfig(), ...data })
    return id
  }
  newOrSetGeneratedBuildList(
    optConfigId: string,
    list: PandoGeneratedBuildList
  ) {
    const optConfig = this.get(optConfigId)
    if (!optConfig) {
      console.warn(`PandoOptConfig not found for ID: ${optConfigId}`)
      return false
    }
    const listId = optConfig.generatedBuildListId
    const generatedBuildList =
      listId && this.database.pandoGeneratedBuildList.get(listId)
    if (listId && generatedBuildList)
      return this.database.pandoGeneratedBuildList.set(listId, list)
    return this.set(optConfigId, {
      generatedBuildListId: this.database.pandoGeneratedBuildList.new(list),
    })
  }
}

const initialPandoOptConfig = (): PandoOptConfig => {
  const parsed = pandoOptConfigSchema.parse({})
  // Same defaults a pre-M4b save migrates to: 4+1 only.
  return { ...parsed, statFilters: [], ...persistSetModes(parsed) }
}

export function newPandoStatFilterTag(
  q: PandoStatFilterStatKey
): PandoStatFilterTag {
  return {
    q,
    qt: q === 'shield_' || q === 'atkSPD_' ? 'premod' : 'final',
    // Required dimensions start at the first whitelist value; the UI
    // dropdowns next to the label change them in place.
    ...(q === 'res_' ? { ele: allElementWithPhyKeys[0] } : {}),
    ...(q === 'reaction_dmg_'
      ? { reaction: pandoStatFilterReactionKeys[0] }
      : {}),
  }
}
