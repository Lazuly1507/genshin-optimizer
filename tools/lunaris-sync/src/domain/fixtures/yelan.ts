import { createSourceEvidence } from '../evidence'
import { abilityId, effectId, entityId, formulaId, hitId, stateId } from '../identity'
import { CharacterKit } from '../kit'

export const YELAN_A4_STATE = stateId('Yelan', 'adapt_with_ease')
export const YELAN_A4_EFFECT = effectId('Yelan', 'adapt_with_ease_dmg')

const ev = (path: string, rawText: string) =>
  createSourceEvidence({
    sourceEntity: '10000060',
    version: '7.3.50',
    locale: 'en',
    path,
    rawText,
    extractionMethod: 'manual-fixture',
    classification: 'verified-mechanic',
    confidence: 'high',
    reviewStatus: 'approved',
  })

const diceFormulaId = formulaId('Yelan', 'exquisite_throw')

export const yelanKit = new CharacterKit({
  id: entityId('character', 'Yelan'),
  version: '7.3.50',
  localeNames: { en: 'Yelan', chs: '夜兰' },
  baseStats: {
    baseHp: 14450,
    hp: 14450,
    baseAtk: 244,
    atk: 244,
    baseDef: 548,
    def: 548,
    critRate: 24.2,
    critDmg: 50,
    hydroDmgBonus: 0,
  },
  abilities: [
    {
      id: abilityId('Yelan', 'burst'),
      kind: 'burst',
      talentLevel: 10,
      localeNames: { en: 'Depth-Clarion Dice' },
      hits: [
        {
          id: hitId('Yelan', 'exquisite_throw'),
          damageType: 'hydro',
          hitRole: 'burst',
          talentRef: 'skills.burst.multipliers.throw',
          formulaId: diceFormulaId,
          evidence: [ev('skills.burst.multipliers.throw', '8.77% Max HP x3')],
        },
      ],
      evidence: [ev('skills.burst.description', 'Exquisite Throw')],
    },
  ],
  states: [
    {
      id: YELAN_A4_STATE,
      localeNames: { en: 'Adapt With Ease' },
      durationSec: 15,
      icdSec: 1,
      stackPolicy: 'cap',
      maxStacks: 14,
      effectIds: [YELAN_A4_EFFECT],
      evidence: [ev('passives.1.description', 'Ramps active character DMG Bonus up to 50%')],
    },
  ],
  effects: [
    {
      id: YELAN_A4_EFFECT,
      kind: 'dmg-bonus',
      targetStat: 'dmgBonus',
      recipient: 'active',
      value: 3.5,
      cap: 50,
      sourceQuote: {
        en: '+1% base + 3.5%/s DMG Bonus up to 50%',
        zh: '每秒提高3.5%伤害，至多50%',
      },
      audit: { ambiguityFlag: 'NONE', reason: null },
      evidence: [ev('passives.1.description', '+1% base + 3.5%/s DMG Bonus')],
    },
  ],
  knownFormulaIds: [diceFormulaId],
})
