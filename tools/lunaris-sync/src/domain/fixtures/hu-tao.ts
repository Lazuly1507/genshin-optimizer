import { createSourceEvidence } from '../evidence'
import {
  abilityId,
  effectId,
  entityId,
  formulaId,
  hitId,
  stateId,
  triggerId,
} from '../identity'
import { CharacterKit } from '../kit'

export const HUTAO_PARAMITA_STATE = stateId('HuTao', 'paramita_papilio')
export const HUTAO_FLUTTER_BY_STATE = stateId('HuTao', 'flutter_by')
export const HUTAO_ENLIGHTENED_CRIT_STATE = stateId('HuTao', 'enlightened_crit')
export const HUTAO_ENLIGHTENED_CRIT_EFFECT = effectId('HuTao', 'enlightened_crit_12')

const ev = (path: string, rawText: string) =>
  createSourceEvidence({
    sourceEntity: '10000046',
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })

const caFormulaId = formulaId('HuTao', 'charged_attack_dmg')

export const huTaoKit = new CharacterKit({
  id: entityId('character', 'HuTao'),
  version: '7.3.50',
  localeNames: { en: 'Hu Tao', chs: '胡桃' },
  baseStats: {
    baseHp: 15552,
    hp: 15552,
    baseAtk: 106,
    atk: 106,
    baseDef: 876,
    def: 876,
    critRate: 5,
    critDmg: 88.4,
    pyroDmgBonus: 0,
  },
  abilities: [
    {
      id: abilityId('HuTao', 'normal'),
      kind: 'normal',
      talentLevel: 10,
      localeNames: { en: 'Secret Spear of Wangsheng' },
      hits: [
        {
          id: hitId('HuTao', 'charged'),
          damageType: 'pyro',
          hitRole: 'charged',
          talentRef: 'skills.normal.multipliers.charged',
          formulaId: caFormulaId,
          evidence: [ev('skills.normal.multipliers.charged', '242.6% Charged Attack DMG')],
        },
      ],
      evidence: [ev('skills.normal.description', 'Secret Spear of Wangsheng')],
    },
    {
      id: abilityId('HuTao', 'skill'),
      kind: 'skill',
      talentLevel: 10,
      localeNames: { en: 'Guide to Afterlife' },
      hits: [],
      evidence: [ev('skills.skill.description', 'In the Paramita Papilio state')],
    },
  ],
  triggers: [
    {
      id: triggerId('HuTao', 'enter_paramita'),
      event: 'skill_cast',
      sourceAbilityId: abilityId('HuTao', 'skill'),
      activatesStateId: HUTAO_PARAMITA_STATE,
      evidence: [ev('skills.skill.description', 'Enters Paramita Papilio state')],
    },
  ],
  states: [
    {
      id: HUTAO_PARAMITA_STATE,
      localeNames: { en: 'Paramita Papilio' },
      durationSec: 9,
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [HUTAO_ENLIGHTENED_CRIT_EFFECT],
      evidence: [ev('skills.skill.description', 'In the Paramita Papilio state')],
    },
    {
      id: HUTAO_FLUTTER_BY_STATE,
      localeNames: { en: 'Flutter By' },
      durationSec: 8,
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [HUTAO_ENLIGHTENED_CRIT_EFFECT],
      evidence: [ev('passives.0.description', 'After the Paramita Papilio state ends')],
    },
    {
      id: HUTAO_ENLIGHTENED_CRIT_STATE,
      localeNames: { en: 'Enlightened CRIT Rate' },
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [HUTAO_ENLIGHTENED_CRIT_EFFECT],
      evidence: [
        ev(
          'passives.0.description',
          'Paramita and Flutter By share the non-stacking +12% CRIT Rate cap'
        ),
      ],
    },
  ],
  effects: [
    {
      id: HUTAO_ENLIGHTENED_CRIT_EFFECT,
      kind: 'crit',
      targetStat: 'critRate',
      recipient: 'party',
      value: 12,
      sourceQuote: {
        en: '+12% CRIT Rate (non-stacking)',
        zh: '暴击率提高12%（不叠加）',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('passives.0.description', '+12% CRIT Rate (non-stacking)')],
    },
  ],
  knownFormulaIds: [caFormulaId],
})
