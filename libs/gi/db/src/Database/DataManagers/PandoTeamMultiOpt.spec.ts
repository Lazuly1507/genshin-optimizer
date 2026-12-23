import { SandboxStorage } from '@genshin-optimizer/common/database'
import { describe, expect, it } from 'vitest'
import { ArtCharDatabase } from '../ArtCharDatabase'
import { initialPandoTeam } from './PandoTeamDataManager'

// M2a Multi-Opt schema: layered `.catch` so no malformed slice can delete
// more than itself -- a bad row drops only that row (never the rows around
// it, never the team), a bad weight/flag inside a good row takes its safe
// default, and saves predating the field are exactly single-target.
const conditional = {
  sheet: 'Bennett',
  src: '1',
  dst: null,
  condKey: 'activeInArea',
  condValue: 1,
}
const ref = { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' }
const ref2 = { sheet: 'Xiangling', name: 'skill', dim: 'dmg' }
function savedTeam(overrides: Record<string, unknown> = {}) {
  return {
    conditionals: [conditional],
    enemyLvl: 100,
    ref,
    teammates: ['Bennett', '', ''],
    activeMember: '1',
    ...overrides,
  }
}
function databaseWith(team: Record<string, unknown>) {
  const storage = new SandboxStorage()
  storage.set('pandoTeam_Xiangling', team)
  return { storage, database: new ArtCharDatabase(1, storage) }
}
const teamOf = (t: Record<string, unknown>) =>
  databaseWith(t).database.pandoTeams.get('Xiangling')

describe('PandoTeam multiOpt', () => {
  it('defaults disabled/empty on new, old and malformed saves, team intact', () => {
    expect(initialPandoTeam().multiOpt).toEqual({ enabled: false, rows: [] })
    for (const multiOpt of [
      undefined,
      'yes',
      null,
      42,
      { enabled: 'yes', rows: 'nope' },
      { rows: {} },
    ]) {
      const team = teamOf(savedTeam(multiOpt === undefined ? {} : { multiOpt }))
      expect(team?.multiOpt).toEqual({ enabled: false, rows: [] })
      expect(team?.conditionals).toEqual([conditional])
      expect(team?.teammates).toEqual(['Bennett', '', ''])
      expect(team?.ref).toEqual(ref)
    }
    // A malformed `enabled` alone must not take good rows with it.
    expect(
      teamOf(
        savedTeam({
          multiOpt: {
            enabled: 1,
            rows: [{ ref, weight: 2, forceOnField: true }],
          },
        })
      )?.multiOpt
    ).toEqual({
      enabled: false,
      rows: [{ ref, weight: 2, field: 'onField', reaction: 'team' }],
    })
  })

  it('one broken row between good rows drops only itself', () => {
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: [
            { id: 'a', ref, weight: 2.5, forceOnField: true },
            { ref: 'burst', weight: 1, forceOnField: false },
            null,
            'row',
            { ref: { sheet: 'Xiangling', name: '', dim: 'dmg' }, weight: 1 },
            { ref: { sheet: 'Xiangling', name: 'skill' }, weight: 1 },
            { id: 'b', ref: ref2, weight: 0, forceOnField: false },
          ],
        },
      })
    )
    expect(team?.multiOpt).toEqual({
      enabled: true,
      rows: [
        { id: 'a', ref, weight: 2.5, field: 'onField', reaction: 'team' },
        { id: 'b', ref: ref2, weight: 0, field: 'team', reaction: 'team' },
      ],
    })
    expect(team?.conditionals).toEqual([conditional])
    expect(team?.activeMember).toBe('1')
  })

  it('anomalous weights take the safe default 1, 0 and decimals kept', () => {
    const weights = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -3,
      '',
      '2',
      null,
      undefined,
      0,
      0.25,
      12,
    ]
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: weights.map((weight, i) => ({
            ref: { ...ref, name: `n${i}` },
            ...(weight === undefined ? {} : { weight }),
            forceOnField: i % 2 === 0,
          })),
        },
      })
    )
    expect(team?.multiOpt.rows.map((r) => r.weight)).toEqual([
      1, 1, 1, 1, 1, 1, 1, 1, 0, 0.25, 12,
    ])
    // Bad flag / id inside a good row fall back on their own.
    expect(
      teamOf(
        savedTeam({
          multiOpt: {
            enabled: true,
            rows: [{ id: 7, ref, weight: 3, forceOnField: 'yes' }],
          },
        })
      )?.multiOpt.rows
    ).toEqual([{ ref, weight: 3, field: 'team', reaction: 'team' }])
  })

  it('survives setMultiOpt, reload and GOOD import/export', () => {
    const { storage, database } = databaseWith(savedTeam())
    const multiOpt = {
      enabled: true,
      rows: [
        {
          id: 'a',
          ref,
          weight: 2.5,
          field: 'onField' as const,
          reaction: 'vaporize' as const,
        },
        {
          id: 'b',
          ref: ref2,
          weight: 1,
          field: 'offField' as const,
          reaction: 'none' as const,
        },
      ],
    }
    database.pandoTeams.setMultiOpt('Xiangling', multiOpt)
    const reloaded = new ArtCharDatabase(1, storage)
    expect(reloaded.pandoTeams.get('Xiangling')?.multiOpt).toEqual(multiOpt)
    const exported = reloaded.exportGOOD()
    const imported = new ArtCharDatabase(1, new SandboxStorage())
    imported.importGOOD(structuredClone(exported), false, false, false)
    expect(imported.pandoTeams.get('Xiangling')?.multiOpt).toEqual(multiOpt)
    // An export written before M2 imports as plain single-target.
    const oldExport = structuredClone(exported)
    // Member-level field: it lives in the member's config now.
    delete (
      (oldExport['pandoTeams'] as Array<Record<string, any>>)[0]![
        'memberConfigs'
      ]['Xiangling'] as Record<string, unknown>
    )['multiOpt']
    const importedOld = new ArtCharDatabase(1, new SandboxStorage())
    importedOld.importGOOD(oldExport, false, false, false)
    expect(importedOld.pandoTeams.get('Xiangling')?.multiOpt).toEqual({
      enabled: false,
      rows: [],
    })
    expect(importedOld.pandoTeams.get('Xiangling')?.ref).toEqual(ref)
  })

  it('M2.5c: legacy boolean migrates, malformed field is team for that row only', () => {
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: [
            { id: 't', ref, weight: 1, forceOnField: true },
            { id: 'f', ref, weight: 1, forceOnField: false },
            { id: 'm', ref, weight: 1 },
            {
              id: 'bad',
              ref,
              weight: 1,
              field: 'sideways',
              forceOnField: true,
            },
            { id: 'bad2', ref, weight: 1, field: 7 },
            { id: 'bad3', ref, weight: 1, field: null },
            {
              id: 'off',
              ref: ref2,
              weight: 2,
              field: 'offField',
              forceOnField: true,
            },
            { id: 'on', ref: ref2, weight: 1, field: 'onField' },
            { id: 'tm', ref: ref2, weight: 1, field: 'team' },
          ],
        },
      })
    )
    // true->onField, false/missing->team, malformed->team for that row
    // alone (never the legacy boolean, never a dropped row), and a valid
    // tri-state wins over a stale boolean. Nothing else is lost.
    expect(team?.multiOpt.rows.map((r) => [r.id, r.field])).toEqual([
      ['t', 'onField'],
      ['f', 'team'],
      ['m', 'team'],
      ['bad', 'team'],
      ['bad2', 'team'],
      ['bad3', 'team'],
      ['off', 'offField'],
      ['on', 'onField'],
      ['tm', 'team'],
    ])
    expect(team?.conditionals).toEqual([conditional])
    expect(team?.teammates).toEqual(['Bennett', '', ''])
    expect(team?.ref).toEqual(ref)
    // The legacy key is never written back.
    expect(JSON.stringify(team?.multiOpt)).not.toContain('forceOnField')
  })

  it('M4a: missing/malformed reaction is team for that row only', () => {
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: [
            { id: 'old', ref, weight: 1, field: 'team' },
            { id: 'bad', ref, weight: 1, field: 'team', reaction: 'burn' },
            { id: 'bad2', ref, weight: 1, field: 'team', reaction: 7 },
            { id: 'vape', ref, weight: 1, field: 'team', reaction: 'vaporize' },
            {
              id: 'none',
              ref: ref2,
              weight: 1,
              field: 'offField',
              reaction: 'none',
            },
            {
              id: 'agg',
              ref: ref2,
              weight: 1,
              field: 'team',
              reaction: 'aggravate',
            },
          ],
        },
      })
    )
    expect(team?.multiOpt.rows.map((r) => [r.id, r.reaction])).toEqual([
      ['old', 'team'],
      ['bad', 'team'],
      ['bad2', 'team'],
      ['vape', 'vaporize'],
      ['none', 'none'],
      ['agg', 'aggravate'],
    ])
    expect(team?.conditionals).toEqual([conditional])
  })
  it('M4a: critMode optional; missing/malformed is team for that row only', () => {
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: [
            { id: 'old', ref, weight: 1, field: 'team', reaction: 'team' },
            {
              id: 'bad',
              ref,
              weight: 1,
              field: 'team',
              reaction: 'team',
              critMode: 'always',
            },
            {
              id: 'bad2',
              ref,
              weight: 1,
              field: 'team',
              reaction: 'team',
              critMode: 7,
            },
            {
              id: 'crit',
              ref,
              weight: 1,
              field: 'onField',
              reaction: 'vaporize',
              critMode: 'crit',
            },
            {
              id: 'avg',
              ref: ref2,
              weight: 1,
              field: 'team',
              reaction: 'none',
              critMode: 'avg',
            },
          ],
        },
      })
    )
    expect(team?.multiOpt.rows.map((r) => [r.id, r.critMode])).toEqual([
      ['old', undefined],
      ['bad', undefined],
      ['bad2', undefined],
      ['crit', 'crit'],
      ['avg', 'avg'],
    ])
    // A default row persists its exact pre-M4a shape: no critMode key.
    expect(JSON.stringify(team?.multiOpt.rows[0])).not.toContain('critMode')
    expect(team?.conditionals).toEqual([conditional])
  })
  it('Đợt B: infusion optional; missing/malformed inherits for that row only', () => {
    const team = teamOf(
      savedTeam({
        multiOpt: {
          enabled: true,
          rows: [
            { id: 'old', ref, weight: 1, field: 'team', reaction: 'team' },
            { id: 'bad', ref, weight: 1, field: 'team', reaction: 'team', infusion: 'geo' },
            { id: 'pyro', ref, weight: 1, field: 'team', reaction: 'vaporize', infusion: 'pyro' },
            { id: 'phys', ref: ref2, weight: 1, field: 'team', reaction: 'none', infusion: 'physical' },
          ],
        },
      })
    )
    expect(team?.multiOpt.rows.map((r) => [r.id, r.infusion])).toEqual([
      ['old', undefined],
      ['bad', undefined],
      ['pyro', 'pyro'],
      ['phys', 'physical'],
    ])
    expect(JSON.stringify(team?.multiOpt.rows[0])).not.toContain('infusion')
    expect(team?.conditionals).toEqual([conditional])
  })
})
