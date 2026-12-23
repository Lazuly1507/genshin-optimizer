import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import {
  newPandoStatFilterTag,
  pandoStatFilterReactionKeys,
} from './PandoOptConfigDataManager'

describe('PandoOptConfig stat filter group A', () => {
  it('old save filters load intact; garbage element drops alone', () => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', {
      statFilters: [
        {
          tag: { q: 'critRate_', qt: 'final' },
          value: 60,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'garbage_', qt: 'final' },
          value: 1,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'heal_', qt: 'final' },
          value: 20,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'shield_', qt: 'bogus' },
          value: 10,
          isMax: true,
          disabled: false,
        },
        {
          tag: { q: 'atkSPD_', qt: 'final', move: 'skill' },
          value: 5,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'dmg_', qt: 'final', ele: 'geo', move: 'burst' },
          value: 30,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'dmg_', qt: 'final', ele: 'nope', move: 'nope' },
          value: 0,
          isMax: false,
          disabled: false,
        },
      ],
    })
    const database = new ArtCharDatabase(1, storage)
    const filters =
      database.pandoOptConfigs.get('pandoOptConfig_0')!.statFilters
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

describe('PandoOptConfig stat filter group B', () => {
  it('group B keys load; each garbage row drops alone, array survives', () => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', {
      statFilters: [
        {
          tag: { q: 'incHeal_', qt: 'final' },
          value: 20,
          isMax: false,
          disabled: false,
        },
        // Unparseable rows: not an object, tag not an object, q not a
        // string. None of them may wipe the valid rows around them.
        'garbage',
        { tag: 'garbage', value: 1, isMax: false, disabled: false },
        {
          tag: { q: 42, qt: 'final' },
          value: 1,
          isMax: false,
          disabled: false,
        },
        null,
        {
          tag: { q: 'moveSPD_', qt: 'base' },
          value: 10,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'cdRed_', qt: 'premod', ele: 'pyro', reaction: 'melt' },
          value: -5,
          isMax: true,
          disabled: false,
        },
        {
          tag: { q: 'res_', qt: 'final', ele: 'pyro' },
          value: 40,
          isMax: false,
          disabled: false,
        },
        // res_ without a valid element has no bucket: row drops.
        {
          tag: { q: 'res_', qt: 'final' },
          value: 40,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'res_', qt: 'final', ele: 'nope' },
          value: 40,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
          value: 15,
          isMax: false,
          disabled: false,
        },
        {
          tag: {
            q: 'reaction_dmg_',
            qt: 'base',
            reaction: 'lunarcharged',
            ele: 'hydro',
            move: 'burst',
          },
          value: 20,
          isMax: false,
          disabled: true,
        },
        // reaction_dmg_ without a valid reaction: row drops.
        {
          tag: { q: 'reaction_dmg_', qt: 'final' },
          value: 15,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'crystallize' },
          value: 15,
          isMax: false,
          disabled: false,
        },
        // Postponed / not offered buckets stay out of the whitelist.
        {
          tag: { q: 'baseDmg_', qt: 'final', reaction: 'bloom' },
          value: 10,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'specialDmg_', qt: 'final', reaction: 'bloom' },
          value: 10,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'transformative_dmg_', qt: 'final' },
          value: 10,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'elevated_', qt: 'final' },
          value: 10,
          isMax: false,
          disabled: false,
        },
        {
          tag: { q: 'critRate_', qt: 'final' },
          value: 60,
          isMax: false,
          disabled: false,
        },
      ],
    })
    const database = new ArtCharDatabase(1, storage)
    const filters =
      database.pandoOptConfigs.get('pandoOptConfig_0')!.statFilters
    expect(filters.map((f) => f.tag)).toEqual([
      { q: 'incHeal_', qt: 'final' },
      // base is meaningless for group B: normalized to final.
      { q: 'moveSPD_', qt: 'final' },
      // Irrelevant dimensions are stripped.
      { q: 'cdRed_', qt: 'premod' },
      { q: 'res_', qt: 'final', ele: 'pyro' },
      { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
      { q: 'reaction_dmg_', qt: 'final', reaction: 'lunarcharged' },
      { q: 'critRate_', qt: 'final' },
    ])
    expect(filters.map((f) => f.value)).toEqual([20, 10, -5, 40, 15, 20, 60])
    expect(filters[5]!.disabled).toBe(true)
  })

  it('every whitelisted reaction survives; new tags carry dimensions', () => {
    expect(pandoStatFilterReactionKeys).toHaveLength(18)
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', {
      statFilters: pandoStatFilterReactionKeys.map((reaction) => ({
        tag: { q: 'reaction_dmg_', qt: 'final', reaction },
        value: 1,
        isMax: false,
        disabled: false,
      })),
    })
    const database = new ArtCharDatabase(1, storage)
    const filters =
      database.pandoOptConfigs.get('pandoOptConfig_0')!.statFilters
    expect(filters.map((f) => f.tag.reaction)).toEqual([
      ...pandoStatFilterReactionKeys,
    ])
    expect(newPandoStatFilterTag('res_')).toEqual({
      q: 'res_',
      qt: 'final',
      ele: 'physical',
    })
    expect(newPandoStatFilterTag('reaction_dmg_')).toEqual({
      q: 'reaction_dmg_',
      qt: 'final',
      reaction: 'overloaded',
    })
    expect(newPandoStatFilterTag('incHeal_')).toEqual({
      q: 'incHeal_',
      qt: 'final',
    })
  })

  it('non-array statFilters still falls back to empty, config survives', () => {
    const storage = new SandboxStorage()
    storage.set('pandoOptConfig_0', { statFilters: 'garbage', levelLow: 3 })
    const database = new ArtCharDatabase(1, storage)
    const config = database.pandoOptConfigs.get('pandoOptConfig_0')!
    expect(config.statFilters).toEqual([])
    expect(config.levelLow).toBe(3)
  })
})
