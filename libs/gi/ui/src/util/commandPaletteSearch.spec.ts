import { matchesCommandSearch } from './commandPaletteSearch'

describe('command palette search diacritics', () => {
  it('matches Vietnamese labels with or without diacritics', () => {
    expect(
      matchesCommandSearch('Sát Thương Xúc Xắc Tinh Tế', 'Xúc Xắc')
    ).toBe(true)
    expect(matchesCommandSearch('Sát Thương Xúc Xắc Tinh Tế', 'xuc xac')).toBe(
      true
    )
    expect(matchesCommandSearch('Đòn 1 (Hỏa)', 'don 1 hoa')).toBe(true)
    expect(matchesCommandSearch('玄掷玲珑伤害', '玄掷')).toBe(true)
    expect(matchesCommandSearch('Exquisite Throw DMG', 'xuc xac')).toBe(false)
  })
})
