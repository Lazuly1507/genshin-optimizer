import type { WeaponKey } from '@genshin-optimizer/gi/consts'
import {
  equal,
  infoMut,
  input,
  min,
  prod,
  subscript,
  sum,
  target,
  unequal,
} from '@genshin-optimizer/gi/wr'
import { cond, st, stg, trans } from '../../../SheetUtil'
import { wielderIsLiyue } from '../../betaWeaponUtil'
import type { IWeaponSheet } from '../../IWeaponSheet'
import { dataObjForWeaponSheet } from '../../util'
import { headerTemplate, WeaponSheet } from '../../WeaponSheet'

// Beta polearm 13519 (Lunaris Unreleased 7.3.50, icon Pole_Jiegui).
// No official name yet; display name is temporary ("Geo Contract (BETA)").
// HP% is always on. Geo Contract (after creating a Shield): the wielder and
// the active character deal increased DMG per 1,000 Max HP of the wielder,
// capped; a Liyue wielder increases that bonus by a further 50% (applied
// after the cap, following the ZH wording). "造成的伤害提高X%" is modeled
// as DMG Bonus% (all_dmg_ bucket) following the established precedent; this
// bucket is not 100% certain until release. It is NOT flat/base DMG and NOT
// an independent multiplier in this model.
const key: WeaponKey = 'BetaPoleJiegui'
const [, trm] = trans('weapon', key)

const hpArr = [-1, 0.16, 0.2, 0.24, 0.28, 0.32]
const per1000Arr = [-1, 0.007, 0.00875, 0.0105, 0.01225, 0.014]
const capArr = [-1, 0.28, 0.35, 0.42, 0.49, 0.56]

const hp_ = subscript(input.weapon.refinement, hpArr)

const [condContractPath, condContract] = cond(key, 'geoContract')
const contractBase = min(
  prod(
    subscript(input.weapon.refinement, per1000Arr, { unit: '%' }),
    input.total.hp,
    1 / 1000
  ),
  subscript(input.weapon.refinement, capArr, { unit: '%' })
)
// Liyue wielder: bonus increased by 50% (x1.5), automatic via char region.
const contractDmg_ = equal(
  condContract,
  'on',
  prod(contractBase, sum(1, prod(0.5, wielderIsLiyue)))
)
// Active character share (teamBuff): applies when the active character is
// someone other than the wielder; the wielder is covered by the self buff.
const teamContractDmg_ = equal(
  input.activeCharKey,
  target.charKey,
  unequal(input.charKey, target.charKey, contractDmg_)
)

const data = dataObjForWeaponSheet(key, {
  premod: {
    hp_,
    all_dmg_: contractDmg_,
  },
  teamBuff: {
    premod: {
      all_dmg_: teamContractDmg_,
    },
  },
})

const sheet: IWeaponSheet = {
  document: [
    {
      header: headerTemplate(key, st('base')),
      fields: [{ node: hp_ }],
    },
    {
      value: condContract,
      path: condContractPath,
      teamBuff: true,
      header: headerTemplate(key, st('conditional')),
      name: trm('betaUi.contractCond'),
      states: {
        on: {
          fields: [
            { node: infoMut(contractDmg_, { path: 'all_dmg_' }) },
            {
              node: infoMut(teamContractDmg_, {
                path: 'all_dmg_',
                isTeamBuff: true,
              }),
            },
            { text: stg('duration'), value: 20, unit: 's' },
            { text: trm('betaUi.liyueNote') },
          ],
        },
      },
    },
  ],
}
export default new WeaponSheet(sheet, data)
