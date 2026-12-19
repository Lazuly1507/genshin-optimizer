import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Qingping'
const ct = charTemplates(key)
const formula = formulas.Qingping
const cond = conditionals.Qingping

// Beta 7.3.50 pure-beta character (Lunaris 10000144, Cryo catalyst,
// Profound Yin only): the kit itself is ungated, since she does not exist in
// official, and only the Accord/Grand Accord branch flows through the global
// `beta7350` gate (see the note in `lockedPassive`). Catalyst, so every hit
// is Cryo. There is no heal, shield or RES shred anywhere in the kit.
const sheet: UISheet<TalentSheetElementKey> = {
  auto: ct.talentTem('auto', [
    {
      type: 'text',
      text: ct.chg('auto.fields.normal'),
    },
    {
      type: 'fields',
      fields: [formula.normal_0, formula.normal_1, formula.normal_2].map(
        ({ tag }, i) => ({
          title: ct.chg(`auto.skillParams.${i}`),
          fieldRef: tag,
        })
      ),
    },
    {
      type: 'text',
      text: ct.chg('auto.fields.charged'),
    },
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('auto.skillParams.3'),
          fieldRef: formula.charged.tag,
        },
        {
          title: ct.chg('auto.skillParams.4'),
          fieldRef: formula.charged_stamina.tag,
        },
      ],
    },
    {
      type: 'text',
      text: ct.chg('auto.fields.plunging'),
    },
    // `_gen` folds low/high plunge into one skillParams line, the engine has
    // three hits, so the shared plunging labels are used (Ganyu precedent).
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
        // Not `skill.skillParams.1`: the EN `_gen` line reads "Invigorate
        // DMG" for 提子, which would not match the Capture ticks below, and
        // the Black Stone line (skillParams.2) is no hit of its own — its
        // % ATK sits inside this Capture multiplier when the tick is on.
        {
          title: ct.ch('betaUi.capturePandoField'),
          fieldRef: formula.skill_capture.tag,
        },
        {
          title: ct.chg('skill.skillParams.3'),
          fieldRef: formula.skill_whiteIcdOnField.tag,
          unit: 's',
        },
        {
          title: ct.chg('skill.skillParams.4'),
          fieldRef: formula.skill_whiteIcdOffField.tag,
          unit: 's',
        },
        {
          title: ct.chg('skill.skillParams.5'),
          fieldRef: formula.skill_boardDuration.tag,
          unit: 's',
        },
        {
          title: ct.chg('skill.skillParams.6'),
          fieldRef: formula.skill_cd.tag,
          unit: 's',
        },
      ],
    },
    // The Black Stone is a binary debuff on the enemy, but it only moves
    // Qingping's own Capture multiplier, so it is never a team buff.
    charConditionalDocument(key, cond.blackStone),
    { type: 'text', text: ct.ch('betaUi.captureNoteText') },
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
          fieldRef: formula.burst_whiteStones.tag,
        },
        {
          title: ct.chg('burst.skillParams.2'),
          fieldRef: formula.burst_cd.tag,
          unit: 's',
        },
        {
          title: ct.chg('burst.skillParams.3'),
          fieldRef: formula.burst_enerCost.tag,
        },
      ],
    },
    { type: 'text', text: ct.ch('betaUi.burstNoteText') },
  ]),
  // Grand Accord shares 75% of all three stack types with the other
  // Enlightened characters, so the stack ticks must also show in Team
  // Settings; otherwise the shared buff reads 0 there until the stacks are
  // set on Qingping's own page.
  passive1: ct.talentTem('passive1', [
    charConditionalDocument(key, cond.a1DmgStacks, { teamBuff: true }),
    charConditionalDocument(key, cond.a1CritStacks, { teamBuff: true }),
    charConditionalDocument(key, cond.a1ErStacks, { teamBuff: true }),
    { type: 'text', text: ct.ch('betaUi.a1NoteText') },
  ]),
  passive2: ct.talentTem('passive2', [
    charConditionalDocument(key, cond.a4Capture),
    { type: 'text', text: ct.ch('betaUi.a4CaptureNoteText') },
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord (4th passive). Accord grants nothing but
  // the Subtle Foresight cap 4 -> 6, so it has no tick of its own; the Grand
  // Accord tick is a team buff (75% of all three A1 buffs to every other
  // Enlightened character, after the cap and C6).
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.grandAccordActive, { teamBuff: true }),
    { type: 'text', text: ct.ch('betaUi.accordGrandNoteText') },
    { type: 'text', text: ct.ch('beta.officialText') },
  ]),
  constellation1: ct.talentTem('constellation1', [
    { type: 'text', text: ct.ch('betaUi.c1Text') },
  ]),
  // C2 is Qingping's own Capture hit only, never a team buff.
  constellation2: ct.talentTem('constellation2', [
    charConditionalDocument(key, cond.c2Stacks),
    { type: 'text', text: ct.ch('betaUi.c2NoteText') },
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    { type: 'text', text: ct.ch('betaUi.c4Text') },
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    { type: 'text', text: ct.ch('betaUi.c6Text') },
  ]),
}

export default sheet
