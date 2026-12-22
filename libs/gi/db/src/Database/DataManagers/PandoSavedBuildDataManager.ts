import {
  type ArtifactSlotKey,
  allArtifactSlotKeys,
  type CharacterKey,
  charKeyToLocCharKey,
  locCharKeyToCharKey,
} from '@genshin-optimizer/gi/consts'
import { getCharStat, getWeaponStat } from '@genshin-optimizer/gi/stats'
import { z } from 'zod'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import { DataManager } from '../DataManager'
import type { PandoArtIds } from './PandoGeneratedBuildListDataManager'
import { mainStatAssumptionLevelSchema } from './PandoOptConfigDataManager'

// Saved builds are user-kept copies of a generated (or equipped) loadout,
// stored one record per build (`pandoSavedBuild_<n>`) so one malformed
// entry can never take the others down with it. Unlike the generated
// list, dangling artifact/weapon ids are KEPT: the UI warns about pieces
// deleted from the inventory and `equipPandoBuild` reports them as
// missing instead of silently dropping them at load time.
const refIdSchema = z.string().optional().catch(undefined)
const artIdsSchema = z
  .object({
    flower: refIdSchema,
    plume: refIdSchema,
    sands: refIdSchema,
    goblet: refIdSchema,
    circlet: refIdSchema,
  })
  .catch({
    flower: undefined,
    plume: undefined,
    sands: undefined,
    goblet: undefined,
    circlet: undefined,
  })

const pandoSavedBuildSchema = z.object({
  name: z.string().catch(''),
  // Plain string + catch: an unknown/renamed character key must not kill
  // the entry; `forCharacter` simply never matches it.
  characterKey: z.string().catch(''),
  artIds: artIdsSchema,
  weaponId: refIdSchema,
  // Reference metadata captured at save time. `score` is the optimizer
  // value when the build was saved, not a live recomputation.
  score: z.number().optional().catch(undefined),
  targetLabel: z.string().optional().catch(undefined),
  createdAt: z.number().catch(0),
  mainStatAssumptionLevel: mainStatAssumptionLevelSchema
    .optional()
    .catch(undefined),
})

export type PandoSavedBuild = Omit<
  z.infer<typeof pandoSavedBuildSchema>,
  'characterKey'
> & { characterKey: CharacterKey | '' }
export type PandoSavedBuildCached = PandoSavedBuild & { id: string }

const storageHash = 'pandoSavedBuild_'

export class PandoSavedBuildDataManager extends DataManager<
  string,
  'pandoSavedBuilds',
  PandoSavedBuildCached,
  PandoSavedBuild,
  ArtCharDatabase
> {
  constructor(database: ArtCharDatabase) {
    super(database, 'pandoSavedBuilds')
    for (const key of this.database.storage.keys)
      if (key.startsWith(storageHash) && !this.set(key, {}))
        this.database.storage.remove(key)
  }

  override validate(obj: unknown): PandoSavedBuild | undefined {
    const result = pandoSavedBuildSchema.safeParse(obj)
    if (!result.success) return undefined
    return result.data as PandoSavedBuild
  }

  saveBuild(
    build: Omit<PandoSavedBuild, 'createdAt'> & { createdAt?: number }
  ) {
    const name = build.name.trim()
    if (!name || !build.characterKey) return undefined
    const id = this.generateKey()
    const ok = this.set(id, {
      ...build,
      name,
      createdAt: build.createdAt ?? Date.now(),
    })
    return ok ? id : undefined
  }

  renameBuild(id: string, name: string): boolean {
    const trimmed = name.trim()
    if (!trimmed || !this.get(id)) return false
    return this.set(id, { name: trimmed })
  }

  deleteBuild(id: string): boolean {
    return !!this.remove(id)
  }

  forCharacter(characterKey: CharacterKey): PandoSavedBuildCached[] {
    return this.values
      .filter((build) => build.characterKey === characterKey)
      .sort((a, b) => b.createdAt - a.createdAt)
  }
}

export interface PandoEquipSummary {
  /** Slots whose piece was taken from another character (swap). */
  swappedArtifacts: {
    slotKey: ArtifactSlotKey
    fromCharacterKey: CharacterKey
  }[]
  /** Slots skipped because the saved piece no longer exists (or is the
   * wrong slot); the currently equipped piece stays untouched. */
  missingArtifacts: ArtifactSlotKey[]
  /** Character the weapon was swapped with, if it was equipped elsewhere. */
  weaponSwappedWith?: CharacterKey
  /** Saved weapon id no longer exists in the inventory. */
  weaponMissing?: boolean
  /** Saved weapon exists but is the wrong weapon type for the character;
   * the weapon is not equipped, artifacts still are. */
  weaponTypeMismatch?: boolean
}

/**
 * Equip a build (saved or generated) onto a character in one tap.
 *
 * Artifact/weapon moves go through `arts.set`/`weapons.set` location
 * changes, whose `toCache` already swaps the displaced piece back to the
 * previous owner (or unequips it when the incoming piece was unowned),
 * so one item never has two owners and no character is left weaponless.
 * Missing pieces are skipped and reported, never a crash.
 */
export function equipPandoBuild(
  database: ArtCharDatabase,
  characterKey: CharacterKey,
  build: { artIds: PandoArtIds; weaponId?: string }
): PandoEquipSummary {
  const summary: PandoEquipSummary = {
    swappedArtifacts: [],
    missingArtifacts: [],
  }
  const locKey = charKeyToLocCharKey(characterKey)
  // Make sure the target character (and its default weapon) exists so
  // swaps have somewhere to land.
  database.chars.getWithInitWeapon(characterKey)

  for (const slotKey of allArtifactSlotKeys) {
    const artId = build.artIds[slotKey]
    if (!artId) continue
    const art = database.arts.get(artId)
    if (!art || art.slotKey !== slotKey) {
      summary.missingArtifacts.push(slotKey)
      continue
    }
    if (art.location && art.location !== locKey)
      summary.swappedArtifacts.push({
        slotKey,
        fromCharacterKey: locCharKeyToCharKey(art.location),
      })
    if (art.location !== locKey) database.arts.set(artId, { location: locKey })
  }

  const { weaponId } = build
  if (weaponId) {
    const weapon = database.weapons.get(weaponId)
    if (!weapon) summary.weaponMissing = true
    else if (
      getWeaponStat(weapon.key)?.weaponType !==
      getCharStat(characterKey).weaponType
    )
      summary.weaponTypeMismatch = true
    else {
      if (weapon.location && weapon.location !== locKey)
        summary.weaponSwappedWith = locCharKeyToCharKey(weapon.location)
      if (weapon.location !== locKey)
        database.weapons.set(weaponId, { location: locKey })
    }
  }
  return summary
}
