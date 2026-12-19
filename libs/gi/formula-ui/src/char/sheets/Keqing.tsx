import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Keqing'
const ct = charTemplates(key)
const formula = formulas.Keqing
const cond = conditionals.Keqing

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
        title: ct.chg(`auto.skillParams.${i + (i < 4 ? 0 : -1)}`),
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
          fieldRef: formula.skill_stiletto.tag,
        },
        {
          title: ct.chg('skill.skillParams.1'),
          fieldRef: formula.skill_slash.tag,
        },
        {
          title: ct.chg('skill.skillParams.2'),
          fieldRef: formula.skill_thunderclap.tag,
        },
        {
          title: stg('cd'),
          unit: 's',
          fieldRef: formula.skill_cd.tag,
        },
      ],
    },
    {
      type: 'fields',
      fields: [{ title: ct.ch('c1DMG'), fieldRef: formula.c1.tag }],
    },
  ]),
  burst: ct.talentTem('burst', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('burst.skillParams.0'),
          fieldRef: formula.burst_initial.tag,
        },
        {
          title: ct.chg('burst.skillParams.1'),
          multi: 8,
          fieldRef: formula.burst_slash.tag,
        },
        {
          title: ct.chg('burst.skillParams.2'),
          fieldRef: formula.burst_final.tag,
        },
        {
          title: stg('cd'),
          unit: 's',
          fieldRef: formula.burst_cd.tag,
        },
        {
          title: stg('energyCost'),
          fieldValue: '',
        },
      ],
    },
  ]),
  passive1: ct.talentTem('passive1', [
    charConditionalDocument(key, cond.afterRecast, { label: ct.ch('recast') }),
  ]),
  passive2: ct.talentTem('passive2', [
    charConditionalDocument(key, cond.afterBurst),
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord. `thunderbranded` is the opponent
  // state that fires the P4 Sublime Starslash (own DMG only, so no
  // teamBuff); `c4MarkedHit` is the 10s window after an off-field party
  // member hits a Thunderbranded opponent -- its base half buffs Keqing
  // alone, but the Accord half buffs every Enlightened party member, so it
  // must show in Team Settings. Grand Accord only multiplies Keqing's own
  // hits. Accord itself is derived from the team, never a manual tick.
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.thunderbranded),
    {
      type: 'fields',
      fields: [
        {
          title: ct.ch('betaUi.starslashHit'),
          fieldRef: formula.accord_sublime_starslash.tag,
        },
      ],
    },
    charConditionalDocument(key, cond.c4MarkedHit, { teamBuff: true }),
    charConditionalDocument(key, cond.grandAccordActive),
  ]),
  // Beta C1 carries no Accord label (beta7350 + C1 only), and its 10s buff
  // window outlives the mark, so it is not the `thunderbranded` tick.
  constellation1: ct.talentTem('constellation1', [
    charConditionalDocument(key, cond.c1ThunderbrandBuff),
  ]),
  constellation2: ct.talentTem('constellation2'),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    charConditionalDocument(key, cond.afterReact),
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    charConditionalDocument(key, cond.c6Stack),
  ]),
}

export default sheet
