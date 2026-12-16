import type { ArtifactSetKey } from '@genshin-optimizer/gi/consts'
import { cmpGE } from '@genshin-optimizer/pando/engine'
import { allBoolConditionals, ownBuff, percent } from '../util'
import { artCount, registerArt } from './util'

const key: ArtifactSetKey = 'EpochalAdvent',
  count = artCount(key)
const { undyingRadiance } = allBoolConditionals(key)

export default registerArt(
  key,
  ownBuff.premod.atk_.add(cmpGE(count, 2, percent(0.18))),
  ownBuff.premod.critRate_.cryo.add(
    undyingRadiance.ifOn(cmpGE(count, 4, percent(0.2)))
  ),
  ownBuff.premod.critRate_.stellarconduct.add(
    undyingRadiance.ifOn(cmpGE(count, 4, percent(0.2)))
  ),
  ownBuff.premod.critRate_.stellarswirl.add(
    undyingRadiance.ifOn(cmpGE(count, 4, percent(0.2)))
  )
)
