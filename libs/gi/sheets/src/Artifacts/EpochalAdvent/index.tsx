import type { ArtifactSetKey } from '@genshin-optimizer/gi/consts'
import type { Data } from '@genshin-optimizer/gi/wr'
import { equal, greaterEq, input } from '@genshin-optimizer/gi/wr'
import { cond, trans } from '../../SheetUtil'
import { ArtifactSheet, setHeaderTemplate } from '../ArtifactSheet'
import { dataObjForArtifactSheet } from '../dataUtil'
import type { SetEffectSheet } from '../IArtifactSheet'

const key: ArtifactSetKey = 'EpochalAdvent'
const setHeader = setHeaderTemplate(key)
const [, trm] = trans('artifact', key)

const set2_atk_ = greaterEq(input.artSet[key], 2, 0.18)

// Undying Radiance: held while at least 1 Starspark remains. Starsparks are
// gained on Normal Attack / Skill / Burst use (no hit or ICD stated) and only
// drain 1 per 3s while on-field, so off-field the effect simply persists.
// Cryo DMG CRIT Rate +20%, plus a further +20% when that DMG is Stellar
// Glimmer (Stellar-Conduct / Stellar Swirl) reaction DMG: 40% total there.
const [condUndyingPath, condUndying] = cond(key, 'undyingRadiance')
const set4_cryo_critRate_ = greaterEq(
  input.artSet[key],
  4,
  equal(condUndying, 'on', 0.2)
)
const set4_stellar_critRate_ = greaterEq(
  input.artSet[key],
  4,
  equal(condUndying, 'on', 0.2)
)

export const data: Data = dataObjForArtifactSheet(key, {
  premod: {
    atk_: set2_atk_,
    cryo_critRate_: set4_cryo_critRate_,
    stellarconduct_critRate_: set4_stellar_critRate_,
    stellarswirl_critRate_: set4_stellar_critRate_,
  },
})

const sheet: SetEffectSheet = {
  2: {
    document: [{ header: setHeader(2), fields: [{ node: set2_atk_ }] }],
  },
  4: {
    document: [
      {
        header: setHeader(4),
        path: condUndyingPath,
        value: condUndying,
        name: trm('condName'),
        states: {
          on: {
            fields: [
              { node: set4_cryo_critRate_ },
              { node: set4_stellar_critRate_ },
            ],
          },
        },
      },
    ],
  },
}
export default new ArtifactSheet(sheet, data)
