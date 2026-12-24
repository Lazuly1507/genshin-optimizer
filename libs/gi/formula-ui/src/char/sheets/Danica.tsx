import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Danica'
const ct = charTemplates(key)
const formula = formulas.Danica
const cond = conditionals.Danica

const anchorTitles = [
  'anchorNormalField0',
  'anchorNormalField1',
  'anchorNormalField2',
  'anchorNormalField3',
] as const
const anchorFields = [
  formula.skill_anchorNormal_0,
  formula.skill_anchorNormal_1,
  formula.skill_anchorNormal_2,
  formula.skill_anchorNormal_3,
].map(({ tag }, i) => ({ title: ct.ch(anchorTitles[i]), fieldRef: tag }))

const sheet: UISheet<TalentSheetElementKey> = {
  auto: ct.talentTem('auto', [
    {
      type: 'text',
      text: ct.chg('auto.fields.normal'),
    },
    {
      type: 'fields',
      fields: [
        formula.normal_0,
        formula.normal_1,
        formula.normal_2,
        formula.normal_3,
      ].map(({ tag }, i) => ({
        title: ct.chg(`auto.skillParams.${i}`),
        fieldRef: tag,
      })),
    },
    {
      type: 'text',
      text: ct.chg('auto.fields.charged'),
    },
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('auto.skillParams.4'),
          fieldRef: formula.charged_cyclic.tag,
        },
        {
          title: ct.chg('auto.skillParams.5'),
          fieldRef: formula.charged_final.tag,
        },
        {
          title: ct.chg('auto.skillParams.6'),
          fieldRef: formula.charged_stamina.tag,
        },
        {
          title: ct.chg('auto.skillParams.7'),
          unit: 's',
          fieldRef: formula.charged_maxDuration.tag,
        },
      ],
    },
    {
      type: 'text',
      text: ct.chg('auto.fields.plunging'),
    },
    {
      type: 'fields',
      fields: [
        {
          title: stg('plunging.dmg'),
          fieldRef: formula.plunging_dmg.tag,
        },
        {
          title: stg('plunging.low'),
          fieldRef: formula.plunging_low.tag,
        },
        {
          title: stg('plunging.high'),
          fieldRef: formula.plunging_high.tag,
        },
      ],
    },
  ]),
  skill: ct.talentTem('skill', [
    // Attendant Form: unset = no form; Royal Guard from Will to
    // Protect, Cleaner from Will to Purge.
    charConditionalDocument(key, cond.attendant),
    charConditionalDocument(key, cond.stormAnchor, { teamBuff: true }),
    { type: 'text', text: ct.ch('betaNoteText') },
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('skill.skillParams.0'),
          fieldRef: formula.skill.tag,
        },
        {
          title: ct.ch('protectField'),
          fieldRef: formula.skill_protectStellarconductDmg.tag,
        },
        {
          title: ct.ch('purgeField'),
          fieldRef: formula.skill_purgeStellarconductDmg.tag,
        },
        {
          title: ct.ch('coordinatedField'),
          fieldRef: formula.skill_coordinatedDmg.tag,
        },
        ...anchorFields,
        {
          title: ct.ch('shieldField'),
          fieldRef: formula.skill_shield.tag,
        },
        {
          title: ct.ch('shieldElectroField'),
          fieldRef: formula.skill_shieldElectro.tag,
        },
        {
          title: ct.chg('skill.skillParams.9'),
          unit: 's',
          fieldRef: formula.skill_anchorDuration.tag,
        },
        {
          title: ct.chg('skill.skillParams.10'),
          unit: 's',
          fieldRef: formula.skill_protectCd.tag,
        },
        {
          title: stg('cd'),
          unit: 's',
          fieldRef: formula.skill_cd.tag,
        },
      ],
    },
  ]),
  burst: ct.talentTem('burst', [
    // 20s enhancement window: Royal Guard party flat ATK (cap 400),
    // Cleaner Will to Purge DMG (listing-local overlay).
    charConditionalDocument(key, cond.afterBurst, { teamBuff: true }),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('burstHit1Field'),
          fieldRef: formula.burst_hit1Dmg.tag,
        },
        {
          title: ct.ch('burstHit1ScField'),
          fieldRef: formula.burst_hit1StellarconductDmg.tag,
        },
        {
          title: ct.ch('burstHit234Field'),
          fieldRef: formula.burst_hit234Dmg.tag,
        },
        {
          title: ct.ch('burstHit5Field'),
          fieldRef: formula.burst_hit5Dmg.tag,
        },
        {
          title: ct.ch('burstHit5ScField'),
          fieldRef: formula.burst_hit5StellarconductDmg.tag,
        },
        {
          title: ct.chg('burst.skillParams.6'),
          unit: 's',
          fieldRef: formula.burst_buffDuration.tag,
        },
        {
          title: stg('cd'),
          unit: 's',
          fieldRef: formula.burst_cd.tag,
        },
        {
          title: stg('energyCost'),
          fieldRef: formula.burst_enerCost.tag,
        },
      ],
    },
  ]),
  passive1: ct.talentTem('passive1'),
  passive2: ct.talentTem('passive2', [
    charConditionalDocument(key, cond.purgeStacks),
  ]),
  passive3: ct.talentTem('passive3', [
    charConditionalDocument(key, cond.radianceSc, { teamBuff: true }),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('p3BaseDmgField'),
          fieldRef: formula.passive3_stellarconduct_baseDmg_.tag,
        },
      ],
    },
  ]),
  passive: ct.talentTem('passive'),
  constellation1: ct.talentTem('constellation1'),
  constellation2: ct.talentTem('constellation2', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('purgeC2Field'),
          fieldRef: formula.skill_purgeC2StellarconductDmg.tag,
        },
      ],
    },
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4'),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6'),
}

export default sheet
