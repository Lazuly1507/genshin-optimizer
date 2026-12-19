import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { st, stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Shenhe'
const ct = charTemplates(key)
const formula = formulas.Shenhe
const cond = conditionals.Shenhe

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
          fieldRef: formula.charged.tag,
        },
        {
          title: ct.chg('auto.skillParams.6'),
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
          fieldRef: formula.skill_press.tag,
        },
        {
          title: ct.ch('pressDuration'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.ch('pressQuota'),
          fieldValue: '',
        },
        {
          title: stg('press.cd'),
          unit: 's',
          fieldRef: formula.skill_cd.tag,
        },
        {
          title: ct.chg('skill.skillParams.1'),
          fieldRef: formula.skill_hold.tag,
        },
        {
          title: ct.ch('holdDuration'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.ch('holdQuota'),
          fieldValue: '',
        },
        {
          title: stg('hold.cd'),
          unit: 's',
          fieldRef: formula.skill_cdHold.tag,
        },
        {
          title: st('charges'),
          fieldValue: '',
        },
      ],
    },
    {
      type: 'text',
      text: ct.chg('constellation6.description'),
    },
    charConditionalDocument(key, cond.quill, {
      teamBuff: true,
      label: ct.ch('quill'),
      fields: [
        {
          title: ct.ch('quill'),
          fieldRef: formula.quillDmgInc.tag,
        },
      ],
    }),
    charConditionalDocument(key, cond.asc4Hold, {
      teamBuff: true,
      label: st('afterUse.skillHold'),
    }),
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
          title: ct.chg('burst.skillParams.2'),
          fieldRef: formula.burst_dot.tag,
        },
        {
          title: ct.chg('burst.skillParams.3'),
          fieldValue: '',
          unit: 's',
        },
        {
          title: ct.chg('burst.skillParams.4'),
          unit: 's',
          fieldRef: formula.burst_cd.tag,
        },
        {
          title: ct.chg('burst.skillParams.5'),
          fieldRef: formula.burst_enerCost.tag,
        },
      ],
    },
    {
      type: 'fields',
      fields: [
        {
          title: st('durationInc'),
          fieldValue: '6',
          unit: 's',
        },
      ],
    },
    charConditionalDocument(key, cond.burst, {
      teamBuff: true,
      label: st('opponentsField'),
    }),
  ]),
  passive1: ct.talentTem('passive1', [
    charConditionalDocument(key, cond.asc1, {
      teamBuff: true,
      label: st('activeCharField'),
    }),
  ]),
  passive2: ct.talentTem('passive2', [
    { type: 'text', text: ct.ch('betaUi.p2NoteText') },
    charConditionalDocument(key, cond.asc4, {
      teamBuff: true,
      label: st('afterUse.skillPress'),
    }),
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord, all team-facing. The C2 Accord 60%
  // has no tick here: it rewrites passive2, so it switches with the
  // existing press/hold ticks (see the passive2 / constellation2 notes).
  // `c6_quill_triggered` marks the attack being calculated as the one
  // triggering Icy Quill (+70% CRIT DMG, any move). Grand Accord raises
  // Shenhe's own ATK, which the Icy Quill flat DMG scales with, so it moves
  // teammates' numbers too (the Xianyun C2 ATK precedent).
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.c6_quill_triggered, {
      teamBuff: true,
    }),
    charConditionalDocument(key, cond.grand_accord_active, {
      teamBuff: true,
    }),
  ]),
  constellation1: ct.talentTem('constellation1', [
    {
      type: 'fields',
      fields: [
        {
          title: st('addlCharges'),
          fieldValue: '1',
        },
      ],
    },
  ]),
  constellation2: ct.talentTem('constellation2', [
    { type: 'text', text: ct.ch('betaUi.c2NoteText') },
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    charConditionalDocument(key, cond.c4, {
      label: ct.ch('c4'),
    }),
  ]),
  constellation5: ct.talentTem('constellation5'),
  // Beta C6 base clause, no Accord gate: the 10/15s window after the Skill
  // in which Normal/Charged Attacks trigger Icy Quill even without holding
  // it. Distinct from `c6_quill_triggered` (the Accord +70% CRIT DMG on the
  // triggering attack) and from the holding-quill tick, which it never
  // double-counts.
  constellation6: ct.talentTem('constellation6', [
    charConditionalDocument(key, cond.c6_quill_window, { teamBuff: true }),
  ]),
}

export default sheet
