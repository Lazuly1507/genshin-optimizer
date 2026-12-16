import {
  type ArtifactSetKey,
  allElementKeys,
} from '@genshin-optimizer/gi/consts'
import { cmpGE } from '@genshin-optimizer/pando/engine'
import {
  allBoolConditionals,
  ownBuff,
  percent,
  target,
  teamBuff,
} from '../util'
import { artCount, registerArt } from './util'

const key: ArtifactSetKey = 'EmpyreanSojourn',
  count = artCount(key)
const { set4Beta } = allBoolConditionals(key)

// Beta 7.3.50 (Unreleased) 4pc team effect, mirroring the WR sheet:
// nearby Enlightened (启玄) party members gain 30% All Elemental DMG
// Bonus for 10s when the equipping character's Skill/Burst hits, even
// off-field; same-name sets do not stack (addOnce). Manual tick,
// default off. Recipient gate: target.common.enlightened (set in
// data/char/util.ts from the same Enlightened list as the WR sheet).
export default registerArt(
  key,
  ownBuff.premod.enerRech_.add(cmpGE(count, 2, percent(0.2))),
  ownBuff.premod.dmg_.skill.add(cmpGE(count, 4, percent(0.25))),
  ownBuff.premod.dmg_.burst.add(cmpGE(count, 4, percent(0.25))),
  // All Elemental DMG Bonus: each element's dmg_ bucket, not Physical.
  ...allElementKeys.flatMap((ele) =>
    teamBuff.premod.dmg_[ele].addOnce(
      key,
      set4Beta.ifOn(cmpGE(count, 4, percent(0.3))),
      // destMul: recipient gate, applied per destination member.
      cmpGE(target.common.enlightened, 1, 1)
    )
  )
)
