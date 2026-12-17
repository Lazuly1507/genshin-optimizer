import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildRosterReport,
  loadRosterSnapshot,
  normalizeKit,
  saveRosterSnapshot,
  type RawRosterSnapshot,
} from '../../src/domain/ingest'
import { fetchRosterSnapshot } from '../../src/lunaris'

const tempDirs: string[] = []

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await rm(dir, { recursive: true, force: true })
  }
})

function makeSyntheticSnapshot(
  version = '7.3.50',
  locale: 'en' | 'chs' = 'en'
): RawRosterSnapshot {
  return {
    version,
    locale,
    fetchedAt: '2026-12-16T00:00:00.000Z',
    charList: {
      '10000046': {
        name: locale === 'en' ? 'Hu Tao' : '胡桃',
        element: 'Pyro',
      },
    },
    characters: {
      '10000046': {
        version,
        name: locale === 'en' ? 'Hu Tao' : '胡桃',
        baseStats: { hp: 15552, atk: 106, def: 876 },
        skills: {
          normal: {
            name: locale === 'en' ? 'Secret Spear of Wangsheng' : '往生堂秘枪法',
            description:
              locale === 'en'
                ? 'Performs up to 6 consecutive spear strikes.'
                : '进行至多六段的连续枪击。',
            multipliers: {
              hit1: { label: '1-Hit DMG', value: 46.89 },
            },
          },
          skill: {
            name: locale === 'en' ? 'Guide to Afterlife' : '蝶引来生',
            description:
              locale === 'en'
                ? 'Consumes HP to enter Paramita Papilio state.'
                : '消耗生命值进入彼岸蝶舞状态。',
            multipliers: {},
          },
        },
        passives: [
          {
            name: locale === 'en' ? 'Flutter By' : '蝶隐之时',
            description:
              locale === 'en'
                ? 'Increases party CRIT Rate by 12%.'
                : '队伍中所有角色暴击率提高12%。',
          },
        ],
        constellations: {
          const1: {
            name: locale === 'en' ? 'Crimson Bouquet' : '朱花',
            description: 'Charged Attacks do not consume Stamina.',
          },
        },
      },
    },
  }
}

describe('Task 4: Versioned kit ingestion adapter and roster snapshot', () => {
  it('fetches and persists raw versioned roster snapshots separate from drafts', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lunaris-snap-'))
    tempDirs.push(dir)

    const fakeFetch = async (url: string): Promise<unknown> => {
      if (url.endsWith('7.3.50/charlist.json')) {
        return { '10000046': { name: 'Hu Tao', element: 'Pyro' } }
      }
      if (url.endsWith('7.3.50/en/char/10000046.json')) {
        return makeSyntheticSnapshot('7.3.50', 'en').characters['10000046']
      }
      throw new Error(`Unexpected URL: ${url}`)
    }

    const snapshot = await fetchRosterSnapshot('7.3.50', 'en', fakeFetch)
    expect(snapshot.version).toBe('7.3.50')
    expect(snapshot.locale).toBe('en')
    expect(Object.keys(snapshot.characters)).toEqual(['10000046'])

    await saveRosterSnapshot(snapshot, dir)
    const rawFile = await readFile(
      join(dir, '7.3.50', 'en', 'char', '10000046.json'),
      'utf8'
    )
    expect(JSON.parse(rawFile).name).toBe('Hu Tao')

    const reloaded = await loadRosterSnapshot('7.3.50', 'en', dir)
    expect(reloaded.characters['10000046']).toEqual(
      snapshot.characters['10000046']
    )
  })

  it('omits unavailable detail payloads instead of storing undefined snapshot entries', async () => {
    const fakeFetch = async (url: string): Promise<unknown> => {
      if (url.endsWith('7.3.50/charlist.json')) {
        return {
          '10000046': { name: 'Hu Tao' },
          '10000999': { name: 'Missing Detail' },
        }
      }
      if (url.endsWith('7.3.50/en/char/10000046.json')) {
        return makeSyntheticSnapshot().characters['10000046']
      }
      if (url.endsWith('7.3.50/en/char/10000999.json')) return undefined
      throw new Error(`Unexpected URL: ${url}`)
    }

    const snapshot = await fetchRosterSnapshot('7.3.50', 'en', fakeFetch)
    expect(Object.keys(snapshot.charList)).toHaveLength(2)
    expect(Object.keys(snapshot.characters)).toEqual(['10000046'])
  })

  it('normalizes by stable upstream path, preserves unresolved text, and handles missing locale', async () => {
    const enSnap = makeSyntheticSnapshot('7.3.50', 'en')
    const chsSnap = makeSyntheticSnapshot('7.3.50', 'chs')
    const parsedKitsDir = await mkdtemp(join(tmpdir(), 'lunaris-empty-parsed-kits-'))
    tempDirs.push(parsedKitsDir)

    const draft = normalizeKit('10000046', enSnap, chsSnap, { parsedKitsDir })
    expect(draft.id).toBe('character:10000046')
    expect(draft.version).toBe('7.3.50')
    expect(draft.localeNames).toEqual({ en: 'Hu Tao', chs: '胡桃' })
    expect(draft.abilities.length).toBeGreaterThanOrEqual(2)
    expect(draft.abilities[0].hits[0].talentRef).toBe('skills.normal.multipliers.hit1')

    // Prose descriptions are preserved as unresolved/descriptive evidence, not auto-converted into Effects
    expect(draft.unresolvedDescriptions.length).toBeGreaterThanOrEqual(2)
    expect(draft.effects).toEqual([])

    const missingChs = normalizeKit('10000046', enSnap, undefined, { parsedKitsDir })
    expect(missingChs.warnings).toContain(
      'Missing chs payload for character 10000046 at version 7.3.50'
    )

    const report = buildRosterReport([draft, missingChs])
    expect(report.totalCharacters).toBe(2)
    expect(report.totalUnresolvedDescriptions).toBeGreaterThanOrEqual(4)
  })

  it('rejects mixed-version payloads within one kit normalization', () => {
    const enSnap = makeSyntheticSnapshot('7.3.50', 'en')
    const chsSnap = makeSyntheticSnapshot('7.3.0', 'chs')

    expect(() => normalizeKit('10000046', enSnap, chsSnap)).toThrow(
      /version mismatch/i
    )
  })
})
