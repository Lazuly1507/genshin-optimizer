import { describe, expect, it } from 'vitest'
import { classifyDetailDelta } from '../src/sync-diff'

describe('mechanics detail delta classification', () => {
  it('labels a 12517 description rewrite with unchanged parameters text-only', () => {
    const live = {
      passive: {
        refinements: {
          1: {
            params: [0.16, 15, 0.2, 0.16, 0.2],
            description:
              'ATK increases by 16%, and the active party member gains 20% reaction DMG for 15s.',
          },
        },
      },
    }
    const beta = {
      passive: {
        refinements: {
          1: {
            params: [0.16, 15, 0.2, 0.16, 0.2],
            description:
              'ATK increases by 16%. When Electro attacks hit, the active party member gains 20% reaction DMG for 15s.',
          },
        },
      },
    }
    expect(
      classifyDetailDelta('weapon', { en: live, chs: live }, { en: beta, chs: beta })
    ).toBe('text-only')
  })

  it('labels a changed parameter array params-modified', () => {
    const before = { skills: { skill: { params: [1.2, 4], description: 'Deals 120% DMG.' } } }
    const after = { skills: { skill: { params: [1.3, 4], description: 'Deals 130% DMG.' } } }
    expect(
      classifyDetailDelta('character', { en: before, chs: before }, { en: after, chs: after })
    ).toBe('params-modified')
  })

  it('labels changed link IDs/metadata with identical visible text hyperlink-only', () => {
    const before = {
      passives: { p4: { description: '{LINK#N11420001}Accord{/LINK}: DMG is increased by 20%.' } },
      hyperlinks: [{ id: 'N11420001', name: 'Accord' }],
    }
    const after = {
      passives: { p4: { description: '{LINK#N11420002}Accord{/LINK}: DMG is increased by 20%.' } },
      hyperlinks: [{ id: 'N11420002', name: 'Accord' }],
    }
    expect(
      classifyDetailDelta('character', { en: before, chs: before }, { en: after, chs: after })
    ).toBe('hyperlink-only')
  })

  it('does not call unrelated payload changes hyperlink-only', () => {
    const before = {
      constellations: { const7: { params: [1] } },
      hyperlinks: [{ id: 'old' }],
    }
    const after = {
      constellations: { const7: { params: [2] } },
      hyperlinks: [{ id: 'new' }],
    }
    expect(
      classifyDetailDelta('character', { en: before }, { en: after })
    ).toBeUndefined()
  })
})
