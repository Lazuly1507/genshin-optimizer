import type { ICachedArtifact } from '@genshin-optimizer/gi/db'
import type { IArtifact } from '@genshin-optimizer/gi/good'
import { describe, expect, it } from 'vitest'
import { sortArtifacts, validateDraft } from './logic'

const art = (p: Partial<ICachedArtifact>) =>
  ({
    id: 'a',
    setKey: 'EmblemOfSeveredFate',
    rarity: 5,
    level: 20,
    slotKey: 'flower',
    mainStatKey: 'hp',
    substats: [],
    location: '',
    lock: false,
    mainStatVal: 0,
    ...p,
  }) as ICachedArtifact

describe('sortArtifacts', () => {
  const arts = [
    art({ id: 'low', level: 0, rarity: 4, slotKey: 'circlet' }),
    art({ id: 'high', level: 20, rarity: 5, slotKey: 'flower' }),
  ]
  it('sorts level/rarity descending and slot in slot order', () => {
    expect(sortArtifacts(arts, 'level', false).map((a) => a.id)).toEqual([
      'high',
      'low',
    ])
    expect(sortArtifacts(arts, 'rarity', true).map((a) => a.id)).toEqual([
      'low',
      'high',
    ])
    expect(sortArtifacts(arts, 'slot', true).map((a) => a.id)).toEqual([
      'high',
      'low',
    ])
  })
})

describe('validateDraft', () => {
  const good: IArtifact = {
    setKey: 'EmblemOfSeveredFate',
    rarity: 5,
    level: 20,
    slotKey: 'flower',
    mainStatKey: 'hp',
    substats: [
      { key: 'critRate_', value: 7 },
      { key: 'critDMG_', value: 14 },
      { key: 'atk_', value: 10.5 },
      { key: 'enerRech_', value: 11 },
    ],
    location: '',
    lock: false,
  }
  it('accepts a real artifact through the db validator', () => {
    expect(validateDraft(good)?.setKey).toBe('EmblemOfSeveredFate')
  })
  it('rejects duplicate substats, substat=main, bad level/main', () => {
    expect(
      validateDraft({
        ...good,
        substats: [good.substats[0], good.substats[0]],
      })
    ).toBeUndefined()
    expect(
      validateDraft({ ...good, substats: [{ key: 'hp', value: 100 }] })
    ).toBeUndefined()
    expect(validateDraft({ ...good, level: 21 })).toBeUndefined()
    expect(validateDraft({ ...good, mainStatKey: 'atk' })).toBeUndefined()
  })
})
