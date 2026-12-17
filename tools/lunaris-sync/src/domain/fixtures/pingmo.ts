import { createSourceEvidence } from '../evidence'
import { abilityId, effectId, entityId, formulaId, hitId, stateId } from '../identity'
import { CharacterKit } from '../kit'

export const PINGMO_PANORAMA_STATE = stateId('Pingmo', 'panorama')
export const PINGMO_PANORAMA_EFFECT = effectId('Pingmo', 'panorama_buff')

const ev = (path: string, rawText: string) =>
  createSourceEvidence({
    sourceEntity: '10000142',
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })

const skillFormulaId = formulaId('Pingmo', 'skill_hit')

export const pingmoKit = new CharacterKit({
  id: entityId('character', 'Pingmo'),
  version: '7.3.50',
  localeNames: { en: 'Pingmo' },
  baseStats: {
    baseHp: 12000,
    hp: 12000,
    baseAtk: 280,
    atk: 280,
    baseDef: 700,
    def: 700,
    critRate: 5,
    critDmg: 50,
    hydroDmgBonus: 0,
  },
  abilities: [
    {
      id: abilityId('Pingmo', 'skill'),
      kind: 'skill',
      talentLevel: 10,
      localeNames: { en: 'Pingmo Skill' },
      hits: [
        {
          id: hitId('Pingmo', 'skill_hit'),
          damageType: 'hydro',
          hitRole: 'skill',
          talentRef: 'skills.skill.multipliers.hit',
          formulaId: skillFormulaId,
          evidence: [ev('skills.skill.multipliers.hit', 'Hydro Skill DMG')],
        },
      ],
      evidence: [ev('skills.skill.description', 'Pingmo Elemental Skill')],
    },
  ],
  states: [
    {
      id: PINGMO_PANORAMA_STATE,
      localeNames: { en: 'Panorama' },
      stackPolicy: 'replace',
      maxStacks: 1,
      effectIds: [PINGMO_PANORAMA_EFFECT],
      evidence: [ev('passives.0.description', 'Panorama active state')],
    },
  ],
  effects: [
    {
      id: PINGMO_PANORAMA_EFFECT,
      kind: 'utility',
      recipient: 'party',
      sourceQuote: { en: 'Panorama state effect', zh: '全景状态效果' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('passives.0.description', 'Panorama state effect')],
    },
  ],
  knownFormulaIds: [skillFormulaId],
})
