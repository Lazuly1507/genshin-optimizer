import { allTravelerKeys } from '@genshin-optimizer/gi/consts'
import { isActive } from './data/common/conds'
import { genshinCalculatorWithEntries } from './index'
import {
  activePreset,
  dynIsActiveEntry,
  forceOnFieldPreset,
  OFF_FIELD_PRESET,
  presetForFieldContext,
  pandoContextEntries,
  resolveActiveMember,
  TEAM_PRESET,
  teamData,
  travelerEleCondEntries,
  travelerEleCondName,
  travelerMemberSrcs,
  unlockedTravelerKeys,
} from './util'

describe('resolveActiveMember', () => {
  test('solo always uses that member', () => {
    expect(resolveActiveMember(['0'])).toBe('0')
    expect(resolveActiveMember(['2'], '0')).toBe('2')
    expect(resolveActiveMember(['1'], '3')).toBe('1')
  })

  test('team uses requested when present', () => {
    expect(resolveActiveMember(['0', '1', '2'], '1')).toBe('1')
    expect(resolveActiveMember(['0', '1'], '2')).toBe('0')
    expect(resolveActiveMember(['0', '1'])).toBe('0')
  })

  test('empty list falls back to 0', () => {
    expect(resolveActiveMember([])).toBe('0')
  })
})

describe('dynIsActiveEntry', () => {
  test('writes dyn isActive for src', () => {
    const entry = dynIsActiveEntry('2')
    expect(entry.tag).toMatchObject({
      sheet: 'dyn',
      src: '2',
      dst: null,
      q: 'isActive',
    })
    expect(entry.value).toMatchObject({ op: 'const', ex: 1 })
  })
})

describe('traveler ele conds', () => {
  test('names match WR tk.toLowerCase()', () => {
    expect(travelerEleCondName('TravelerAnemo')).toBe('traveleranemo')
    expect(travelerEleCondName('TravelerGeo')).toBe('travelergeo')
  })

  test('unlockedTravelerKeys filters with hasChar', () => {
    expect(
      unlockedTravelerKeys(
        (tk) => tk === 'TravelerAnemo' || tk === 'TravelerGeo'
      )
    ).toEqual(['TravelerAnemo', 'TravelerGeo'])
    expect(unlockedTravelerKeys(() => true)).toEqual([...allTravelerKeys])
  })

  test('travelerMemberSrcs keeps traveler slots', () => {
    expect(
      travelerMemberSrcs([
        { src: '0', charKey: 'TravelerGeo' },
        { src: '1', charKey: 'Nahida' },
        { src: '2', charKey: '' },
        { src: '3' },
      ])
    ).toEqual(['0'])
  })

  test('travelerEleCondEntries writes each src × unlocked key', () => {
    const entries = travelerEleCondEntries(['0', '1'], ['TravelerAnemo'])
    expect(entries).toHaveLength(2)
    expect(entries[0]!.tag).toMatchObject({
      sheet: 'Traveler',
      src: '0',
      dst: null,
      q: 'traveleranemo',
    })
    expect(entries[1]!.tag).toMatchObject({ src: '1', q: 'traveleranemo' })
  })
})

describe('pandoContextEntries', () => {
  test('injects isActive and traveler conds', () => {
    const entries = pandoContextEntries({
      memberKeys: ['0'],
      activeMember: '2',
      travelerSrcs: ['0'],
      unlockedTravelers: ['TravelerAnemo'],
    })
    expect(entries[0]!.tag).toMatchObject({
      sheet: 'dyn',
      src: '0',
      q: 'isActive',
    })
    expect(entries[1]!.tag).toMatchObject({
      sheet: 'Traveler',
      src: '0',
      q: 'traveleranemo',
    })
  })

  test('team without requested active does not inject isActive', () => {
    expect(pandoContextEntries({ memberKeys: ['0', '1'] })).toEqual([])
  })

  test('team keeps requested active member', () => {
    const [active] = pandoContextEntries({
      memberKeys: ['0', '1'],
      activeMember: '1',
    })
    expect(active!.tag.src).toBe('1')
  })

  test('solo calc treats the only member as on-field', () => {
    const calc = genshinCalculatorWithEntries([
      ...teamData(['2']),
      ...pandoContextEntries({ memberKeys: ['2'], activeMember: '0' }),
    ])
    expect(calc.withTag({ src: '2' }).compute(isActive.ifOn(1)).val).toBe(1)
  })
})

describe('preset active contexts', () => {
  test('preset names: team is preset0, member m is preset m+1', () => {
    expect(TEAM_PRESET).toBe('preset0')
    expect((['0', '1', '2', '3'] as const).map(activePreset)).toEqual([
      'preset1',
      'preset2',
      'preset3',
      'preset4',
    ])
  })

  test('presetActives scopes the team entry and adds one context per member', () => {
    const entries = pandoContextEntries({
      memberKeys: ['0', '1', '3'],
      activeMember: '1',
      presetActives: true,
    })
    expect(entries.map(({ tag }) => [tag.preset, tag.src])).toEqual([
      ['preset0', '1'],
      ['preset1', '0'],
      ['preset2', '1'],
      ['preset4', '3'],
    ])
    // Each context has exactly one on-field member.
    const calc = genshinCalculatorWithEntries([
      ...teamData(['0', '1', '3']),
      ...entries,
    ])
    const active = (src: string, preset: string) =>
      calc.withTag({ src, preset } as never).compute(isActive.ifOn(1)).val
    expect(active('0', 'preset0')).toBe(0)
    expect(active('1', 'preset0')).toBe(1)
    expect(active('0', 'preset1')).toBe(1)
    expect(active('1', 'preset1')).toBe(0)
    expect(active('3', 'preset4')).toBe(1)
    expect(active('0', 'preset4')).toBe(0)
  })

  test('default stays unscoped, so preset-less calcs keep their active', () => {
    const [entry] = pandoContextEntries({
      memberKeys: ['0', '1'],
      activeMember: '1',
    })
    expect(entry!.tag.src).toBe('1')
    expect(entry!.tag.preset).toBeUndefined()
    expect(
      pandoContextEntries({ memberKeys: [], presetActives: true })
    ).toEqual([])
  })

  test('forceOnFieldPreset: only an off-field member 0 with the flag on', () => {
    const team = { memberKeys: ['0', '1', '2'] as const, activeMember: '1' }
    expect(forceOnFieldPreset({ ...team, forceOnField: true })).toBe('preset1')
    expect(forceOnFieldPreset({ ...team, forceOnField: false })).toBeUndefined()
    // Already on-field, solo, stale active slot and missing active all
    // resolve to 0, so forcing is the team context, never preset1.
    for (const args of [
      { memberKeys: ['0', '1'] as const, activeMember: '0' },
      { memberKeys: ['0'] as const, activeMember: '1' },
      { memberKeys: ['0', '1'] as const, activeMember: '3' },
      { memberKeys: ['0', '1'] as const },
    ])
      expect(
        forceOnFieldPreset({ ...args, forceOnField: true })
      ).toBeUndefined()
    expect(
      forceOnFieldPreset({
        memberKeys: ['0', '3'],
        activeMember: '3',
        forceOnField: true,
      })
    ).toBe('preset1')
  })
  test('M2.5c preset5: isActive false for member 0, no teammate injected', () => {
    expect(OFF_FIELD_PRESET).toBe('preset5')
    for (const memberKeys of [['0'], ['0', '1', '2', '3'], ['0', '3']] as const)
      for (const active of ['0', '1', '3', undefined])
        expect(presetForFieldContext('offField', memberKeys, active)).toBe(
          'preset5'
        )
    expect(presetForFieldContext('team', ['0', '1'], '1')).toBeUndefined()
    const entries = pandoContextEntries({
      memberKeys: ['0', '1', '2', '3'],
      activeMember: '0',
      presetActives: true,
    })
    // Nothing is ever scoped to preset5 -- that absence IS the context.
    expect(entries.some(({ tag }) => tag.preset === 'preset5')).toBe(false)
    const calc = genshinCalculatorWithEntries([
      ...teamData(['0', '1', '2', '3']),
      ...entries,
    ])
    const active = (src: string, preset: string) =>
      calc.withTag({ src, preset } as never).compute(isActive.ifOn(1)).val
    for (const src of ['0', '1', '2', '3'])
      expect(active(src, 'preset5')).toBe(0)
    expect(active('0', 'preset0')).toBe(1) // saved team untouched
  })
})
