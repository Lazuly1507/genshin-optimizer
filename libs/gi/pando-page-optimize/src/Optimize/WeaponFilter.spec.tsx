import type { ICachedWeapon } from '@genshin-optimizer/gi/db'
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { describe, expect, test, vi } from 'vitest'
import {
  sortOwnedWeapons,
  toggleWeaponGroupExclusion,
  WeaponExclusionControls,
  WeaponExclusionHeader,
} from './WeaponFilter'

const i18n = createInstance()
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      page_optimize: {
        excludeWeapon: 'Exclude',
        excludeWeaponExcluded: 'Excluded',
        excludeWeaponGroup: 'Exclude group',
        excludeWeaponShowMore: '+{{count}} more',
        excludeWeaponShowLess: 'Show less',
        excludeWeapons: 'Excluded Weapons ({{count}})',
        excludeWeaponsClear: 'Clear all exclusions',
      },
    },
  },
})

const w = (id: string, level = 90, refinement = 1): ICachedWeapon =>
  ({
    id,
    key: 'PrimordialJadeWingedSpear',
    level,
    ascension: 6,
    refinement,
    location: '',
    lock: false,
  }) as ICachedWeapon

const renderControls = (
  owned: ICachedWeapon[],
  excluded: string[],
  onChange = vi.fn()
) => {
  render(
    <I18nextProvider i18n={i18n}>
      <WeaponExclusionControls
        owned={owned}
        excluded={excluded}
        onExclusionChange={onChange}
      />
    </I18nextProvider>
  )
  return onChange
}

describe('WeaponExclusionControls', () => {
  test('0 copies renders no control', () => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <WeaponExclusionControls
          owned={[]}
          excluded={[]}
          onExclusionChange={vi.fn()}
        />
      </I18nextProvider>
    )
    expect(container.textContent).toBe('')
  })

  test('1 copy toggles single id', () => {
    const onChange = renderControls([w('a')], [])
    fireEvent.click(screen.getByRole('button', { name: /90\/90 R1/ }))
    expect(onChange).toHaveBeenCalledWith(['a'])
  })

  test('>=2 copies: group toggle, then single chip only affects itself', () => {
    const owned = [w('a'), w('b', 80, 2), w('c', 70, 1)]
    expect(toggleWeaponGroupExclusion(['x'], owned)).toEqual([
      'x',
      'a',
      'b',
      'c',
    ])
    expect(toggleWeaponGroupExclusion(['x', 'a', 'b', 'c'], owned)).toEqual([
      'x',
    ])
    const onChange = renderControls(owned, ['a', 'b', 'c'])
    expect(screen.getByText(/3\/3/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '80/90 R2' }))
    expect(onChange).toHaveBeenCalledWith(['a', 'c'])
  })

  test('clear all', () => {
    const onClear = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <WeaponExclusionHeader count={2} onClear={onClear} />
      </I18nextProvider>
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear all exclusions' })
    )
    expect(onClear).toHaveBeenCalled()
  })

  test('sort: equipped first, then level/ascension/refinement/id', () => {
    const owned = [w('b', 90, 1), w('a', 90, 5), w('eq', 1, 1)]
    expect(sortOwnedWeapons(owned, 'eq').map((x) => x.id)).toEqual([
      'eq',
      'a',
      'b',
    ])
  })
})
