import {
  defaultQuickPieces,
  quickPiecesToArtifacts,
  validateQuickPiece,
} from './quickCreate'

describe('quick create 5 artifacts', () => {
  const setKey = 'EmblemOfSeveredFate' as const

  test('defaults are valid for all 5 slots', () => {
    for (const piece of defaultQuickPieces())
      expect(validateQuickPiece(piece, setKey, 5, 20)).toEqual([])
  })

  test('duplicate substats are rejected', () => {
    const piece = defaultQuickPieces()[0]
    piece.substats[1] = { ...piece.substats[0] }
    expect(
      validateQuickPiece(piece, setKey, 5, 20).map((e) => e.code)
    ).toContain('duplicateSubstat')
  })

  test('substat matching main stat is rejected', () => {
    const piece = defaultQuickPieces()[2] // sands, main atk_
    piece.substats[0] = { key: 'atk_', value: 10.5 }
    expect(
      validateQuickPiece(piece, setKey, 5, 20).map((e) => e.code)
    ).toContain('substatEqualsMain')
  })

  test('out-of-range and missing values are rejected', () => {
    const piece = defaultQuickPieces()[0]
    piece.substats[0] = { key: 'critRate_', value: 999 }
    piece.substats[1] = { key: 'critDMG_', value: 0 }
    const codes = validateQuickPiece(piece, setKey, 5, 20).map((e) => e.code)
    expect(codes).toContain('valueRange')
    expect(codes).toContain('valueMissing')
  })

  test('3-line piece is allowed, 2-line piece is not', () => {
    const piece = defaultQuickPieces()[0]
    piece.substats[3] = { key: '', value: 0 }
    expect(validateQuickPiece(piece, setKey, 5, 20)).toEqual([])
    piece.substats[2] = { key: '', value: 0 }
    expect(
      validateQuickPiece(piece, setKey, 5, 20).map((e) => e.code)
    ).toContain('tooFewSubstats')
  })

  test('converts to 5 artifacts of the same set, one per slot', () => {
    const artifacts = quickPiecesToArtifacts(
      defaultQuickPieces(),
      setKey,
      5,
      20
    )
    expect(artifacts).toHaveLength(5)
    expect(new Set(artifacts.map((a) => a.slotKey)).size).toBe(5)
    expect(artifacts.every((a) => a.setKey === setKey)).toBe(true)
    expect(artifacts.every((a) => a.rarity === 5 && a.level === 20)).toBe(true)
  })
})
