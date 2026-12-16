import { createSourceEvidence } from '../evidence'
import { abilityId, entityId, formulaId, hitId } from '../identity'
import { CharacterKit } from '../kit'

const ev = (path: string, rawText: string) =>
  createSourceEvidence({
    sourceEntity: '10000107',
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })

const skillFormulaId = formulaId('Citlali', 'skill_hit')

/** Minimal Citlali kit used as negative recipient-filter control (Cryo). */
export const citlaliKit = new CharacterKit({
  id: entityId('character', 'Citlali'),
  version: '7.3.50',
  localeNames: { en: 'Citlali', chs: '茜特菈莉' },
  baseStats: {
    baseHp: 11634,
    hp: 11634,
    baseAtk: 127,
    atk: 127,
    baseDef: 763,
    def: 763,
    critRate: 5,
    critDmg: 50,
    cryoDmgBonus: 0,
  },
  abilities: [
    {
      id: abilityId('Citlali', 'skill'),
      kind: 'skill',
      talentLevel: 10,
      localeNames: { en: 'Dawnfrost Darkstar' },
      hits: [
        {
          id: hitId('Citlali', 'skill_hit'),
          damageType: 'cryo',
          hitRole: 'skill',
          talentRef: 'skills.skill.multipliers.hit',
          formulaId: skillFormulaId,
          evidence: [ev('skills.skill.multipliers.hit', 'Cryo Skill DMG')],
        },
      ],
      evidence: [ev('skills.skill.description', 'Dawnfrost Darkstar')],
    },
  ],
  knownFormulaIds: [skillFormulaId],
})
