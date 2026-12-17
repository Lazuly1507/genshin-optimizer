import { describe, expect, it } from 'vitest'
import {
  abilityId,
  effectId,
  entityId,
  formulaId,
  stateId,
  triggerId,
} from '../../src/domain/identity'
import {
  createSourceEvidence,
  type SourceEvidence,
} from '../../src/domain/evidence'
import {
  ArtifactSetDefinition,
  CharacterKit,
  validateKitComposition,
} from '../../src/domain/kit'

function makeEvidence(
  path: string,
  locale: 'en' | 'chs' = 'en',
  rawText = 'Deals Pyro DMG.'
): SourceEvidence {
  return createSourceEvidence({
    sourceEntity: '10000046',
    version: '7.3.50',
    locale,
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })
}

describe('Task 1: Domain identity, evidence, and composed kit definitions', () => {
  it('creates locale-independent namespaced IDs and retains source evidence', () => {
    const charId = entityId('character', 'HuTao')
    const abId = abilityId('HuTao', 'skill.guide_to_afterlife')
    const stId = stateId('HuTao', 'paramita_papilio')
    const efId = effectId('HuTao', 'paramita_crit_rate')
    const trId = triggerId('HuTao', 'on_skill_cast')
    const fmId = formulaId('HuTao', 'charged_attack_dmg')

    expect(charId).toBe('character:HuTao')
    expect(abId).toBe('HuTao:ability:skill.guide_to_afterlife')
    expect(stId).toBe('HuTao:state:paramita_papilio')
    expect(efId).toBe('HuTao:effect:paramita_crit_rate')
    expect(trId).toBe('HuTao:trigger:on_skill_cast')
    expect(fmId).toBe('HuTao:formula:charged_attack_dmg')

    const ev = makeEvidence('skills.1.description', 'chs', '进入彼岸蝶舞状态')
    expect(ev.locale).toBe('chs')
    expect(ev.path).toBe('skills.1.description')
    expect(ev.version).toBe('7.3.50')
  })

  it('composes an immutable CharacterKit and validates clean references', () => {
    const fmId = formulaId('HuTao', 'normal_1')
    const stId = stateId('HuTao', 'paramita_papilio')
    const efId = effectId('HuTao', 'paramita_atk_conv')
    const trId = triggerId('HuTao', 'on_skill_cast')

    const kit = new CharacterKit({
      id: entityId('character', 'HuTao'),
      version: '7.3.50',
      localeNames: { en: 'Hu Tao', chs: '胡桃' },
      baseStats: { hp: 15552, atk: 106, def: 876, critRate: 5, critDmg: 88.4 },
      abilities: [
        {
          id: abilityId('HuTao', 'normal'),
          kind: 'normal',
          talentLevel: 10,
          localeNames: { en: 'Secret Spear of Wangsheng' },
          hits: [
            {
              id: 'HuTao:hit:normal_1',
              damageType: 'physical',
              hitRole: 'normal',
              talentRef: 'skills.0.multipliers.0',
              formulaId: fmId,
              evidence: [makeEvidence('skills.0.multipliers.0')],
            },
          ],
          evidence: [makeEvidence('skills.0.description')],
        },
      ],
      triggers: [
        {
          id: trId,
          event: 'ability_cast',
          sourceAbilityId: abilityId('HuTao', 'normal'),
          activatesStateId: stId,
          evidence: [makeEvidence('skills.1.description')],
        },
      ],
      states: [
        {
          id: stId,
          localeNames: { en: 'Paramita Papilio' },
          durationSec: 9,
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [efId],
          evidence: [makeEvidence('skills.1.description')],
        },
      ],
      effects: [
        {
          id: efId,
          kind: 'stat-modifier',
          targetStat: 'atk',
          recipient: 'self',
          sourceQuote: {
            en: 'Paramita Papilio ATK conversion',
            zh: '彼岸蝶舞攻击力提升',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [makeEvidence('skills.1.description')],
        },
      ],
      knownFormulaIds: [fmId],
    })

    expect(Object.isFrozen(kit)).toBe(true)
    expect(Object.isFrozen(kit.abilities)).toBe(true)
    const issues = validateKitComposition(kit)
    expect(issues).toEqual([])
  })

  it('reports duplicate IDs, broken references, and missing source evidence', () => {
    const dupState = stateId('HuTao', 'dup_state')
    const missingEffect = effectId('HuTao', 'missing_effect')
    const missingFormula = formulaId('HuTao', 'missing_formula')

    const kit = new CharacterKit({
      id: entityId('character', 'HuTao'),
      version: '7.3.50',
      localeNames: { en: 'Hu Tao' },
      baseStats: { hp: 15552, atk: 106, def: 876 },
      abilities: [
        {
          id: abilityId('HuTao', 'normal'),
          kind: 'normal',
          talentLevel: 10,
          localeNames: { en: 'Normal' },
          hits: [
            {
              id: 'HuTao:hit:n1',
              damageType: 'physical',
              hitRole: 'normal',
              talentRef: 'skills.0.multipliers.0',
              formulaId: missingFormula,
              evidence: [],
            },
          ],
          evidence: [],
        },
      ],
      triggers: [
        {
          id: triggerId('HuTao', 'tr1'),
          event: 'ability_cast',
          activatesStateId: stateId('HuTao', 'unknown_state'),
          evidence: [makeEvidence('skills.1')],
        },
      ],
      states: [
        {
          id: dupState,
          localeNames: { en: 'S1' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [missingEffect],
          evidence: [makeEvidence('skills.1')],
        },
        {
          id: dupState,
          localeNames: { en: 'S2' },
          stackPolicy: 'replace',
          maxStacks: 1,
          effectIds: [],
          evidence: [makeEvidence('skills.1')],
        },
      ],
      effects: [],
      knownFormulaIds: [],
    })

    const issues = validateKitComposition(kit)
    const codes = issues.map((i) => i.code)
    expect(codes).toContain('duplicate-id')
    expect(codes).toContain('missing-formula-ref')
    expect(codes).toContain('missing-effect-ref')
    expect(codes).toContain('missing-state-ref')
    expect(codes).toContain('missing-evidence')
  })

  it('composes an ArtifactSetDefinition separate from CharacterKit', () => {
    const stId = stateId('EmpyreanSojourn', 'four_piece_buff')
    const efId = effectId('EmpyreanSojourn', 'dmg_bonus_30')
    const trId = triggerId('EmpyreanSojourn', 'on_skill_or_burst_hit')

    const artifactSet = new ArtifactSetDefinition({
      id: entityId('artifact', 'EmpyreanSojourn'),
      version: '7.3.50',
      localeNames: { en: 'Empyrean Sojourn' },
      triggers: [
        {
          id: trId,
          event: 'hit_landed',
          activatesStateId: stId,
          evidence: [makeEvidence('set.4pc')],
        },
      ],
      states: [
        {
          id: stId,
          localeNames: { en: 'Empyrean 4pc' },
          durationSec: 12,
          stackPolicy: 'refresh',
          maxStacks: 1,
          effectIds: [efId],
          evidence: [makeEvidence('set.4pc')],
        },
      ],
      effects: [
        {
          id: efId,
          kind: 'dmg-bonus',
          recipient: 'party-filtered',
          sourceQuote: {
            en: '+30% Pyro/Hydro DMG Bonus',
            zh: '火/水元素伤害加成提高30%',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [makeEvidence('set.4pc')],
        },
      ],
    })

    expect(Object.isFrozen(artifactSet)).toBe(true)
    expect(validateKitComposition(artifactSet)).toEqual([])
  })
})
