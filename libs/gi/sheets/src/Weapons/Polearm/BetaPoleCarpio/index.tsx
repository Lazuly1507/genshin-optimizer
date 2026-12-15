import type { WeaponKey } from '@genshin-optimizer/gi/consts'
import { allElementKeys } from '@genshin-optimizer/gi/consts'
import {
  equal,
  greaterEq,
  infoMut,
  input,
  subscript,
  target,
  unequal,
} from '@genshin-optimizer/gi/wr'
import { cond, st, stg, trans } from '../../../SheetUtil'
import { wielderIsLiyue } from '../../betaWeaponUtil'
import type { IWeaponSheet } from '../../IWeaponSheet'
import { dataObjForWeaponSheet } from '../../util'
import { headerTemplate, WeaponSheet } from '../../WeaponSheet'

// Beta polearm 13518 (Lunaris Unreleased 7.3.50, icon Pole_Carpio).
// No official name yet; display name is temporary ("Adeptal Melody (BETA)").
// Adeptal Melody: ATK% after Skill/Burst. Adeptal Cadence: Elemental DMG
// Bonus% (per-element dmg_ bucket, physical excluded) when a party member
// hits with Normal/Charged/Plunging. If the wielder is from Liyue, nearby
// party members receive 100% of both bonuses (teamBuff, wielder excluded
// because the self buff already applies). Energy regeneration is utility.
const key: WeaponKey = 'BetaPoleCarpio'
const [, trm] = trans('weapon', key)

const melodyArr = [-1, 0.2, 0.25, 0.3, 0.35, 0.4]
const cadenceArr = [-1, 0.2, 0.27, 0.34, 0.41, 0.48]

const [condMelodyPath, condMelody] = cond(key, 'adeptalMelody')
const [condCadencePath, condCadence] = cond(key, 'adeptalCadence')

const melodyAtk_ = equal(
  condMelody,
  'on',
  subscript(input.weapon.refinement, melodyArr)
)
// Fresh node per element: infoMut mutates node.info in place, so sharing
// one node (or shallow-spreading it) across elements makes every display
// field inherit the last element's path (the "7x Dendro DMG Bonus" bug).
const makeCadenceDmg_ = () =>
  equal(condCadence, 'on', subscript(input.weapon.refinement, cadenceArr))
const cadenceEleNodes = Object.fromEntries(
  allElementKeys.map((ele) => [`${ele}_dmg_`, makeCadenceDmg_()])
)
// Single display row for the whole Elemental DMG Bonus, localized label.
const cadenceDmgDisp = infoMut(makeCadenceDmg_(), {
  name: trm('betaUi.cadenceEleDmg'),
  unit: '%',
})

// Team share: only when the wielder is Liyue, and not to the wielder again.
const teamMelodyAtk_ = greaterEq(
  wielderIsLiyue,
  1,
  unequal(input.charKey, target.charKey, melodyAtk_)
)
const makeTeamCadenceDmg_ = () =>
  greaterEq(
    wielderIsLiyue,
    1,
    unequal(input.charKey, target.charKey, makeCadenceDmg_())
  )
const teamCadenceEleNodes = Object.fromEntries(
  allElementKeys.map((ele) => [`${ele}_dmg_`, makeTeamCadenceDmg_()])
)
const teamCadenceDmgDisp = infoMut(makeTeamCadenceDmg_(), {
  name: trm('betaUi.cadenceEleDmg'),
  unit: '%',
  isTeamBuff: true,
})

const data = dataObjForWeaponSheet(key, {
  premod: {
    atk_: melodyAtk_,
    ...cadenceEleNodes,
  },
  teamBuff: {
    premod: {
      atk_: teamMelodyAtk_,
      ...teamCadenceEleNodes,
    },
  },
})

const sheet: IWeaponSheet = {
  document: [
    {
      value: condMelody,
      path: condMelodyPath,
      teamBuff: true,
      header: headerTemplate(key, st('conditional')),
      name: trm('betaUi.melodyCond'),
      states: {
        on: {
          fields: [
            { node: melodyAtk_ },
            {
              node: infoMut(teamMelodyAtk_, {
                path: 'atk_',
                isTeamBuff: true,
              }),
            },
            { text: stg('duration'), value: 20, unit: 's' },
            { text: trm('betaUi.liyueTeamNote') },
          ],
        },
      },
    },
    {
      value: condCadence,
      path: condCadencePath,
      teamBuff: true,
      header: headerTemplate(key, st('conditional')),
      name: trm('betaUi.cadenceCond'),
      states: {
        on: {
          fields: [
            { node: cadenceDmgDisp },
            { node: teamCadenceDmgDisp },
            { text: trm('betaUi.energyRegen'), value: 2 },
            { text: stg('duration'), value: 4, unit: 's' },
            { text: trm('betaUi.liyueTeamNote') },
          ],
        },
      },
    },
  ],
}
export default new WeaponSheet(sheet, data)
