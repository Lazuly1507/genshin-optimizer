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
  it('validates Bennett, Shenhe, and Nahida JSON files in data/parsed-kits with 0 errors', async () => {
    const reports = await validateParsedKitsDir(DEFAULT_PARSED_KITS_DIR)
    expect(reports.map((r) => r.characterKey)).toEqual([
      'Bennett',
      'Furina',
      'Nahida',
      'RaidenShogun',
      'Shenhe',
    ])
    for (const r of reports) {
      expect(r.passed).toBe(true)
      expect(r.schemaErrors).toEqual([])
      expect(r.parityMissingNumbers).toEqual([])
      expect(r.crossCheckWarnings).toEqual([])
      expect(r.needsReviewCount).toBe(0)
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

  it('normalizeKit loads parsed-kits JSON directly instead of leaving descriptions unresolved', () => {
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
      parsedKitsDir: join(DEFAULT_PARSED_KITS_DIR),
    })
    expect(draft.effects).toHaveLength(1)
    expect(draft.effects[0].statSource).toBe('base-atk')
    expect(draft.states).toHaveLength(1)
    expect(draft.unresolvedDescriptions).toEqual([])
  })
})
