// Beta character generated from Lunaris data (see tools/lunaris-sync).
// Talent damage formulas use exact Lunaris multiplier tables; passive and
// constellation mechanics are not auto-modeled yet.
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { infoMut } from '@genshin-optimizer/gi/wr'
import { CharacterSheet } from '../CharacterSheet'
import { charTemplates } from '../charTemplates'
import { dataObjForCharacterSheet, dmgNode } from '../dataUtil'
import type { TalentSheet } from '../ICharacterSheet.d'

const key: CharacterKey = 'Qingping'
const ct = charTemplates(key)

const dmgFormulas = {
  normal0: dmgNode(
    'atk',
    [
      0.4461, 0.4796, 0.5131, 0.5577, 0.5911, 0.6246, 0.6692, 0.7138, 0.7584,
      0.803, 0.8477, 0.8923, 0.948, 1.0038, 1.0596,
    ],
    'normal'
  ),
  normal1: dmgNode(
    'atk',
    [
      0.3688, 0.3964, 0.4241, 0.461, 0.4886, 0.5163, 0.5532, 0.5901, 0.6269,
      0.6638, 0.7007, 0.7376, 0.7837, 0.8298, 0.8759,
    ],
    'normal'
  ),
  normal2: dmgNode(
    'atk',
    [
      0.5923, 0.6367, 0.6811, 0.7404, 0.7848, 0.8292, 0.8884, 0.9477, 1.0069,
      1.0661, 1.1253, 1.1846, 1.2586, 1.3326, 1.4067,
    ],
    'normal'
  ),
  normal3: dmgNode(
    'atk',
    [
      1.3224, 1.4216, 1.5208, 1.653, 1.7522, 1.8514, 1.9836, 2.1158, 2.2481,
      2.3803, 2.5126, 2.6448, 2.8101, 2.9754, 3.1407,
    ],
    'normal'
  ),
  normal5: dmgNode(
    'atk',
    [
      0.5683, 0.6145, 0.6608, 0.7269, 0.7731, 0.826, 0.8987, 0.9714, 1.0441,
      1.1234, 1.2027, 1.282, 1.3612, 1.4405, 1.5198,
    ],
    'normal'
  ),
  normal6: dmgNode(
    'atk',
    [
      1.1363, 1.2288, 1.3213, 1.4535, 1.5459, 1.6516, 1.797, 1.9423, 2.0877,
      2.2462, 2.4048, 2.5634, 2.7219, 2.8805, 3.039,
    ],
    'normal'
  ),
  skill0: dmgNode(
    'atk',
    [
      0.768, 0.8256, 0.8832, 0.96, 1.0176, 1.0752, 1.152, 1.2288, 1.3056,
      1.3824, 1.4592, 1.536, 1.632, 1.728, 1.824,
    ],
    'skill'
  ),
  skill1: dmgNode(
    'atk',
    [
      1.2, 1.29, 1.38, 1.5, 1.59, 1.68, 1.8, 1.92, 2.04, 2.16, 2.28, 2.4, 2.55,
      2.7, 2.85,
    ],
    'skill'
  ),
  skill2: dmgNode(
    'atk',
    [
      2.24, 2.408, 2.576, 2.8, 2.968, 3.136, 3.36, 3.584, 3.808, 4.032, 4.256,
      4.48, 4.76, 5.04, 5.32,
    ],
    'skill'
  ),
  burst0: dmgNode(
    'atk',
    [
      1.968, 2.1156, 2.2632, 2.46, 2.6076, 2.7552, 2.952, 3.1488, 3.3456,
      3.5424, 3.7392, 3.936, 4.182, 4.428, 4.674,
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
        {
          node: infoMut(dmgFormulas.normal3, {
            name: ct.chg('auto.skillParams.3'),
          }),
        },
        { node: infoMut(dmgFormulas.normal5, { name: ct.chg('auto.skillParams.5') }) },
        {
          node: infoMut(dmgFormulas.normal6, {
            name: ct.chg('auto.skillParams.6'),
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
          node: infoMut(dmgFormulas.skill1, { name: ct.chg('skill.skillParams.1') }),
        },
        {
          node: infoMut(dmgFormulas.skill2, {
            name: ct.chg('skill.skillParams.2'),
          }),
        },
      ],
    },
  ]),
  burst: ct.talentTem('burst', [
    {
      fields: [
        { node: infoMut(dmgFormulas.burst0, { name: ct.chg('burst.skillParams.0') }) },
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
