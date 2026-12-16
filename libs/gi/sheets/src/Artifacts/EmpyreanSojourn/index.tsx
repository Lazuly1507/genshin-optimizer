import type { ArtifactSetKey } from '@genshin-optimizer/gi/consts'
import type { Data } from '@genshin-optimizer/gi/wr'
import { greaterEq, input } from '@genshin-optimizer/gi/wr'
import { ArtifactSheet, setHeaderTemplate } from '../ArtifactSheet'
import { dataObjForArtifactSheet } from '../dataUtil'
import type { SetEffectSheet } from '../IArtifactSheet'

const key: ArtifactSetKey = 'EmpyreanSojourn'
const setHeader = setHeaderTemplate(key)

const set2_enerRech_ = greaterEq(input.artSet[key], 2, 0.2)
// 4pc is unconditional in 7.3. The Xiao Lanterns line is a future blessing
// teaser, not a current condition, so no tick and no extra effect modeled.
const set4_skill_dmg_ = greaterEq(input.artSet[key], 4, 0.25)
const set4_burst_dmg_ = greaterEq(input.artSet[key], 4, 0.25)

export const data: Data = dataObjForArtifactSheet(key, {
  premod: {
    enerRech_: set2_enerRech_,
    skill_dmg_: set4_skill_dmg_,
    burst_dmg_: set4_burst_dmg_,
  },
})

const sheet: SetEffectSheet = {
  2: {
    document: [{ header: setHeader(2), fields: [{ node: set2_enerRech_ }] }],
  },
  4: {
    document: [
      {
        header: setHeader(4),
        fields: [{ node: set4_skill_dmg_ }, { node: set4_burst_dmg_ }],
      },
    ],
  },
}
export default new ArtifactSheet(sheet, data)
