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
    // A forced frame moves only the objective: the ATK stat filter still
    // reads the team context, where Bennett Q does not reach Xiangling.
    const forced = solverConfig(
      xiangling,
      buildCalc(xiangling, '1'),
      [{ ...frames[0]!, preset: FORCED }],
      filters
    )
    expect(objective(forced)[0]).toBeGreaterThan(objective(next)[0]!)
    expect(objective(forced)[1]).toBe(objective(next)[1])
  })

  test('mixed frames in one config: forced + team, exact sum', () => {
    const calc = buildCalc(xiangling, '1')
    const team = { tag: xiangling.target, multiplier: 1 }
    const forced = { ...team, preset: FORCED }
    const off = objective(solverConfig(xiangling, calc, [team]))[0]!
    const on = objective(solverConfig(xiangling, calc, [forced]))[0]!
    expect(objective(solverConfig(xiangling, calc, [forced, team]))[0]).toBe(
      on + off
    )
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
