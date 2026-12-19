import type { UISheet } from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { conditionals, formulas } from '@genshin-optimizer/gi/formula'
import { stg } from '../../util'
import { charConditionalDocument } from '../charUiSheets'
import type { TalentSheetElementKey } from '../consts'
import { charTemplates } from '../util'

const key: CharacterKey = 'Pingmo'
const ct = charTemplates(key)
const formula = formulas.Pingmo
const cond = conditionals.Pingmo

// Beta 7.3.50 (Lunaris 10000142), a pure beta character: the kit itself is
// ungated, so turning Beta off only removes the Accord/Grand Accord branch
// (`accordActive`), never the character. Pingmo counts as both Radiant Yang
// and Profound Yin, so Accord has no off case while she is in the party and
// Beta is on; Grand Accord still needs another Enlightened character. There
// is no combat timeline, so every event window is one manual tick, exactly
// as in the formula engine. In particular the post-Burst C6 tick does NOT
// turn Preserved Panorama on here (unlike the old WR sheet): Panorama is
// its own tick, and C1's +20% ATK switches with that tick alone.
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
        // 3-Hit is 17.09%*3 in the raw CHS table; the formula is per hit.
        ...(i === 2 ? { multi: 3 } : {}),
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
          fieldRef: formula.skill.tag,
        },
        // Cleansing is flat/base DMG per stack consumed, never DMG Bonus%
        // (the EN `_gen` skillParams.2 label says "DMG Bonus", so these two
        // rows carry Pando keys). Both are 0 while the Cleansing tick is off.
        {
          title: ct.ch('betaUi.cleansingOnFieldField'),
          fieldRef: formula.cleansing_onField.tag,
        },
        {
          title: ct.ch('betaUi.cleansingOffFieldField'),
          fieldRef: formula.cleansing_offField.tag,
        },
        {
          title: ct.chg('skill.skillParams.1'),
          unit: 's',
          fieldRef: formula.skill_duration.tag,
        },
        {
          title: ct.chg('skill.skillParams.5'),
          unit: 's',
          fieldRef: formula.skill_enigmaInterval.tag,
        },
        {
          title: ct.chg('skill.skillParams.6'),
          unit: 's',
          fieldRef: formula.skill_cd.tag,
        },
      ],
    },
    // One bool for "holds Cleansing for the hit being calculated", not the
    // WR stacks-held slider: each qualifying hit consumes exactly 1 stack,
    // so the flat amount never multiplies by stacks held. Accord shares the
    // stacks (other Enlightened characters, all teammates at C2), so this
    // is a team buff; `offField` only picks Pingmo's own branch, teammates
    // follow the active character automatically.
    charConditionalDocument(key, cond.cleansing, { teamBuff: true }),
    charConditionalDocument(key, cond.offField),
    { type: 'text', text: ct.ch('betaUi.cleansingNote') },
  ]),
  burst: ct.talentTem('burst', [
    {
      type: 'fields',
      fields: [
        {
          title: ct.chg('burst.skillParams.0'),
          fieldRef: formula.burst.tag,
        },
        // The EN `_gen` labels are generic "Type 1/2/3 Vista Trigger DMG"
        // (and call the Pavilion off-field, which the CHS text does not),
        // so the three vistas keep their real names in every locale.
        {
          title: ct.ch('betaUi.burstLotusField'),
          fieldRef: formula.burst_lotus.tag,
        },
        {
          title: ct.ch('betaUi.burstPavilionField'),
          fieldRef: formula.burst_pavilion.tag,
        },
        {
          title: ct.ch('betaUi.burstTreeField'),
          fieldRef: formula.burst_tree.tag,
        },
        {
          title: ct.ch('betaUi.burstTreeIntervalField'),
          unit: 's',
          fieldRef: formula.burst_treeInterval.tag,
        },
        {
          title: ct.chg('burst.skillParams.5'),
          unit: 's',
          fieldRef: formula.burst_cd.tag,
        },
        {
          title: ct.chg('burst.skillParams.6'),
          fieldRef: formula.burst_enerCost.tag,
        },
      ],
    },
  ]),
  // A1 only shortens Enigma intervals/CDs: utility, no tick and no node.
  passive1: ct.talentTem('passive1', [
    { type: 'text', text: ct.ch('betaUi.a1PandoNoteText') },
  ]),
  passive2: ct.talentTem('passive2', [
    // All 7 elements for every nearby party member, Physical excluded.
    charConditionalDocument(key, cond.panorama, { teamBuff: true }),
  ]),
  passive3: ct.talentTem('passive3'),
  // Beta 7.3.50 Accord/Grand Accord (4th passive). Accord itself needs no
  // tick: its only effect, sharing Cleansing, rides the Cleansing tick
  // under Elemental Skill (C2 widens it to every teammate). Grand Accord
  // is +30% ATK for Pingmo and other Enlightened characters only.
  lockedPassive: ct.talentTem('lockedPassive', [
    charConditionalDocument(key, cond.grandAccordActive, { teamBuff: true }),
    { type: 'text', text: ct.ch('betaUi.accordPandoNoteText') },
    { type: 'text', text: ct.ch('beta.officialText') },
  ]),
  constellation1: ct.talentTem('constellation1', [
    // Pingmo's own ATK stacks only, never a team buff.
    charConditionalDocument(key, cond.c1VistaStacks),
    { type: 'text', text: ct.ch('betaUi.c1PandoNoteText') },
  ]),
  // C2 needs no tick: x1.5 on the Cleansing flat amount only (never on the
  // talent base), and Accord then shares stacks with every teammate.
  constellation2: ct.talentTem('constellation2', [
    { type: 'text', text: ct.ch('betaUi.c2Text') },
  ]),
  constellation3: ct.talentTem('constellation3'),
  constellation4: ct.talentTem('constellation4', [
    // Enemy DEF -30% for 6s after a vista manifests, 1 layer.
    charConditionalDocument(key, cond.c4Vista, { teamBuff: true }),
  ]),
  constellation5: ct.talentTem('constellation5'),
  constellation6: ct.talentTem('constellation6', [
    // +100% CRIT DMG for Pingmo and every teammate who received Cleansing
    // through Accord (at C6 the C2 sharing already covers everyone).
    charConditionalDocument(key, cond.c6CleansingCrit, { teamBuff: true }),
    // Pingmo's own Hydro infusion and uncapped Normal Attack flat DMG only,
    // so not a team buff in this engine.
    charConditionalDocument(key, cond.c6AfterBurst),
  ]),
}

export default sheet
