import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Anastasya'
const ct = charTemplates(key)
const formula = formulas.Anastasya
const cond = conditionals.Anastasya

const spearHits = [
  [
    formula.skill_spearNormal_0,
    formula.skill_spearStellarconduct_0,
    formula.skill_spearStellarswirl_0,
  ],
  [
    formula.skill_spearNormal_1,
    formula.skill_spearStellarconduct_1,
    formula.skill_spearStellarswirl_1,
  ],
  [
    formula.skill_spearNormal_2,
    formula.skill_spearStellarconduct_2,
    formula.skill_spearStellarswirl_2,
  ],
  [
    formula.skill_spearNormal_3,
    formula.skill_spearStellarconduct_3,
    formula.skill_spearStellarswirl_3,
  ],
  [
    formula.skill_spearNormal_4,
    formula.skill_spearStellarconduct_4,
    formula.skill_spearStellarswirl_4,
  ],
] as const
const spearTitles = [
  ['spearNormalField0', 'spearStellarconductField0', 'spearStellarswirlField0'],
  ['spearNormalField1', 'spearStellarconductField1', 'spearStellarswirlField1'],
  ['spearNormalField2', 'spearStellarconductField2', 'spearStellarswirlField2'],
  ['spearNormalField3', 'spearStellarconductField3', 'spearStellarswirlField3'],
  ['spearNormalField4', 'spearStellarconductField4', 'spearStellarswirlField4'],
] as const
const spearFields = spearHits.flatMap(([normal, sc, ss], i) => [
  { title: ct.ch(spearTitles[i][0]), fieldRef: normal.tag },
  { title: ct.ch(spearTitles[i][1]), fieldRef: sc.tag },
  { title: ct.ch(spearTitles[i][2]), fieldRef: ss.tag },
])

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
        formula.normal_4,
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
          title: ct.chg('auto.skillParams.5'),
          fieldRef: formula.charged_aimed.tag,
        },
        {
          title: ct.chg('auto.skillParams.6'),
          fieldRef: formula.charged_aimedCharged.tag,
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
    // Tap = Love (Palestar Crown), hold = Honor (Blessed Spear);
    // unset is Love, per the raw text.
    charConditionalDocument(key, cond.blessing),
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('skill.skillParams.0'),
          fieldRef: formula.skill.tag,
        },
        {
          title: ct.chg('skill.skillParams.1'),
          fieldRef: formula.skill_holdDmg.tag,
        },
        {
          title: ct.chg('skill.skillParams.2'),
          multi: 2,
          fieldRef: formula.skill_crownDmg.tag,
        },
        {
          title: ct.ch('crownStellarconductField'),
          fieldRef: formula.skill_crownStellarconductDmg.tag,
        },
        {
          title: ct.ch('crownStellarswirlField'),
          fieldRef: formula.skill_crownStellarswirlDmg.tag,
        },
        ...spearFields,
        {
          title: ct.chg('skill.skillParams.14'),
          unit: 's',
          fieldRef: formula.skill_crownDuration.tag,
        },
        {
          title: ct.chg('skill.skillParams.15'),
          unit: 's',
          fieldRef: formula.skill_honorDuration.tag,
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
    // Love Burst party Reaction Bonus; the Honor Burst has no party buff.
    charConditionalDocument(key, cond.toTheNewWorld, { teamBuff: true }),
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('burst.skillParams.0'),
          fieldRef: formula.burst.tag,
        },
        {
          title: ct.ch('crownAddStellarconductField'),
          fieldRef: formula.burst_crownAddStellarconductDmg.tag,
        },
        {
          title: ct.ch('crownAddStellarswirlField'),
          fieldRef: formula.burst_crownAddStellarswirlDmg.tag,
        },
        {
          title: ct.ch('triumphStellarconductField'),
          fieldRef: formula.burst_triumphStellarconductDmg.tag,
        },
        {
          title: ct.ch('triumphStellarswirlField'),
          fieldRef: formula.burst_triumphStellarswirlDmg.tag,
        },
        {
          title: ct.ch('evernightStellarconductField'),
          fieldRef: formula.burst_evernightStellarconductDmg.tag,
        },
        {
          title: ct.ch('evernightStellarswirlField'),
          fieldRef: formula.burst_evernightStellarswirlDmg.tag,
        },
        {
          title: ct.ch('doom1CryoField'),
          multi: 5,
          fieldRef: formula.burst_doom1CryoDmg.tag,
        },
        {
          title: ct.ch('doom1StellarconductField'),
          fieldRef: formula.burst_doom1StellarconductDmg.tag,
        },
        {
          title: ct.ch('doom1StellarswirlField'),
          fieldRef: formula.burst_doom1StellarswirlDmg.tag,
        },
        {
          title: ct.ch('doom2StellarconductField'),
          fieldRef: formula.burst_doom2StellarconductDmg.tag,
        },
        {
          title: ct.ch('doom2StellarswirlField'),
          fieldRef: formula.burst_doom2StellarswirlDmg.tag,
        },
        {
          title: ct.ch('doom3StellarconductField'),
          fieldRef: formula.burst_doom3StellarconductDmg.tag,
        },
        {
          title: ct.ch('doom3StellarswirlField'),
          fieldRef: formula.burst_doom3StellarswirlDmg.tag,
        },
        {
          title: ct.chg('burst.skillParams.9'),
          unit: 's',
          fieldRef: formula.burst_loveDuration.tag,
        },
        {
          title: ct.chg('burst.skillParams.10'),
          unit: 's',
          fieldRef: formula.burst_honorDuration.tag,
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
  passive1: ct.talentTem('passive1', [
    // Accolades for the whole party; C2/C6 Blessing effects and
    // Elevation ride this same post-Skill tick.
    charConditionalDocument(key, cond.afterSkill, { teamBuff: true }),
    // Manual one-share from a Sealed member; the dynamic division
    // (1/(4-k), linger, C1 self-Seal 300%) is not simulated.
    charConditionalDocument(key, cond.accoladesShare, { teamBuff: true }),
  ]),
  passive2: ct.talentTem('passive2', [
    { type: 'text', text: ct.ch('p2NoteText') },
  ]),
  passive3: ct.talentTem('passive3', [
    charConditionalDocument(key, cond.a0StellarRadiance, { teamBuff: true }),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('p3BaseDmgField'),
          fieldRef: formula.passive3_stellarconduct_baseDmg_.tag,
        },
        {
          title: ct.ch('p3BaseDmgSsField'),
          fieldRef: formula.passive3_stellarswirl_baseDmg_.tag,
        },
      ],
    },
  ]),
  passive: ct.talentTem('passive'),
  constellation1: ct.talentTem('constellation1'),
  constellation2: ct.talentTem('constellation2'),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4'),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('c6TriumphStellarconductField'),
          fieldRef: formula.c6_triumphStellarconductDmg.tag,
        },
        {
          title: ct.ch('c6TriumphStellarswirlField'),
          fieldRef: formula.c6_triumphStellarswirlDmg.tag,
        },
        {
          title: ct.ch('c6Doom3StellarconductField'),
          fieldRef: formula.c6_doom3StellarconductDmg.tag,
        },
        {
          title: ct.ch('c6Doom3StellarswirlField'),
          fieldRef: formula.c6_doom3StellarswirlDmg.tag,
        },
      ],
    },
  ]),
}

export default sheet
