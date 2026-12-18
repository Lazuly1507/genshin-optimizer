import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PARSED_KITS_DIR,
  normalizeKit,
  type RawRosterSnapshot,
} from '../../src/domain/ingest'
import {
  validateParsedKitData,
  validateParsedKitsDir,
} from '../../src/validate-kits'

describe('Step 2: Parsed-kits offline 3-gate validator & ingest integration', () => {
  it('validates a fixed fixture set with 0 errors', async () => {
    const fixtureDir = await mkdtemp(join(tmpdir(), 'lunaris-validate-fixture-'))
    try {
      for (const key of ['Bennett', 'Furina', 'Nahida', 'RaidenShogun']) {
        await copyFile(join(DEFAULT_PARSED_KITS_DIR, `${key}.json`), join(fixtureDir, `${key}.json`))
      }
      const reports = await validateParsedKitsDir(fixtureDir)
      expect(reports.map((r) => r.characterKey)).toEqual([
        'Bennett',
        'Furina',
        'Nahida',
        'RaidenShogun',
      ])
      for (const r of reports) {
        expect(r.passed).toBe(true)
        expect(r.schemaErrors).toEqual([])
        expect(r.parityMissingNumbers).toEqual([])
        expect(r.crossCheckWarnings).toEqual([])
        expect(r.needsReviewCount).toBe(0)
      }
    } finally {
      await rm(fixtureDir, { recursive: true, force: true })
    }
  })

  it('flags NEEDS_REVIEW when kind is dmg-bonus but classify.ts detects def-ignore/def-shred/reaction-bonus', () => {
    const report = validateParsedKitData('conflict.json', {
      characterKey: 'TestConflict',
      sourceDescriptions: {
        en: 'Attacks ignore 60% of opponents DEF.',
        zh: '攻击无视敌人60%防御力。',
      },
      effects: [
        {
          id: 'Test:effect:bad_bucket' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          value: 60,
          sourceQuote: {
            en: 'Attacks ignore 60% of opponents DEF.',
            zh: '攻击无视敌人60%防御力。',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })

    expect(report.passed).toBe(false)
    expect(report.needsReviewCount).toBe(1)
    expect(report.crossCheckWarnings[0]).toContain('def-ignore')
  })

  it('normalizeKit loads fixture JSON directly instead of leaving descriptions unresolved', async () => {
    const fixtureDir = await mkdtemp(join(tmpdir(), 'lunaris-ingest-fixture-'))
    try {
      await copyFile(join(DEFAULT_PARSED_KITS_DIR, 'Bennett.json'), join(fixtureDir, 'Bennett.json'))
    const enSnap: RawRosterSnapshot = {
      version: '7.3.50',
      locale: 'en',
      fetchedAt: '2026-12-16T00:00:00.000Z',
      charList: { '10000032': { name: 'Bennett' } },
      characters: {
        '10000032': {
          version: '7.3.50',
          name: 'Bennett',
          skills: {
            burst: {
              name: 'Fantastic Voyage',
              description:
                'Characters within the Inspiration Field gain an ATK Bonus equal to 101% of Bennett Base ATK for 12s.',
              multipliers: {},
            },
          },
        },
      },
    }

    const draft = normalizeKit('10000032', enSnap, undefined, {
      parsedKitsDir: fixtureDir,
    })
    expect(draft.effects).toHaveLength(1)
    expect(draft.effects[0].statSource).toBe('base-atk')
    expect(draft.states).toHaveLength(1)
    expect(draft.unresolvedDescriptions).toEqual([])
    } finally {
      await rm(fixtureDir, { recursive: true, force: true })
    }
  })

  it('validates targetEffectIds (exists, no self-ref, no cycles) and flat-dmg schema fields', () => {
    const valid = validateParsedKitData('valid.json', {
      characterKey: 'ValidMulti',
      sourceDescriptions: { en: '100 130', zh: '100 130' },
      effects: [
        {
          id: 'ValidMulti:effect:h1' as never,
          kind: 'dmg-bonus',
          recipient: 'self',
          value: 100,
          sourceQuote: { en: '100', zh: '100' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'ValidMulti:effect:m1' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          targetEffectIds: ['ValidMulti:effect:h1' as never],
          sourceQuote: { en: '130', zh: '130' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(valid.schemaErrors).toEqual([])
    expect(valid.passed).toBe(true)

    const bad = validateParsedKitData('invalid.json', {
      characterKey: 'InvalidMulti',
      sourceDescriptions: { en: '130', zh: '130' },
      effects: [
        {
          id: 'InvalidMulti:effect:self_ref' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          targetEffectIds: [
            'InvalidMulti:effect:self_ref' as never,
            'InvalidMulti:effect:missing' as never,
          ],
          talentScaling: [1, 2, 3],
          statCap: -10,
          capUnit: 'invalid' as never,
          sourceQuote: { en: '130', zh: '130' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(bad.passed).toBe(false)
    expect(bad.schemaErrors.some((e) => e.includes('cannot reference itself'))).toBe(true)
    expect(bad.schemaErrors.some((e) => e.includes('does not exist'))).toBe(true)
    expect(bad.schemaErrors.some((e) => e.includes('talentScaling must contain 15 levels'))).toBe(true)
    expect(bad.schemaErrors.some((e) => e.includes('statCap must be a finite non-negative number'))).toBe(true)
    expect(bad.schemaErrors.some((e) => e.includes("capUnit must be 'percent' or 'flat'"))).toBe(true)

    const cyclic = validateParsedKitData('cycle.json', {
      characterKey: 'CycleMulti',
      sourceDescriptions: { en: '130', zh: '130' },
      effects: [
        {
          id: 'CycleMulti:effect:a' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          targetEffectIds: ['CycleMulti:effect:b' as never],
          sourceQuote: { en: '130', zh: '130' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'CycleMulti:effect:b' as never,
          kind: 'independent-multi',
          recipient: 'self',
          value: 130,
          targetEffectIds: ['CycleMulti:effect:a' as never],
          sourceQuote: { en: '130', zh: '130' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(cyclic.schemaErrors.some((e) => e.includes('cyclic targetEffectId(s)'))).toBe(true)
  })

  it('validates targetFilter.reactions, commonFlag radianceSc, and Gate 3 reaction-bonus override', () => {
    const valid = validateParsedKitData('stellar-valid.json', {
      characterKey: 'StellarValid',
      sourceDescriptions: {
        en: 'All nearby party members deal 25% increased Swirl DMG.',
        zh: '队伍中附近的所有角色造成的扩散反应伤害提升25%。',
      },
      effects: [
        {
          id: 'StellarValid:effect:rxn_dmg' as never,
          kind: 'dmg-bonus',
          recipient: 'party',
          value: 25,
          targetFilter: { reactions: ['stellarconduct', 'stellarswirl'] },
          sourceQuote: {
            en: 'All nearby party members deal 25% increased Swirl DMG.',
            zh: '队伍中附近的所有角色造成的扩散反应伤害提升25%。',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'StellarValid:effect:radiance_sc' as never,
          kind: 'utility',
          commonFlag: 'radianceSc',
          recipient: 'self',
          sourceQuote: { en: 'Radiance', zh: '辉映' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(valid.schemaErrors).toEqual([])
    expect(valid.crossCheckWarnings).toEqual([])
    expect(valid.passed).toBe(true)

    const untaggedReactionDmg = validateParsedKitData('untagged-rxn.json', {
      characterKey: 'UntaggedRxn',
      sourceDescriptions: {
        en: 'All nearby party members deal 25% increased Swirl DMG.',
        zh: '队伍中附近的所有角色造成的扩散反应伤害提升25%。',
      },
      effects: [
        {
          id: 'UntaggedRxn:effect:untagged' as never,
          kind: 'dmg-bonus',
          recipient: 'party',
          value: 25,
          sourceQuote: {
            en: 'All nearby party members deal 25% increased Swirl DMG.',
            zh: '队伍中附近的所有角色造成的扩散反应伤害提升25%。',
          },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(untaggedReactionDmg.passed).toBe(false)
    expect(untaggedReactionDmg.crossCheckWarnings[0]).toContain('reaction-bonus')

    const badSchema = validateParsedKitData('stellar-invalid.json', {
      characterKey: 'StellarInvalid',
      sourceDescriptions: { en: '25', zh: '25' },
      effects: [
        {
          id: 'StellarInvalid:effect:bad_rxn' as never,
          kind: 'dmg-bonus',
          recipient: 'party',
          value: 25,
          targetFilter: { reactions: ['vaporize' as never] },
          sourceQuote: { en: '25', zh: '25' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'StellarInvalid:effect:bad_flag' as never,
          kind: 'utility',
          commonFlag: 'radianceSs' as never,
          recipient: 'self',
          sourceQuote: { en: '25', zh: '25' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
        {
          id: 'StellarInvalid:effect:bad_flag_scope' as never,
          kind: 'utility',
          commonFlag: 'radianceSc',
          recipient: 'party',
          sourceQuote: { en: '25', zh: '25' },
          audit: { ambiguityFlag: 'NONE', reason: null },
          evidence: [],
        },
      ],
    })
    expect(badSchema.passed).toBe(false)
    expect(badSchema.schemaErrors.some((e) => e.includes('invalid reaction tag'))).toBe(true)
    expect(badSchema.schemaErrors.some((e) => e.includes('unsupported commonFlag'))).toBe(true)
    expect(badSchema.schemaErrors.some((e) => e.includes('requires recipient "self"'))).toBe(true)
  })
})
