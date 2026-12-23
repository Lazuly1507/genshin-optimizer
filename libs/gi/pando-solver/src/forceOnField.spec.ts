import { objKeyMap } from '@genshin-optimizer/common/util'
import type { Preset } from '@genshin-optimizer/game-opt/engine'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  CharacterKey,
  WeaponKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type { Member, ResonanceTicks, Tag } from '@genshin-optimizer/gi/formula'
import {
  activePreset,
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  enemyDebuff,
  formulaCatalog,
  genshinCalculatorWithEntries,
  own,
  ownBuff,
  pandoContextEntries,
  Read,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile } from '@genshin-optimizer/pando/engine'
import { createSolverConfig } from './index'

// forceOnField: only the optimization target is read in the preset context
// where member 0 is on-field. The golden check is invariance — an off-field
// member 0 forced on-field must be the very same calculation as that member
// actually on-field in the saved team, buffs, off-field shares and all.
const members = ['0', '1', '2', '3'] as const

type Setup = {
  party: CharacterKey[]
  weapons: Partial<Record<number, WeaponKey>>
  conds: Array<[string, number, string, number]>
  ticks?: Partial<ResonanceTicks>
  arts0?: Array<{ set: ArtifactSetKey; stats: [] }>
  target: Tag
  weapon0: WeaponKey
}

function buildCalc(setup: Setup, activeMember: Member, presetActives = true) {
  const srcs = members.slice(0, setup.party.length)
  return genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...setup.party.flatMap((key, i) =>
      withMember(
        srcs[i]!,
        ...charData({
          key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: 0,
        }),
        ...(setup.weapons[i]
          ? weaponData({
              key: setup.weapons[i]!,
              level: 90,
              ascension: 6,
              refinement: 1,
              location: '',
              lock: false,
            })
          : []),
        ...(i === 0 ? artifactsData(setup.arts0 ?? []) : [])
      )
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.reaction.cata.add(''),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({
      memberKeys: srcs,
      activeMember,
      presetActives,
    }),
    beta7350Entry(true),
    ...setup.conds.map(([sheet, i, key, value]) =>
      conditionalEntries(sheet as never, srcs[i]!, null)(key, value)
    ),
    ...resonanceEntries(setup.ticks ?? {}),
  ]).withTag({ src: '0', dst: null, preset: TEAM_PRESET }) // page tag
}
type Calc = ReturnType<typeof buildCalc>

/** Target DMG read the way the preview hook reads it (preset on the read). */
const targetVal = (calc: Calc, tag: Tag, preset: Preset = TEAM_PRESET) =>
  calc.compute(new Read({ src: '0', ...tag }, undefined).with('preset', preset))
    .val
const stat = (calc: Calc, node: never, preset: Preset, src: Member = '0') =>
  calc.withTag({ src, dst: src, preset }).compute(node).val as number

const art = (slotKey: ArtifactSlotKey): ICachedArtifact =>
  ({
    id: `${slotKey}-a`,
    slotKey,
    setKey: 'GladiatorsFinale',
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
    mainStatVal: 100,
    substats: [{ key: 'eleMas', value: 0 }],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as ICachedArtifact

function solverConfig(
  setup: Setup,
  calc: Calc,
  frames: Array<{ tag: Tag; multiplier: number; preset?: Preset }>,
  statFilters: Parameters<typeof createSolverConfig>[0]['statFilters'] = []
) {
  return createSolverConfig({
    calc,
    frames,
    statFilters,
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: setup.weapon0,
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      } as ICachedWeapon,
    ],
    artsBySlot: objKeyMap(allArtifactSlotKeys, (s) => [art(s)]),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
}
const objective = (cfg: ReturnType<typeof solverConfig>) =>
  compile(
    cfg.nodes,
    'q',
    cfg.candidates.length
  )(cfg.candidates.map((c) => c[0]))
const minFilter = (q: 'atk' | 'def', value: number) => [
  { tag: { qt: 'final' as const, q }, value, isMax: false },
]

// Xiangling off-field behind Bennett: Bennett Q (on-field ATK), Yelan A4
// with Accord up (Yelan yin + Ganyu yang, beta on) — 60% off-field share,
// full ramp on-field. Pyro resonance (Xiangling+Bennett) is team-wide.
const xiangling: Setup = {
  party: ['Xiangling', 'Bennett', 'Yelan', 'Ganyu'],
  weapons: { 0: 'FavoniusLance', 1: 'FavoniusSword' },
  conds: [
    ['Bennett', 1, 'activeInArea', 1],
    ['Yelan', 2, 'a4Stacks', 9],
  ],
  target: formulaCatalog.Xiangling!['burst_dmgNado']!.dims['dmg']! as Tag,
  weapon0: 'FavoniusLance',
}
// Noelle behind Gorou: Gorou E banner (on-field flat DEF + Geo DMG at 3
// Geo), Enduring Rock hasShield +15% on-field DMG, geoResShred enemy debuff.
const noelle: Setup = {
  party: ['Noelle', 'Gorou', 'Ningguang', 'Kaeya'],
  weapons: { 0: 'FavoniusGreatsword', 1: 'FavoniusWarbow' },
  conds: [['Gorou', 1, 'inField', 1]],
  ticks: { hasShield: true, geoResShred: true },
  target: formulaCatalog.Noelle!['skill']!.dims['dmg']! as Tag,
  weapon0: 'FavoniusGreatsword',
}

const FORCED = activePreset('0')
const statNodes = [
  ['atk', own.final.atk],
  ['hp', own.final.hp],
  ['def', own.final.def],
  ['critRate_', own.final.critRate_],
  ['critDMG_', own.final.critDMG_],
  ['dmg_', own.premod.dmg_],
  ['eleMas', own.final.eleMas],
  ['enerRech_', own.final.enerRech_],
] as const

/** Forced off-field member 0 === member 0 really on-field, bit for bit. */
function expectGolden(setup: Setup) {
  const offCalc = buildCalc(setup, '1')
  const onCalc = buildCalc(setup, '0')
  const frame = (preset?: Preset) => [
    { tag: setup.target, multiplier: 1, preset },
  ]
  const off = objective(solverConfig(setup, offCalc, frame()))[0]!
  const forced = objective(solverConfig(setup, offCalc, frame(FORCED)))[0]!
  const on = objective(solverConfig(setup, onCalc, frame()))[0]!
  expect(off).toBeGreaterThan(0)
  expect(forced).toBeGreaterThan(off)
  expect(forced).toBe(on)
  // Direct target read (the preview hook's read.with('preset', p)) too.
  expect(targetVal(offCalc, setup.target, FORCED)).toBe(
    targetVal(onCalc, setup.target)
  )
  expect(targetVal(offCalc, setup.target, FORCED)).toBeGreaterThan(
    targetVal(offCalc, setup.target)
  )
  for (const [name, node] of statNodes)
    expect(stat(offCalc, node as never, FORCED), name).toBe(
      stat(onCalc, node as never, TEAM_PRESET)
    )
  return { offCalc, onCalc, off, forced }
}

describe('forceOnField golden invariance', () => {
  test('Xiangling: Bennett Q + Yelan A4 Accord, forced === on-field', () => {
    const { offCalc, onCalc } = expectGolden(xiangling)
    const dmg = (c: Calc, preset: Preset, src: Member = '0') =>
      stat(c, own.premod.dmg_ as never, preset, src)
    // Off-side flips, which a two-on-field design would fail: Yelan A4 at
    // 9 stacks is 32.5% on-field and its 60% Accord share (19.5%) off it,
    // for Xiangling and for the old active Bennett alike.
    expect(dmg(offCalc, TEAM_PRESET)).toBeCloseTo(0.195, 10)
    expect(dmg(offCalc, FORCED)).toBeCloseTo(0.325, 10)
    expect(dmg(offCalc, TEAM_PRESET, '1')).toBeCloseTo(0.325, 10)
    expect(dmg(offCalc, FORCED, '1')).toBeCloseTo(0.195, 10)
    // Bennett also loses his own Burst ATK in the forced context, exactly
    // as when Xiangling is really on-field; Xiangling gains it.
    const atk = (c: Calc, preset: Preset, src: Member) =>
      stat(c, own.final.atk as never, preset, src)
    expect(atk(offCalc, FORCED, '1')).toBe(atk(onCalc, TEAM_PRESET, '1'))
    expect(atk(offCalc, FORCED, '1')).toBeLessThan(
      atk(offCalc, TEAM_PRESET, '1')
    )
    expect(atk(offCalc, FORCED, '0')).toBeGreaterThan(
      atk(offCalc, TEAM_PRESET, '0') + 500
    )
  })

  test('Noelle: Gorou E + Geo resonance shield, forced === on-field', () => {
    const { offCalc } = expectGolden(noelle)
    // Gorou flat DEF and Enduring Rock +15% arrive only in the forced
    // context; the team context (stats table) is untouched.
    expect(stat(offCalc, own.premod.dmg_ as never, TEAM_PRESET)).toBe(0)
    expect(stat(offCalc, own.premod.dmg_ as never, FORCED)).toBeCloseTo(
      0.15,
      10
    )
    expect(stat(offCalc, own.final.def as never, FORCED)).toBeGreaterThan(
      stat(offCalc, own.final.def as never, TEAM_PRESET) + 300
    )
  })

  test('flag off: detached nodes identical to a calc without presetActives', () => {
    const filters = [
      {
        tag: { qt: 'final' as const, q: 'atk' as const },
        value: 1000,
        isMax: false,
      },
    ]
    const frames = [{ tag: xiangling.target, multiplier: 1 }]
    const next = solverConfig(
      xiangling,
      buildCalc(xiangling, '1'),
      frames,
      filters
    )
    const old = solverConfig(
      xiangling,
      buildCalc(xiangling, '1', false),
      frames,
      filters
    )
    expect(JSON.stringify(next.nodes)).toBe(JSON.stringify(old.nodes))
    expect(next.minimum).toEqual(old.minimum)
    // Golden size of this exact flag-off case (Xiangling target + MIN ATK
    // 1000). At 40f0390e the stat-filter preset was hardcoded
    // TEAM_PRESET, and a preset-less frame still resolves to TEAM_PRESET,
    // so these are the 40f0390e nodes, 23316 chars of JSON. Only a
    // legitimate data change to this team should move it.
    expect(JSON.stringify(next.nodes).length).toBe(23316)
    // Intentional change from the first forceOnField version, which
    // asserted the ATK filter stayed in the team context
    // (objective(forced)[1] === objective(next)[1]): a single forced
    // frame now takes its stat filters with it, so Bennett Q reaches the
    // MIN ATK constraint exactly as it reaches the objective. Golden
    // keep/reject cases below; mixed frames still stay in the team
    // context (next test).
    const forced = solverConfig(
      xiangling,
      buildCalc(xiangling, '1'),
      [{ ...frames[0]!, preset: FORCED }],
      filters
    )
    expect(objective(forced)[0]).toBeGreaterThan(objective(next)[0]!)
    expect(objective(forced)[1]).toBeGreaterThan(objective(next)[1]!)
  })

  test('mixed frames in one config: forced + team, exact sum', () => {
    const calc = buildCalc(xiangling, '1')
    const team = { tag: xiangling.target, multiplier: 1 }
    const forced = { ...team, preset: FORCED }
    const filters = minFilter('atk', 4000)
    const vals = (frames: Array<typeof team & { preset?: Preset }>) =>
      objective(solverConfig(xiangling, calc, frames, filters))
    const off = vals([team])
    const on = vals([forced])
    expect(vals([forced, team])[0]).toBe(on[0]! + off[0]!)
    // Only a single explicit-preset frame moves the stat filter. Every
    // other shape keeps the team context bit for bit: mixed forced+team,
    // several frames even when all are forced, no frame at all, and a
    // single frame explicitly in the team context. With mixed contexts
    // there is no single context a constraint could honestly describe.
    expect(on[1]).toBeGreaterThan(off[1]!)
    for (const frames of [
      [forced, team],
      [team, forced],
      [forced, forced],
      [],
      [{ ...team, preset: TEAM_PRESET }],
    ])
      expect(vals(frames)[1]).toBe(off[1])
  })

  test('group A dmg_ filter: single forced frame moves it, multi stays team', () => {
    const calc = buildCalc(xiangling, '1')
    const team = { tag: xiangling.target, multiplier: 1 }
    const forced = { ...team, preset: FORCED }
    // Group A key with ele/move tags (dmg_ burst): Yelan A4 dmg_ is
    // 19.5% in the team context and 32.5% forced on-field.
    const filters = [
      {
        tag: { qt: 'final' as const, q: 'dmg_' as const, move: 'burst' as const },
        value: 0,
        isMax: false,
      },
    ]
    const vals = (frames: Array<typeof team & { preset?: Preset }>) =>
      objective(solverConfig(xiangling, calc, frames, filters))
    const off = vals([team])
    const on = vals([forced])
    expect(on[1]).toBeGreaterThan(off[1]!)
    expect(vals([forced, team])[1]).toBe(off[1])
    expect(vals([forced, forced])[1]).toBe(off[1])
  })

  test('all stat filters off: no constraint node, output unchanged', () => {
    const calc = buildCalc(xiangling, '1')
    const frames = [{ tag: xiangling.target, multiplier: 1 }]
    const none = solverConfig(xiangling, calc, frames, [])
    const again = solverConfig(xiangling, calc, frames, [])
    // Objective + the two set-count minima only; a filter adds exactly
    // one constraint node/minimum.
    expect(none.minimum).toHaveLength(3)
    expect(JSON.stringify(none.nodes)).toBe(JSON.stringify(again.nodes))
    expect(objective(none)).toEqual(objective(again))
    const one = solverConfig(xiangling, calc, frames, minFilter('atk', 1))
    expect(one.minimum).toHaveLength(4)
    expect(one.nodes.length).toBe(none.nodes.length + 1)
  })

  test('Golden Troupe manual set4 tick does not auto-turn-off', () => {
    // 4pc equipped, set4 (off-field +25% Skill DMG) ticked by hand. The
    // tick is a manual conditional, not isActive, so forcing on-field
    // keeps it: Skill DMG bucket stays 25% above the unticked build in
    // both contexts (forced also gains Enduring Rock +15%).
    const gt: Setup = {
      ...noelle,
      arts0: Array.from({ length: 4 }, () => ({
        set: 'GoldenTroupe' as const,
        stats: [] as [],
      })),
      conds: [...noelle.conds, ['GoldenTroupe', 0, 'set4', 1]],
    }
    const unticked: Setup = { ...gt, conds: noelle.conds }
    const ticked = buildCalc(gt, '1')
    const plain = buildCalc(unticked, '1')
    const bucket = (c: Calc, preset: Preset) =>
      stat(c, own.premod.dmg_.skill as never, preset)
    expect(bucket(ticked, TEAM_PRESET)).toBeCloseTo(0.7, 10)
    expect(bucket(ticked, FORCED)).toBeCloseTo(0.85, 10)
    expect(bucket(ticked, FORCED) - bucket(plain, FORCED)).toBeCloseTo(0.25, 10)
    expect(targetVal(ticked, gt.target, FORCED)).toBeGreaterThan(
      targetVal(plain, gt.target, FORCED)
    )
    expect(targetVal(ticked, gt.target, FORCED)).toBeGreaterThan(
      targetVal(ticked, gt.target)
    )
  })
})

describe('stat filters follow a single forced target', () => {
  // Level of proof: `Solver` itself needs a Web Worker, so these evaluate
  // the detached nodes of the real `createSolverConfig` through `compile`
  // on the one candidate build and apply the worker's own rejection rule
  // verbatim — a build fails iff some `minimum[i] > values[i]` (i > 0;
  // equality passes). Node 1 is the stat-filter constraint, nodes 2-3 the
  // (here unconstrained, Infinity) set filters. That is the whole
  // keep/reject decision for this build, short of worker plumbing.
  function expectFilterGolden(
    setup: Setup,
    q: 'atk' | 'def',
    value: number,
    constraint: { off: number; forced: number }
  ) {
    const offCalc = buildCalc(setup, '1')
    const onCalc = buildCalc(setup, '0')
    const filters = minFilter(q, value)
    const frame = (preset?: Preset) => [
      { tag: setup.target, multiplier: 1, preset },
    ]
    const cfgs = {
      off: solverConfig(setup, offCalc, frame(), filters),
      forced: solverConfig(setup, offCalc, frame(FORCED), filters),
      on: solverConfig(setup, onCalc, frame(), filters),
    }
    const vals = {
      off: objective(cfgs.off),
      forced: objective(cfgs.forced),
      on: objective(cfgs.on),
    }
    // MIN value, less the solver's 1e-7 epsilon; same in all three configs.
    for (const cfg of Object.values(cfgs))
      expect(cfg.minimum[1]).toBe(value - 1e-7)
    // The threshold sits strictly between the off-field and forced
    // constraint values, so the context alone decides this build's fate.
    expect(vals.off[1]).toBeCloseTo(constraint.off, 6)
    expect(vals.forced[1]).toBeCloseTo(constraint.forced, 6)
    expect(vals.off[1]).toBeLessThan(cfgs.off.minimum[1]!)
    expect(vals.forced[1]).toBeGreaterThanOrEqual(cfgs.forced.minimum[1]!)
    const passes = (cfg: typeof cfgs.off, v: number[]) =>
      cfg.minimum.every((m, i) => !i || !(m > v[i]!))
    expect(passes(cfgs.off, vals.off)).toBe(false) // flag off: rejected
    expect(passes(cfgs.forced, vals.forced)).toBe(true) // forced: kept
    expect(passes(cfgs.on, vals.on)).toBe(true)
    // Forced is the really-on-field calculation, objective and filter
    // alike, bit for bit — not merely "higher".
    expect(vals.forced[0]).toBe(vals.on[0])
    expect(vals.forced[1]).toBe(vals.on[1])
    return { offCalc, onCalc, vals }
  }

  test('Noelle MIN DEF 1200: Gorou flat DEF keeps the forced build', () => {
    // Solver constraint DEF 1038.115 off-field, 1409.203 forced/on-field
    // (+371.088 Gorou E). The candidate artifacts carry hp/atk/atk_ only,
    // no DEF, so the constraint equals the calc's final DEF.
    const { offCalc, vals } = expectFilterGolden(noelle, 'def', 1200, {
      off: 1038.115239525,
      forced: 1409.203239525,
    })
    expect(vals.off[1]).toBeCloseTo(
      stat(offCalc, own.final.def as never, TEAM_PRESET),
      10
    )
    expect(vals.forced[1]).toBeCloseTo(
      stat(offCalc, own.final.def as never, FORCED),
      10
    )
  })

  test('Xiangling MIN ATK 4000: Bennett Q keeps the forced build', () => {
    // Solver constraint ATK 3599.367 off-field, 4250.051 forced/on-field.
    // Far above the calc's final ATK (987.406 team, 1638.091 forced)
    // because the candidate build adds a 100 ATK plume and three 100%
    // atk_ mains; the forced gain is Bennett Q's flat ATK either way.
    const { offCalc, onCalc, vals } = expectFilterGolden(
      xiangling,
      'atk',
      4000,
      { off: 3599.3666244256005, forced: 4250.051414728001 }
    )
    expect(stat(offCalc, own.final.atk as never, TEAM_PRESET)).toBeCloseTo(
      987.4059324000001,
      6
    )
    expect(stat(offCalc, own.final.atk as never, FORCED)).toBeCloseTo(
      1638.0907227024002,
      6
    )
    expect(vals.forced[1]! - vals.off[1]!).toBeCloseTo(
      stat(offCalc, own.final.atk as never, FORCED) -
        stat(offCalc, own.final.atk as never, TEAM_PRESET),
      6
    )
    // No double isActive in the context the filter was just read in:
    // Bennett, the saved active, is off-field there — Yelan A4 drops to
    // its 60% Accord share and he loses his own Burst ATK, exactly as
    // when Xiangling is really on-field.
    expect(stat(offCalc, own.premod.dmg_ as never, FORCED, '1')).toBeCloseTo(
      0.195,
      10
    )
    expect(stat(offCalc, own.final.atk as never, FORCED, '1')).toBe(
      stat(onCalc, own.final.atk as never, TEAM_PRESET, '1')
    )
    expect(stat(offCalc, own.final.atk as never, FORCED, '1')).toBeLessThan(
      stat(offCalc, own.final.atk as never, TEAM_PRESET, '1')
    )
  })
})
