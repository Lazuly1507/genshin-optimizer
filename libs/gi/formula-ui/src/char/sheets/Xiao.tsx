import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { st, stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Xiao'
const ct = charTemplates(key)
const formula = formulas.Xiao
const cond = conditionals.Xiao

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
        formula.normal_5,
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
          title: ct.chg('auto.skillParams.7'),
          fieldRef: formula.charged_stamina.tag,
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
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('skill.skillParams.0'),
          fieldRef: formula.skill.tag,
        },
        {
          title: ct.chg('skill.skillParams.1'),
          unit: 's',
          fieldRef: formula.skill_cd.tag,
        },
        {
          title: st('charges'),
          fieldValue: '',
        },
      ],
    },
  ]),
  burst: ct.talentTem('burst', [
    {
      type: 'fields',
      fields: [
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
    {
      type: 'text',
      text: ct.ch('burst.incJump'),
    },
    charConditionalDocument(key, cond.inBurst),
  ]),
  passive1: ct.talentTem('passive1', [
    charConditionalDocument(key, cond.a1BurstStack),
  ]),
  passive2: ct.talentTem('passive2', [
    charConditionalDocument(key, cond.a4SkillStack),
    { type: 'text', text: ct.ch('betaUi.skillMultiText') },
  ]),
  passive3: ct.talentTem('passive3', [
    {
      type: 'fields',
      fields: [
        {
          title: st('infusion.anemo'),
          variant: 'anemo',
          fieldValue: '',
        },
        {
          title: st('attackAoeInc'),
          fieldValue: '',
        },
        {
          title: ct.ch('burst.incJump'),
          fieldValue: '',
        },
        {
          title: stg('duration'),
          unit: 's',
          fieldRef: formula.burst_duration.tag,
        },
      ],
    },
  ]),
  // Beta 7.3.50 Accord/Grand Accord (4th passive). The stack count is
  // stacks held: below C6 one is consumed for the single 450% hit here,
  // at C6 all are consumed for the total in the C6 section. Grand Accord
  // is 50 Energy utility only, so there is deliberately no Grand toggle.
  // Xiao only, never a teamBuff.
  lockedPassive: ct.talentTem('lockedPassive', [
    { type: 'text', text: ct.ch('betaUi.plungeImpactText') },
    charConditionalDocument(key, cond.accordFeatheredFight),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.featheredFightPandoField'),
          fieldRef: formula.accord_feathered_fight.tag,
        },
      ],
    },
    { type: 'text', text: ct.ch('betaUi.grandEnergyText') },
  ]),
  constellation1: ct.talentTem('constellation1', [
    { type: 'text', text: ct.ch('betaUi.c1EnergyPandoText') },
  ]),
  constellation2: ct.talentTem('constellation2', [
    charConditionalDocument(key, cond.offField),
    charConditionalDocument(key, cond.c2DamageTaken),
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    charConditionalDocument(key, cond.c4BelowHP),
    { type: 'text', text: ct.ch('betaUi.c4ReductionText') },
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    {
      type: 'fields',
      fields: [
        {
          // Total of all consumed stacks (n x 180% ATK), mutually
          // exclusive with the below-C6 450% hit in lockedPassive.
          title: ct.ch('betaUi.c6FeatheredTotalField'),
          fieldRef: formula.accord_c6_feathered_fight.tag,
        },
      ],
    },
  ]),
}

export default sheet
