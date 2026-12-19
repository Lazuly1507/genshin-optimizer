import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Zhongli'
const ct = charTemplates(key)
const formula = formulas.Zhongli
const cond = conditionals.Zhongli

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
          title: ct.chg('auto.skillParams.6'),
          fieldRef: formula.charged.tag,
        },
        {
          title: ct.chg('auto.skillParams.7'),
          fieldValue: '',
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
          title: ct.ch('skill.stele'),
          fieldRef: formula.skill_stele.tag,
        },
        {
          title: ct.ch('skill.resonance'),
          fieldRef: formula.skill_resonance.tag,
        },
        {
          title: ct.ch('skill.maxStele'),
          fieldValue: '',
        },
        {
          title: ct.chg('skill.skillParams.2'),
          fieldRef: formula.skill_holdDMG.tag,
        },
        {
          title: stg('dmgAbsorption'),
          fieldRef: formula.skill_shield.tag,
        },
        {
          title: stg('press.cd'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: stg('hold.cd'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.chg('skill.skillParams.5'),
          fieldValue: '',
          unit: 's',
        },
      ],
    },
    charConditionalDocument(key, cond.skill, { teamBuff: true }),
  ]),
  burst: ct.talentTem('burst', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('burst.skillParams.0'),
          fieldRef: formula.burst.tag,
        },
        {
          title: ct.chg('burst.skillParams.1'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.chg('burst.skillParams.2'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.chg('burst.skillParams.3'),
          fieldValue: '',
        },
      ],
    },
  ]),
  passive1: ct.talentTem('passive1', [
    charConditionalDocument(key, cond.p1, { teamBuff: true }),
  ]),
  passive2: ct.talentTem('passive2', [
    {
      type: 'fields',
      fields: [
        {
          title: stg('talents.auto'),
          fieldRef: formula.p4normalDmgInc.tag,
        },
        {
          title: stg('charged.dmg'),
          fieldRef: formula.p4ChargedDmgInc.tag,
        },
        {
          title: stg('plunging.dmg'),
          fieldRef: formula.p4PlungingDmgInc.tag,
        },
        {
          title: stg('skillDMG'),
          fieldRef: formula.p4SKillDmgInc.tag,
        },
        {
          title: stg('burstDMG'),
          fieldRef: formula.p4BurstDmgInc.tag,
        },
      ],
    },
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord (4th passive); the C1/C2/C6 Accord
  // clauses live in their own constellation sections. Lithic Unity and the
  // resonance hit carry the enemy RES decrease and Grand Accord the
  // Shield Strength of the on-field character holding Lithic Unity only
  // (destIsActive in the engine; off-field members get nothing), so all
  // three ticks are team buffs.
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.lithicUnity, { teamBuff: true }),
    charConditionalDocument(key, cond.empyrean_resonance_icd, {
      teamBuff: true,
    }),
    charConditionalDocument(key, cond.grandAccordActive, { teamBuff: true }),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.empyreanHit'),
          fieldRef: formula.accord_empyrean_resonance.tag,
        },
      ],
    },
  ]),
  // C1 Accord: Zhongli's own Empyrean Resonance only, never a team buff.
  constellation1: ct.talentTem('constellation1', [
    charConditionalDocument(key, cond.c1_two_steles),
  ]),
  // C2 Accord: DMG Bonus for the on-field Jade Shield holder only, a team buff.
  constellation2: ct.talentTem('constellation2', [
    charConditionalDocument(key, cond.jade_shielded, { teamBuff: true }),
  ]),
  constellation3: ct.talentTem('constellation3'),
  // Beta 7.3.50 C4 carries no Accord prefix: the permanent Burst DMG Bonus
  // needs no tick, and this 15s window is Zhongli's own Max HP only.
  constellation4: ct.talentTem('constellation4', [
    charConditionalDocument(key, cond.c4AfterBurst),
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('c6heal'),
          fieldRef: formula.c6_heal.tag,
        },
      ],
    },
    // C6 Accord stone spear: Zhongli's own hit, never a team buff.
    charConditionalDocument(key, cond.splendorous_heavens),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.c6Field'),
          fieldRef: formula.accord_c6_splendorous_spear.tag,
        },
      ],
    },
  ]),
}

export default sheet
