import { objKeyMap } from '@genshin-optimizer/common/util'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type {
  OptTargetFrame,
  OptTargetRowInput,
} from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  deriveOptTarget,
  enemyDebuff,
  forceOnFieldPreset,
  genshinCalculatorWithEntries,
  lookupFormulaRef,
  ownBuff,
  pandoContextEntries,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  validateFormulaRef,
  weaponData,
  weightedOptTotal,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile } from '@genshin-optimizer/pando/engine'
import { createSolverConfig } from './index'

// M2b golden checks for the one derivation (`deriveOptTarget`) the solver
// caller and every preview share. Real case, same team as the
// forceOnField golden: Xiangling off-field behind Bennett (Bennett Q
// on-field ATK, Yelan A4 Accord 60% off-field share), so a forced row and
// a team row of the SAME formula genuinely differ.
const srcs = ['0', '1', '2', '3'] as const
const party = ['Xiangling', 'Bennett', 'Yelan', 'Ganyu'] as const
const weapons = { 0: 'FavoniusLance', 1: 'FavoniusSword' } as const
function buildCalc(
  activeMember: (typeof srcs)[number] = '1',
  bennettQ = true,
  amp = ''
) {
  return genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...party.flatMap((key, i) =>
      withMember(
        srcs[i]!,
        ...charData({
          key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: 0,
        }),
        ...(weapons[i as 0 | 1]
          ? weaponData({
              key: weapons[i as 0 | 1],
              level: 90,
              ascension: 6,
              refinement: 1,
              location: '',
              lock: false,
            })
          : []),
        ...(i === 0 ? artifactsData([]) : [])
      )
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(amp),
    enemyDebuff.reaction.cata.add(''),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({
      memberKeys: srcs,
      activeMember,
      presetActives: true,
    }),
    beta7350Entry(true),
    ...(bennettQ
      ? [conditionalEntries('Bennett' as never, '1', null)('activeInArea', 1)]
      : []),
    conditionalEntries('Yelan' as never, '2', null)('a4Stacks', 9),
    ...resonanceEntries({}),
  ]).withTag({ src: '0', dst: null, preset: TEAM_PRESET })
}
const calc = buildCalc()
const burst = { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' }
const skill = { sheet: 'Xiangling', name: 'skill', dim: 'dmg' }
const row = (
  ref: typeof burst,
  weight: number,
  field: boolean | 'team' | 'onField' | 'offField'
): OptTargetRowInput => ({
  ref,
  weight,
  field: typeof field === 'boolean' ? (field ? 'onField' : 'team') : field,
})
const derive = (over: Partial<Parameters<typeof deriveOptTarget>[0]> = {}) =>
  deriveOptTarget({
    ref: burst,
    forceOnField: false,
    multiOpt: { enabled: false, rows: [] },
    memberKeys: srcs,
    activeMember: '1',
    ...over,
  })
const enabled = (rows: OptTargetRowInput[]) =>
  derive({ multiOpt: { enabled: true, rows } })

const art = (slotKey: ArtifactSlotKey, n: number): ICachedArtifact =>
  ({
    id: `${slotKey}-${n}`,
    slotKey,
    setKey: 'GladiatorsFinale',
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
    mainStatVal: 100 + n * 17,
    substats: [
      { key: 'eleMas', value: n * 23 },
      { key: 'critDMG_', value: (2 - n) * 11 },
    ],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as ICachedArtifact
const filters = [
  {
    tag: { qt: 'final' as const, q: 'atk' as const },
    value: 1000,
    isMax: false,
  },
]
function solverConfig(frames: OptTargetFrame[], calcArg = calc) {
  return createSolverConfig({
    calc: calcArg,
    frames,
    statFilters: filters,
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: 'FavoniusLance',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      } as ICachedWeapon,
    ],
    artsBySlot: objKeyMap(allArtifactSlotKeys, (s) =>
      [0, 1, 2].map((n) => art(s, n))
    ),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
}
/** ONE compile of the whole config, evaluated on the first candidate set. */
const values = (frames: OptTargetFrame[], calcArg = calc) => {
  const cfg = solverConfig(frames, calcArg)
  return compile(
    cfg.nodes,
    'q',
    cfg.candidates.length
  )(cfg.candidates.map((c) => c[0]))
}
/** Brute-force top build (ids + exact value) from one compiled config. */
function topBuild(frames: OptTargetFrame[]) {
  const cfg = solverConfig(frames)
  const fn = compile(cfg.nodes, 'q', cfg.candidates.length)
  let best: { ids: string[]; value: number } | undefined
  const walk = (i: number, picked: (typeof cfg.candidates)[number]) => {
    if (i === cfg.candidates.length) {
      const value = fn(picked)[0]!
      if (!best || value > best.value)
        best = { ids: picked.map((c) => c.id as string), value }
      return
    }
    for (const c of cfg.candidates[i]!) walk(i + 1, [...picked, c])
  }
  walk(0, [])
  return best!
}
/** The exact frame the pre-M2 Optimize page built by hand (61b607bf). */
const oldFrame = (forceOnField: boolean): OptTargetFrame[] => [
  {
    tag: lookupFormulaRef(validateFormulaRef(burst))!.tag,
    multiplier: 1,
    preset: forceOnFieldPreset({
      forceOnField,
      memberKeys: srcs,
      activeMember: '1',
    }),
  },
]

describe('M2b deriveOptTarget golden', () => {
  test('off: nodes JSON and top build bit-identical to the pre-M2 frame', () => {
    for (const forceOnField of [false, true]) {
      const next = derive({ forceOnField })
      expect(next.error).toBeUndefined()
      expect(next.frames).toEqual(oldFrame(forceOnField))
      // Whole detached config, stat filter and set nodes included. The
      // forceOnField.spec 23316-char pin anchors this same flag-off shape
      // to the 40f0390e/61b607bf baseline; here the derivation is proven
      // to feed it the identical frame.
      expect(JSON.stringify(solverConfig(next.frames).nodes)).toBe(
        JSON.stringify(solverConfig(oldFrame(forceOnField)).nodes)
      )
      expect(topBuild(next.frames)).toEqual(topBuild(oldFrame(forceOnField)))
    }
    // Stored rows are inert while disabled.
    expect(
      derive({
        multiOpt: { enabled: false, rows: [row(skill, 9, true)] },
      }).frames
    ).toEqual(oldFrame(false))
  })

  test('one row at weight 1 === single, flag off and on, filters included', () => {
    for (const forceOnField of [false, true]) {
      const multi = enabled([row(burst, 1, forceOnField)])
      expect(JSON.stringify(solverConfig(multi.frames).nodes)).toBe(
        JSON.stringify(solverConfig(oldFrame(forceOnField)).nodes)
      )
      expect(topBuild(multi.frames)).toEqual(topBuild(oldFrame(forceOnField)))
    }
    // Muting every other row is still single-target (filter follows it).
    const muted = enabled([row(skill, 0, false), row(burst, 1, true)])
    expect(muted.frames).toHaveLength(1)
    expect(JSON.stringify(solverConfig(muted.frames).nodes)).toBe(
      JSON.stringify(solverConfig(oldFrame(true)).nodes)
    )
  })

  test('mixed presets: one objective node, forced eats Bennett Q, team does not, linear total', () => {
    const off = values(enabled([row(burst, 1, false)]).frames)
    const on = values(enabled([row(burst, 1, true)]).frames)
    const skillTeam = values(enabled([row(skill, 1, false)]).frames)
    expect(on[0]).toBeGreaterThan(off[0]!)
    const mixed = enabled([
      row(burst, 2.5, true),
      row(burst, 1, false),
      row(skill, 0.5, false),
    ])
    expect(mixed.rows.map((r) => r.fieldContext)).toEqual([
      'onField',
      'team',
      'team',
    ])
    expect(mixed.frames.map((f) => f.preset)).toEqual([
      'preset1',
      undefined,
      undefined,
    ])
    const cfg = solverConfig(mixed.frames)
    // One compile unit: 1 objective node (the whole weighted sum) + 1 stat
    // filter + 2 set nodes, however many rows -- `createSolverConfig`
    // detaches once and the worker compiles `cfg.nodes` once.
    expect(cfg.nodes).toHaveLength(4)
    const vals = compile(
      cfg.nodes,
      'q',
      cfg.candidates.length
    )(cfg.candidates.map((c) => c[0]))
    expect(vals[0]).toBeCloseTo(
      weightedOptTotal([
        { weight: 2.5, value: on[0]! },
        { weight: 1, value: off[0]! },
        { weight: 0.5, value: skillTeam[0]! },
      ]),
      6
    )
    // No leak either way: the same formula forced+team at weight 1 is the
    // exact sum of the two single contexts, and with several frames the
    // MIN ATK filter stays in the team context bit for bit (Bennett Q does
    // NOT reach it), unlike the single forced frame above.
    const both = values(
      enabled([row(burst, 1, true), row(burst, 1, false)]).frames
    )
    expect(both[0]).toBe(on[0]! + off[0]!)
    expect(on[1]).toBeGreaterThan(off[1]!)
    expect(vals[1]).toBe(off[1])
    expect(both[1]).toBe(off[1])
  })

  test('controlled errors, never a crash or a silent single fall-back', () => {
    expect(enabled([])).toMatchObject({ error: 'emptyRows', frames: [] })
    expect(
      enabled([row({ sheet: 'Xiangling', name: 'gone', dim: 'dmg' }, 1, false)])
    ).toMatchObject({ error: 'emptyRows', frames: [], invalidCount: 1 })
    expect(enabled([row(burst, 0, true), row(skill, 0, false)])).toMatchObject({
      error: 'zeroWeight',
      frames: [],
      totalWeight: 0,
    })
    expect(derive({ ref: undefined })).toMatchObject({
      error: 'noTarget',
      frames: [],
    })
    // Anomalous weights drop only their row (the DB already sanitises
    // stored ones; the derivation does not trust that).
    const some = enabled([
      row(burst, Number.NaN, false),
      row(burst, -1, false),
      row(burst, Number.POSITIVE_INFINITY, false),
      row(skill, 2, false),
    ])
    expect(some.invalidCount).toBe(3)
    expect(some.rows.map((r) => r.index)).toEqual([3])
    expect(some.error).toBeUndefined()
    // Already on-field: forcing is the team preset, nodes unchanged.
    const already = deriveOptTarget({
      ref: burst,
      forceOnField: false,
      multiOpt: { enabled: true, rows: [row(burst, 1, true)] },
      memberKeys: srcs,
      activeMember: '0',
    })
    expect(already.frames[0]?.preset).toBeUndefined()
  })
})

describe('M2.5c tri-state golden (team / onField / offField=preset5)', () => {
  const deriveFor = (activeMember: string, rows: OptTargetRowInput[]) =>
    deriveOptTarget({
      ref: burst,
      forceOnField: false,
      multiOpt: { enabled: true, rows },
      memberKeys: srcs,
      activeMember,
    })
  const one = (
    active: '0' | '1',
    field: 'team' | 'onField' | 'offField',
    calcArg = buildCalc(active)
  ) => {
    const d = deriveFor(active, [row(burst, 1, field)])
    return { d, vals: values(d.frames, calcArg) }
  }

  test('slot 0 on-field: team and onField eat Bennett Q, offField does not, no teammate leak', () => {
    const team = one('0', 'team')
    const on = one('0', 'onField')
    const off = one('0', 'offField')
    expect(team.d.frames[0]?.preset).toBeUndefined()
    expect(on.d.frames[0]?.preset).toBeUndefined() // already there: no-op
    expect(off.d.frames[0]?.preset).toBe('preset5')
    expect(on.vals[0]).toBe(team.vals[0])
    expect(off.vals[0]).toBeLessThan(team.vals[0]!)
    // No leak in either direction: with Bennett Q unticked the offField
    // value does not move by one bit (his on-field ATK reaches nobody and
    // he is not injected as active), while the team value drops.
    const noQ = buildCalc('0', false)
    expect(one('0', 'offField', noQ).vals[0]).toBe(off.vals[0])
    expect(one('0', 'team', noQ).vals[0]).toBeLessThan(team.vals[0]!)
    // Single explicit-preset frame: the MIN ATK filter follows it into
    // preset5 (M2 stat-filter rule kept), so it loses Bennett Q too.
    expect(off.vals[1]).toBeLessThan(team.vals[1]!)
    expect(off.vals[1]).toBe(one('0', 'team', noQ).vals[1])
  })

  test('slot 0 not on-field: team no, onField yes, offField no; offField ignores who is saved active', () => {
    const team = one('1', 'team')
    const on = one('1', 'onField')
    const off = one('1', 'offField')
    expect([team, on, off].map((x) => x.d.frames[0]?.preset)).toEqual([
      undefined,
      'preset1',
      'preset5',
    ])
    expect(on.vals[0]).toBeGreaterThan(team.vals[0]!)
    // Xiangling inactive either way here, and nobody-active changes
    // nothing else for her: exact equality, Bennett Q ticked or not.
    expect(off.vals[0]).toBe(team.vals[0])
    expect(one('1', 'offField', buildCalc('1', false)).vals[0]).toBe(
      off.vals[0]
    )
    // The decisive preset5 property: the same row is bit-identical
    // whichever member the saved team has on-field.
    expect(one('0', 'offField').vals[0]).toBe(off.vals[0])
    expect(one('0', 'onField').vals[0]).toBe(on.vals[0])
  })

  test('all three contexts in one compile: linear total, filters stay team', () => {
    for (const active of ['0', '1'] as const) {
      const c = buildCalc(active)
      const rows = [
        row(burst, 1, 'team'),
        row(burst, 2, 'onField'),
        row(burst, 3, 'offField'),
        row(skill, 0.5, 'offField'),
      ]
      const mixed = deriveFor(active, rows)
      expect(mixed.rows.map((r) => r.fieldContext)).toEqual([
        'team',
        'onField',
        'offField',
        'offField',
      ])
      const cfg = solverConfig(mixed.frames, c)
      // One compile unit however many contexts: 1 objective + 1 filter +
      // 2 set nodes, each read pinning its own preset.
      expect(cfg.nodes).toHaveLength(4)
      const singles = rows.map(
        (r) => values(deriveFor(active, [r]).frames, c)[0]! / r.weight
      )
      const vals = values(mixed.frames, c)
      expect(vals[0]).toBeCloseTo(
        weightedOptTotal(
          rows.map((r, i) => ({ weight: r.weight, value: singles[i]! }))
        ),
        6
      )
      // Several frames: MIN ATK filter is the team context bit for bit.
      expect(vals[1]).toBe(one(active, 'team', c).vals[1])
    }
  })
})

describe('M4a field context x reaction, numeric oracle', () => {
  test('onField Vaporize eats Bennett Q; team/on/off mixed in one compile', () => {
    // Xiangling off-field behind Bennett, team reaction Melt. The oracle
    // is whole calcs with the TEAM reaction set each way, same candidates.
    const melt = buildCalc('1', true, 'melt')
    const vape = buildCalc('1', true, 'vaporize')
    const none = buildCalc('1', true, '')
    const plain = (
      field: 'team' | 'onField' | 'offField',
      calcArg: typeof melt,
      weight = 1
    ) => values(enabled([row(burst, weight, field)]).frames, calcArg)[0]!
    const onVape = enabled([
      { ...row(burst, 1, 'onField'), reaction: 'vaporize' as const },
    ])
    // Not just finite: the forced vaporized row is digit-for-digit the
    // onField row of a team-Vaporize calc, Bennett Q included, and
    // strictly above both the team-context vaporized hit and the forced
    // unreacted hit.
    expect(values(onVape.frames, melt)[0]).toBeCloseTo(
      plain('onField', vape),
      6
    )
    expect(plain('onField', vape)).toBeGreaterThan(plain('team', vape))
    expect(plain('onField', vape)).toBeGreaterThan(plain('onField', none))
    // All three contexts, three reaction choices, one compile.
    const mixed = enabled([
      { ...row(burst, 2, 'onField'), reaction: 'vaporize' as const },
      { ...row(burst, 1, 'offField'), reaction: 'none' as const },
      row(skill, 3, 'team'), // inherits team Melt
    ])
    expect(mixed.frames.map((f) => [f.preset, f.tag['rxn']])).toEqual([
      ['preset1', 'vaporize'],
      ['preset5', 'none'],
      [undefined, undefined],
    ])
    expect(values(mixed.frames, melt)[0]).toBeCloseTo(
      plain('onField', vape, 2) +
        plain('offField', none, 1) +
        values(enabled([row(skill, 3, 'team')]).frames, melt)[0]!,
      6
    )
  })
})
