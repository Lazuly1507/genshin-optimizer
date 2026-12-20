import { SandboxStorage } from '@genshin-optimizer/common/database'
import type { IArtifact } from '@genshin-optimizer/gi/good'
import { ArtCharDatabase } from './ArtCharDatabase'
import {
  artifactEditorDraft,
  reconcileArtifactEditorDraft,
  validateArtifactDraft,
} from './DataManagers/ArtifactDataManager'
import { initialCharacter } from './DataManagers/CharacterDataManager'

/**
 * M3.5b: the slim artifact editor has no controls for the advanced
 * GOOD fields, so editing must never lose them. `saveThroughEditor`
 * is exactly the editor's save path (ArtifactEditorSlim): draft from
 * `artifactEditorDraft`, user edits, `reconcileArtifactEditorDraft`,
 * `validateArtifactDraft`, `arts.set` (unequipping only on slot
 * change). The DOM QA covers the same flow through the real modal.
 */
const advanced: IArtifact = {
  setKey: 'EmblemOfSeveredFate',
  rarity: 5,
  level: 0,
  slotKey: 'flower',
  mainStatKey: 'hp',
  substats: [
    { key: 'critRate_', value: 3.9, initialValue: 3.9 },
    { key: 'critDMG_', value: 7.8 },
    { key: 'enerRech_', value: 6.5 },
  ],
  unactivatedSubstats: [{ key: 'atk_', value: 5.8, initialValue: 5.8 }],
  astralMark: true,
  elixirCrafted: true,
  totalRolls: 3,
  location: 'HuTao',
  lock: false,
}

function setup(art: IArtifact = advanced) {
  const database = new ArtCharDatabase(1, new SandboxStorage())
  for (const key of ['HuTao', 'Xingqiu'] as const)
    database.chars.set(key, initialCharacter(key))
  const id = database.arts.new(structuredClone(art))
  return { database, id }
}

function saveThroughEditor(
  database: ArtCharDatabase,
  id: string,
  edit: (draft: IArtifact) => IArtifact
) {
  const initial = artifactEditorDraft(database.arts.get(id)!)
  const valid = validateArtifactDraft(
    reconcileArtifactEditorDraft(initial, edit(structuredClone(initial)))
  )
  if (!valid) return undefined
  database.arts.set(id, {
    ...valid,
    location: valid.slotKey === initial.slotKey ? valid.location : '',
  })
  return database.arts.get(id)
}

const knownUnactivated = (art?: IArtifact) =>
  (art?.unactivatedSubstats ?? [])
    .filter((sub) => sub.key)
    .map(({ key, value, initialValue }) => ({ key, value, initialValue }))

describe('slim editor advanced-field passthrough (M3.5b)', () => {
  test('level/substat/lock/wearer edit keeps all 3 advanced fields in DB and after GOOD round-trip', () => {
    const { database, id } = setup()
    const before = database.arts.get(id)!
    expect(knownUnactivated(before)).toEqual([
      { key: 'atk_', value: 5.8, initialValue: 5.8 },
    ])

    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      level: 3,
      lock: true,
      location: 'Xingqiu',
      substats: draft.substats.map((sub, i) =>
        i === 1 ? { ...sub, value: 7.0 } : sub
      ),
    }))!
    expect(saved.level).toBe(3)
    expect(saved.lock).toBe(true)
    expect(saved.location).toBe('Xingqiu')
    expect(saved.substats[1].value).toBe(7.0)
    // The 3 advanced fields, plus totalRolls and initialValue: intact
    expect(knownUnactivated(saved)).toEqual([
      { key: 'atk_', value: 5.8, initialValue: 5.8 },
    ])
    expect(saved.astralMark).toBe(true)
    expect(saved.elixirCrafted).toBe(true)
    expect(saved.totalRolls).toBe(3)
    expect(saved.substats[0].initialValue).toBe(3.9)

    // Exported GOOD carries them, and a fresh DB import keeps them
    const good = database.exportGOOD()
    const exported = good.artifacts!.find((a) => a.setKey === advanced.setKey)!
    expect(exported.astralMark).toBe(true)
    expect(exported.elixirCrafted).toBe(true)
    expect(exported.totalRolls).toBe(3)
    expect(knownUnactivated(exported)).toEqual([
      { key: 'atk_', value: 5.8, initialValue: 5.8 },
    ])
    const reimported = new ArtCharDatabase(1, new SandboxStorage())
    reimported.importGOOD(good, false, false, false)
    const roundTripped = reimported.arts.values[0]
    expect(knownUnactivated(roundTripped)).toEqual([
      { key: 'atk_', value: 5.8, initialValue: 5.8 },
    ])
    expect(roundTripped.astralMark).toBe(true)
    expect(roundTripped.elixirCrafted).toBe(true)
    expect(roundTripped.totalRolls).toBe(3)
    expect(roundTripped.substats[0].initialValue).toBe(3.9)
    expect(roundTripped.level).toBe(3)
    expect(roundTripped.location).toBe('Xingqiu')
  })

  test('levelling to 4+ unlocks the unactivated line into slot 4 (schema rule)', () => {
    const { database, id } = setup()
    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      level: 4,
    }))!
    // The known line moves, value and initial roll included; it is no
    // longer unactivated, and totalRolls gains exactly the unlock roll
    expect(saved.substats[3]).toMatchObject({
      key: 'atk_',
      value: 5.8,
      initialValue: 5.8,
    })
    expect(knownUnactivated(saved)).toEqual([])
    expect(saved.totalRolls).toBe(4)
    expect(saved.astralMark).toBe(true)
    expect(saved.elixirCrafted).toBe(true)

    const maxed = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      level: 20,
    }))!
    expect(maxed.totalRolls).toBe(8) // 3 starting + 5 upgrade rolls
    expect(maxed.astralMark).toBe(true)
  })

  test('a manually typed 4th line supersedes the unactivated one, no double roll', () => {
    const { database, id } = setup()
    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      level: 4,
      substats: draft.substats.map((sub, i) =>
        i === 3 ? { key: 'def_' as const, value: 7.3 } : sub
      ),
    }))!
    expect(saved.substats[3].key).toBe('def_')
    expect(knownUnactivated(saved)).toEqual([])
    expect(saved.totalRolls).toBe(4) // the typed line IS the unlock roll
  })

  test('an edit colliding with the unactivated key is rejected, not silently dropped', () => {
    const { database, id } = setup()
    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      substats: draft.substats.map((sub, i) =>
        i === 2 ? { key: 'atk_' as const, value: 5.8 } : sub
      ),
    }))
    expect(saved).toBeUndefined()
    expect(knownUnactivated(database.arts.get(id))).toEqual([
      { key: 'atk_', value: 5.8, initialValue: 5.8 },
    ])
  })

  test('re-keying a line drops its initialValue; unknown totalRolls stays unknown', () => {
    const { database, id } = setup({ ...advanced, totalRolls: undefined })
    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      level: 8,
      substats: draft.substats.map((sub, i) =>
        i === 0 ? { key: 'eleMas' as const, value: 23 } : sub
      ),
    }))!
    expect(saved.substats[0].key).toBe('eleMas')
    expect(saved.substats[0].initialValue).toBeUndefined()
    expect(saved.totalRolls).toBeUndefined()
    expect(saved.substats[3].key).toBe('atk_') // unlocked at 8
    expect(saved.astralMark).toBe(true)
    expect(saved.elixirCrafted).toBe(true)
  })

  test('4-line level-20 artifact keeps marks and totalRolls on a value edit', () => {
    const { database, id } = setup({
      ...advanced,
      level: 20,
      substats: [
        { key: 'critRate_', value: 10.9, initialValue: 3.9 },
        { key: 'critDMG_', value: 21.8 },
        { key: 'enerRech_', value: 6.5 },
        { key: 'atk_', value: 5.8, initialValue: 5.8 },
      ],
      unactivatedSubstats: undefined,
      totalRolls: 9,
    })
    const saved = saveThroughEditor(database, id, (draft) => ({
      ...draft,
      lock: true,
      substats: draft.substats.map((sub, i) =>
        i === 1 ? { ...sub, value: 14.0 } : sub
      ),
    }))!
    expect(saved.totalRolls).toBe(9)
    expect(saved.astralMark).toBe(true)
    expect(saved.elixirCrafted).toBe(true)
    expect(saved.substats[0].initialValue).toBe(3.9)
    expect(saved.substats[3].initialValue).toBe(5.8)
  })
})
