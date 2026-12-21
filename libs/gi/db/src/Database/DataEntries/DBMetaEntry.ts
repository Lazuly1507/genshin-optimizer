import type { Database } from '@genshin-optimizer/common/database'
import {
  allGenderKeys,
  type GenderKey,
  isCharacterKey,
} from '@genshin-optimizer/gi/consts'
import type { IGOOD } from '@genshin-optimizer/gi/good'
import { z } from 'zod'
import type { ArtCharDatabase } from '../ArtCharDatabase'
import { DataEntry } from '../DataEntry'
import type { IGO, ImportResult } from '../exim'

// Schema with defaults - single source of truth
// Uses .catch() to provide fallback values for invalid data
const createDbMetaSchema = (defaultName: string) =>
  z.object({
    name: z.string().catch(defaultName),
    lastEdit: z.number().catch(0),
    gender: z
      .enum(allGenderKeys as unknown as [GenderKey, ...GenderKey[]])
      .catch('F'),
    optCharKey: z
      .string()
      .optional()
      .transform((k) => (k && isCharacterKey(k) ? k : undefined)),
    // Last team open in /optimize (team-UI step 2). A hint only: the page
    // re-resolves it against the URL character and the teams that still
    // exist, so a stale/deleted id or an old save without it is harmless.
    // The setup tab itself lives in the URL query, not here, so a link
    // from /characters always lands on that character's tab.
    optTeamId: z.string().optional().catch(undefined),
  })

// Type derived from schema
export type IDBMeta = z.infer<ReturnType<typeof createDbMetaSchema>>

export class DBMetaEntry extends DataEntry<
  'dbMeta',
  'dbMeta',
  IDBMeta,
  IDBMeta
> {
  constructor(database: ArtCharDatabase) {
    const defaultName = (db: Database) => `Database ${db.storage.getDBIndex()}`
    super(
      database,
      'dbMeta',
      (db) => createDbMetaSchema(defaultName(db)).parse({}),
      'dbMeta'
    )
  }
  override validate(obj: unknown): IDBMeta | undefined {
    const defaultName = `Database ${this.database.storage.getDBIndex()}`
    const result = createDbMetaSchema(defaultName).safeParse(obj)
    return result.success ? result.data : undefined
  }
  override importGOOD(go: IGO & IGOOD, _result: ImportResult): void {
    const data = go[this.dataKey]
    if (data) {
      // Don't copy over lastEdit data
      const { lastEdit, ...rest } = data as IDBMeta
      this.set(rest)
    }
  }
}
