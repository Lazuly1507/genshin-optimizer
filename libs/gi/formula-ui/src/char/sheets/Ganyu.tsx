import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { st, stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Ganyu'
const ct = charTemplates(key)
const formula = formulas.Ganyu
const cond = conditionals.Ganyu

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
          fieldRef: formula.charged_aimed.tag,
        },
        {
          title: ct.chg('auto.skillParams.7'),
          fieldRef: formula.charged_aimedCharged.tag,
        },
        {
          title: ct.chg('auto.skillParams.8'),
          fieldRef: formula.charged_frostflake.tag,
        },
        {
          title: ct.chg('auto.skillParams.9'),
          fieldRef: formula.charged_frostflakeBloom.tag,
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
          fieldRef: formula.skill_inheritedHp.tag,
        },
        {
          title: ct.chg('skill.skillParams.2'),
          fieldValue: '',
        },
        {
          title: ct.chg('skill.skillParams.3'),
          fieldValue: '',
        },
        {
          title: st('charges'),
          fieldValue: '',
        },
      ],
    },
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('skill.skillParams.1'),
          fieldRef: formula.skill.tag,
        },
      ],
    },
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
        },
        {
          title: ct.chg('burst.skillParams.2'),
          fieldValue: '',
        },
        {
          title: ct.chg('burst.skillParams.3'),
          fieldValue: '',
        },
      ],
    },
    // Beta 7.3.50, outside Accord: 2+ Cryo ramps the ordinary icicle,
    // exactly 1 Cryo replaces it with the giant icicle. The two branches
    // can never coexist; the ramp and the giant icicle are each 0
    // outside their own branch.
    charConditionalDocument(key, cond.burstRampStacks),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.giantIciclePandoField'),
          fieldRef: formula.burst_giant_icicle.tag,
        },
      ],
    },
    { type: 'text', text: ct.ch('betaUi.burstBetaNoteText') },
  ]),
  passive1: ct.talentTem('passive1', [charConditionalDocument(key, cond.A1)]),
  passive2: ct.talentTem('passive2', [
    charConditionalDocument(key, cond.A4, { teamBuff: true }),
    // Beta unconditional 20% Elemental DMG Bonus for Enlightened members:
    // no toggle exists, so the sheet must say it is already included.
    { type: 'text', text: ct.ch('betaUi.a4EnlightenedNoteText') },
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord (4th passive). Solo-Cryo Ice Lotus
  // and 2+ Cryo Codex are mutually exclusive branches of the same arrow;
  // the C2/C6 Accord clauses live in their own constellation sections.
  // All of these buff only Ganyu, so none is a teamBuff.
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.iceLotusNearby),
    charConditionalDocument(key, cond.codexConsumed),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.bloomSoloPandoField'),
          fieldRef: formula.accord_bloom_single_cryo.tag,
        },
        {
          title: ct.ch('betaUi.bloomExtraField'),
          fieldRef: formula.accord_bloom_codex.tag,
        },
      ],
    },
    charConditionalDocument(key, cond.grandAccordActive),
  ]),
  constellation1: ct.talentTem('constellation1', [
    charConditionalDocument(key, cond.C1, { teamBuff: true }),
    // Beta C1: the ENEMY in the field, not the A4 character field toggle
    // and not the lingering C4 stacks; Ganyu's own Bloom only.
    charConditionalDocument(key, cond.c1EnemyInBurstField),
  ]),
  constellation2: ct.talentTem('constellation2', [
    {
      type: 'fields',
      fields: [
        {
          title: stg('duration'),
          fieldValue: '',
        },
      ],
    },
    charConditionalDocument(key, cond.c2Discernment),
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    charConditionalDocument(key, cond.C4, { teamBuff: true }),
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    charConditionalDocument(key, cond.c6FirstArrow),
  ]),
}

export default sheet
