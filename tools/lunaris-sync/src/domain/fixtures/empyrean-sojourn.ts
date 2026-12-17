import { createSourceEvidence } from '../evidence'
import { effectId, entityId, stateId, triggerId } from '../identity'
import { ArtifactSetDefinition } from '../kit'

export const EMPYREAN_4PC_STATE = stateId('EmpyreanSojourn', 'four_piece_buff')
export const EMPYREAN_4PC_PYRO_EFFECT = effectId('EmpyreanSojourn', 'pyro_dmg_30')
export const EMPYREAN_4PC_HYDRO_EFFECT = effectId('EmpyreanSojourn', 'hydro_dmg_30')

const ev = (path: string, rawText: string) =>
  createSourceEvidence({
    sourceEntity: 'EmpyreanSojourn',
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })

export const empyreanSojournSet = new ArtifactSetDefinition({
  id: entityId('artifact', 'EmpyreanSojourn'),
  version: '7.3.50',
  localeNames: { en: 'Empyrean Sojourn' },
  triggers: [
    {
      id: triggerId('EmpyreanSojourn', 'on_skill_or_burst_hit'),
      event: 'skill_or_burst_hit',
      activatesStateId: EMPYREAN_4PC_STATE,
      evidence: [
        ev(
          'set.4pc',
          "Beta 7.3.50: equipping character's Elemental Skill/Burst hits grant +30% Pyro/Hydro DMG Bonus"
        ),
      ],
    },
  ],
  states: [
    {
      id: EMPYREAN_4PC_STATE,
      localeNames: { en: 'Empyrean Sojourn 4pc' },
      durationSec: 12,
      stackPolicy: 'refresh',
      maxStacks: 1,
      effectIds: [EMPYREAN_4PC_PYRO_EFFECT, EMPYREAN_4PC_HYDRO_EFFECT],
      evidence: [ev('set.4pc', '+30% Pyro/Hydro DMG Bonus to eligible party members')],
    },
  ],
  effects: [
    {
      id: EMPYREAN_4PC_PYRO_EFFECT,
      kind: 'dmg-bonus',
      targetStat: 'pyroDmgBonus',
      recipient: 'party-filtered',
      value: 30,
      sourceQuote: { en: '+30% Pyro DMG Bonus', zh: '火元素伤害加成提高30%' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('set.4pc', '+30% Pyro DMG Bonus')],
    },
    {
      id: EMPYREAN_4PC_HYDRO_EFFECT,
      kind: 'dmg-bonus',
      targetStat: 'hydroDmgBonus',
      recipient: 'party-filtered',
      value: 30,
      sourceQuote: { en: '+30% Hydro DMG Bonus', zh: '水元素伤害加成提高30%' },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('set.4pc', '+30% Hydro DMG Bonus')],
    },
  ],
})
