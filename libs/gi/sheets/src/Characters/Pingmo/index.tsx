// Beta character generated from Lunaris data (see tools/lunaris-sync).
// Talent damage formulas use exact Lunaris multiplier tables; passive and
// constellation mechanics are not auto-modeled yet.
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { infoMut } from '@genshin-optimizer/gi/wr'
import { CharacterSheet } from '../CharacterSheet'
import { charTemplates } from '../charTemplates'
import { dataObjForCharacterSheet, dmgNode } from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'Pingmo'
const ct = charTemplates(key)

const dmgFormulas = {
  normal0: dmgNode(
    'atk',
    [
      0.4264, 0.4611, 0.4958, 0.5454, 0.5801, 0.6198, 0.6743, 0.7289, 0.7834,
      0.8429, 0.9024, 0.9619, 1.0214, 1.0809, 1.1404,
    ],
    'normal'
  ),
  normal1: dmgNode(
    'atk',
    [
      0.4294, 0.4643, 0.4993, 0.5492, 0.5841, 0.6241, 0.679, 0.7339, 0.7888,
      0.8488, 0.9087, 0.9686, 1.0285, 1.0884, 1.1483,
    ],
    'normal'
  ),
  normal2: dmgNode(
    'atk',
    [
      0.1709, 0.1848, 0.1987, 0.2186, 0.2325, 0.2484, 0.2702, 0.2921, 0.3139,
      0.3378, 0.3616, 0.3855, 0.4093, 0.4332, 0.457,
    ],
    'normal'
  ),
  normal3: dmgNode(
    'atk',
    [
      0.5966, 0.6452, 0.6938, 0.7631, 0.8117, 0.8672, 0.9435, 1.0198, 1.0961,
      1.1794, 1.2626, 1.3459, 1.4291, 1.5124, 1.5956,
    ],
    'normal'
  ),
  normal4: dmgNode(
    'atk',
    [
      0.7377, 0.7977, 0.8578, 0.9436, 1.0036, 1.0722, 1.1666, 1.261, 1.3553,
      1.4582, 1.5612, 1.6641, 1.767, 1.87, 1.9729,
    ],
    'normal'
  ),
  normal5: dmgNode(
    'atk',
    [
      1.0389, 1.1234, 1.208, 1.3288, 1.4134, 1.51, 1.6429, 1.7758, 1.9086,
      2.0536, 2.1986, 2.3435, 2.4885, 2.6334, 2.7784,
    ],
    'normal'
  ),
  normal7: dmgNode(
    'atk',
    [
      0.6393, 0.6914, 0.7434, 0.8177, 0.8698, 0.9293, 1.011, 1.0928, 1.1746,
      1.2638, 1.353, 1.4422, 1.5314, 1.6206, 1.7098,
    ],
    'normal'
  ),
  normal8: dmgNode(
    'atk',
    [
      1.2784, 1.3824, 1.4865, 1.6351, 1.7392, 1.8581, 2.0216, 2.1851, 2.3486,
      2.527, 2.7054, 2.8838, 3.0622, 3.2405, 3.4189,
    ],
    'normal'
  ),
  skill0: dmgNode(
    'atk',
    [
      0.984, 1.0578, 1.1316, 1.23, 1.3038, 1.3776, 1.476, 1.5744, 1.6728,
      1.7712, 1.8696, 1.968, 2.091, 2.214, 2.337,
    ],
    'skill'
  ),
  skill2: dmgNode(
    'atk',
    [
      0.7296, 0.7843, 0.839, 0.912, 0.9667, 1.0214, 1.0944, 1.1674, 1.2403,
      1.3133, 1.3862, 1.4592, 1.5504, 1.6416, 1.7328,
    ],
    'skill'
  ),
  skill3: dmgNode(
    'atk',
    [
      0.324, 0.3483, 0.3726, 0.405, 0.4293, 0.4536, 0.486, 0.5184, 0.5508,
      0.5832, 0.6156, 0.648, 0.6885, 0.729, 0.7695,
    ],
    'skill'
  ),
  burst0: dmgNode(
    'atk',
    [
      2.12, 2.279, 2.438, 2.65, 2.809, 2.968, 3.18, 3.392, 3.604, 3.816, 4.028,
      4.24, 4.505, 4.77, 5.035,
    ],
    'burst'
  ),
  burst1: dmgNode(
    'atk',
    [
      1.26, 1.3545, 1.449, 1.575, 1.6695, 1.764, 1.89, 2.016, 2.142, 2.268,
      2.394, 2.52, 2.6775, 2.835, 2.9925,
    ],
    'burst'
  ),
  burst2: dmgNode(
    'atk',
    [
      1.26, 1.3545, 1.449, 1.575, 1.6695, 1.764, 1.89, 2.016, 2.142, 2.268,
      2.394, 2.52, 2.6775, 2.835, 2.9925,
    ],
    'burst'
  ),
  burst3: dmgNode(
    'atk',
    [
      1.54, 1.6555, 1.771, 1.925, 2.0405, 2.156, 2.31, 2.464, 2.618, 2.772,
      2.926, 3.08, 3.2725, 3.465, 3.6575,
    ],
    'burst'
  ),
}

export const data = dataObjForCharacterSheet(key, { beta: dmgFormulas }, {})

const sheet: TalentSheet = {
  auto: ct.talentTem('auto', [
    {
      fields: [
        { node: infoMut(dmgFormulas.normal0, { name: ct.chg('auto.skillParams.0') }) },
        { node: infoMut(dmgFormulas.normal1, { name: ct.chg('auto.skillParams.1') }) },
        { node: infoMut(dmgFormulas.normal2, { name: ct.chg('auto.skillParams.2') }) },
        { node: infoMut(dmgFormulas.normal3, { name: ct.chg('auto.skillParams.3') }) },
        { node: infoMut(dmgFormulas.normal4, { name: ct.chg('auto.skillParams.4') }) },
        {
          node: infoMut(dmgFormulas.normal5, {
            name: ct.chg('auto.skillParams.5'),
          }),
        },
        { node: infoMut(dmgFormulas.normal7, { name: ct.chg('auto.skillParams.7') }) },
        {
          node: infoMut(dmgFormulas.normal8, {
            name: ct.chg('auto.skillParams.8'),
          }),
        },
      ],
    },
  ]),
  skill: ct.talentTem('skill', [
    {
      fields: [
        { node: infoMut(dmgFormulas.skill0, { name: ct.chg('skill.skillParams.0') }) },
        {
          node: infoMut(dmgFormulas.skill2, {
            name: ct.chg('skill.skillParams.2'),
          }),
        },
        {
          node: infoMut(dmgFormulas.skill3, {
            name: ct.chg('skill.skillParams.3'),
          }),
        },
      ],
    },
  ]),
  burst: ct.talentTem('burst', [
    {
      fields: [
        { node: infoMut(dmgFormulas.burst0, { name: ct.chg('burst.skillParams.0') }) },
        {
          node: infoMut(dmgFormulas.burst1, {
            name: ct.chg('burst.skillParams.1'),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst2, {
            name: ct.chg('burst.skillParams.2'),
          }),
        },
        {
          node: infoMut(dmgFormulas.burst3, {
            name: ct.chg('burst.skillParams.3'),
          }),
        },
      ],
    },
  ]),
  passive1: ct.talentTem('passive1', []),
  passive2: ct.talentTem('passive2', []),
  passive3: ct.talentTem('passive3', []),
  lockedPassive: ct.talentTem('lockedPassive', []),
  constellation1: ct.talentTem('constellation1', []),
  constellation2: ct.talentTem('constellation2', []),
  constellation3: ct.talentTem('constellation3', []),
  constellation4: ct.talentTem('constellation4', []),
  constellation5: ct.talentTem('constellation5', []),
  constellation6: ct.talentTem('constellation6', []),
}

export default new CharacterSheet(sheet, data)
