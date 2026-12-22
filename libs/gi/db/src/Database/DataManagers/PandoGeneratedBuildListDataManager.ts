import { objKeyMap } from '@genshin-optimizer/common/util'
import {
  type ArtifactSlotKey,
  allArtifactSlotKeys,
} from '@genshin-optimizer/gi/consts'
import { z } from 'zod'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import { mainStatAssumptionLevelSchema } from './PandoOptConfigDataManager'
import { DataManager } from '../DataManager'

// Per-ref `.catch(undefined)`: one malformed slot id drops only that
// slot, and a malformed `weaponId` only the weapon. Before, a bad slot
// wiped all five ids via the object catch, and a bad `weaponId` failed
// the build, which the list-level `.catch([])` turned into losing every
// generated build. Dangling-but-well-typed ids are dropped in `validate`.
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

const pandoGeneratedBuildSchema = z.object({
  // Per-entry catch: one malformed score must not wipe the whole list
  // via the array-level `.catch([])` below.
  value: z.number().catch(0),
  weaponId: refIdSchema,
  artIds: artIdsSchema,
})

export type PandoGeneratedBuild = z.infer<typeof pandoGeneratedBuildSchema>
export type PandoArtIds = Record<ArtifactSlotKey, string | undefined>

const pandoGeneratedBuildListSchema = z.object({
  builds: z.array(pandoGeneratedBuildSchema).catch([]),
  buildDate: z.number().int().catch(0),
  // M2.5d config signature at Generate time (see `optSignature` in the
  // optimize page). Optional + `.catch(undefined)`: a pre-M2.5d list, or a
  // malformed signature, keeps every build and simply shows no stale
  // banner -- never a crash, never a deletion.
  configSignature: z.string().optional().catch(undefined),
  // Assumption level the builds were scored under; snapshot, not live.
  mainStatAssumptionLevel: mainStatAssumptionLevelSchema
    .optional()
    .catch(undefined),
})

export type PandoGeneratedBuildList = z.infer<
  typeof pandoGeneratedBuildListSchema
>

const storageHash = 'pandoGeneratedBuildList_'

export class PandoGeneratedBuildListDataManager extends DataManager<
  string,
  'pandoGeneratedBuildList',
  PandoGeneratedBuildList,
  PandoGeneratedBuildList,
  ArtCharDatabase
> {
  constructor(database: ArtCharDatabase) {
    super(database, 'pandoGeneratedBuildList')
    for (const key of this.database.storage.keys)
      if (key.startsWith(storageHash) && !this.set(key, {}))
        this.database.storage.remove(key)
  }

  override validate(obj: unknown): PandoGeneratedBuildList | undefined {
    const result = pandoGeneratedBuildListSchema.safeParse(obj)
    if (!result.success) return undefined

    const { builds: rawBuilds, buildDate, configSignature, mainStatAssumptionLevel } =
      result.data

    const builds: PandoGeneratedBuild[] = rawBuilds.map((build) => {
      const { artIds: artIdsRaw, value } = build
      let { weaponId } = build

      if (weaponId && !this.database.weapons.get(weaponId)) weaponId = undefined

      const artIds = objKeyMap(allArtifactSlotKeys, (slotKey) =>
        this.database.arts.get(artIdsRaw[slotKey])?.slotKey === slotKey
          ? artIdsRaw[slotKey]
          : undefined
      )

      return { artIds, weaponId, value }
    })

    return {
      builds,
      buildDate,
      configSignature,
      mainStatAssumptionLevel,
    }
  }

  new(data: PandoGeneratedBuildList) {
    const id = this.generateKey()
    this.set(id, { ...data })
    return id
  }

  /** Remove one generated build by its index in the stored list. */
  removeGeneratedBuild(listId: string, index: number): boolean {
    const list = this.get(listId)
    if (!list || index < 0 || index >= list.builds.length) return false
    return this.set(listId, {
      builds: list.builds.filter((_, i) => i !== index),
    })
  }

  /** Clear the temporary generated results, keeping date/signature. */
  clearGeneratedBuilds(listId: string): boolean {
    if (!this.get(listId)) return false
    return this.set(listId, { builds: [] })
  }
}
