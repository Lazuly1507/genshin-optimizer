import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'

describe('PandoOptConfig stat filter group A', () => {
  it('old save filters load intact; garbage element drops alone', () => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', {
      statFilters: [
        { tag: { q: 'critRate_', qt: 'final' }, value: 60, isMax: false, disabled: false },
        { tag: { q: 'garbage_', qt: 'final' }, value: 1, isMax: false, disabled: false },
        { tag: { q: 'heal_', qt: 'final' }, value: 20, isMax: false, disabled: false },
        { tag: { q: 'shield_', qt: 'bogus' }, value: 10, isMax: true, disabled: false },
        { tag: { q: 'atkSPD_', qt: 'final', move: 'skill' }, value: 5, isMax: false, disabled: false },
        { tag: { q: 'dmg_', qt: 'final', ele: 'geo', move: 'burst' }, value: 30, isMax: false, disabled: false },
        { tag: { q: 'dmg_', qt: 'final', ele: 'nope', move: 'nope' }, value: 0, isMax: false, disabled: false },
      ],
    })
    const database = new ArtCharDatabase(1, storage)
    const filters = database.pandoOptConfigs.get('pandoOptConfig_0')!.statFilters
    expect(filters.map((f) => f.tag)).toEqual([
      { q: 'critRate_', qt: 'final' },
      { q: 'heal_', qt: 'final' },
      { q: 'shield_', qt: 'premod' },
      { q: 'atkSPD_', qt: 'premod' },
      { q: 'dmg_', qt: 'final', ele: 'geo', move: 'burst' },
      { q: 'dmg_', qt: 'final' },
    ])
  })
})
