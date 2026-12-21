import { objKeyMap } from '@genshin-optimizer/common/util'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type {
  OptTargetFrame,
  OptTargetRowInput,
  RowReaction,
  Tag,
} from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  deriveOptTarget,
  enemyDebuff,
  genshinCalculatorWithEntries,
  lookupFormulaRef,
  ownBuff,
  pandoContextEntries,
  Read,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  validateFormulaRef,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile } from '@genshin-optimizer/pando/engine'
import { createSolverConfig } from './index'

// M4a: per-row reaction override. Solo Hu Tao in her skill (Pyro
// infusion), EM on the candidate artifacts so Vaporize really scales.
// The oracle is independent of the override mechanism: whole calcs built
// with the TEAM reaction set each way, read row by row.
function buildCalc(amp = '', cata = '', key: 'HuTao' | 'Fischl' = 'HuTao') {
  return genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...withMember(
      '0',
      ...charData({
        key,
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...weaponData({
        key: key === 'HuTao' ? 'DragonsBane' : 'TheStringless',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      }),
      ...artifactsData([])
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(amp),
    enemyDebuff.reaction.cata.add(cata),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({
      memberKeys: ['0'],
      activeMember: '0',
      presetActives: true,
    }),
    beta7350Entry(true),
    ...(key === 'HuTao'
      ? [
          conditionalEntries(
            'HuTao' as never,
            '0',
            null
          )('GuideToAfterlifeVoyage', 1),
        ]
      : []),
    ...resonanceEntries({}),
  ]).withTag({ src: '0', dst: null, preset: TEAM_PRESET })
}
type Calc = ReturnType<typeof buildCalc>
const charged = { sheet: 'HuTao', name: 'charged', dim: 'dmg' }
const n1 = { sheet: 'HuTao', name: 'normal_0', dim: 'dmg' }
const n2 = { sheet: 'HuTao', name: 'normal_1', dim: 'dmg' }
const row = (
  ref: typeof charged,
  weight: number,
  reaction: RowReaction,
  field: OptTargetRowInput['field'] = 'team'
): OptTargetRowInput => ({ ref, weight, field, reaction })
const derive = (rows: OptTargetRowInput[], enabled = true) =>
  deriveOptTarget({
    ref: charged,
    forceOnField: false,
    multiOpt: { enabled, rows },
    memberKeys: ['0'],
    activeMember: '0',
  })
const readTag = (calc: Calc, tag: Tag) =>
  calc.compute(
    new Read({ src: '0', ...tag }, undefined).with('preset', TEAM_PRESET)
  ).val as number
const plainTag = (ref: typeof charged) =>
  lookupFormulaRef(validateFormulaRef(ref))!.tag

const art = (slotKey: ArtifactSlotKey, n: number): ICachedArtifact =>
  ({
    id: `${slotKey}-${n}`,
    slotKey,
    setKey: 'CrimsonWitchOfFlames',
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'eleMas',
    mainStatVal: 100 + n * 17,
    substats: [
      { key: 'eleMas', value: 40 + n * 23 },
      { key: 'critDMG_', value: (2 - n) * 11 },
    ],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as ICachedArtifact
function solverConfig(frames: OptTargetFrame[], calc: Calc) {
  return createSolverConfig({
    calc,
    frames,
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: 'DragonsBane',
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
/** ONE compile of the whole config, first candidate of each slot. */
const objective = (frames: OptTargetFrame[], calc: Calc) => {
  const cfg = solverConfig(frames, calc)
  return compile(
    cfg.nodes,
    'q',
    cfg.candidates.length
  )(cfg.candidates.map((c) => c[0]))[0]!
}

describe('M4a per-row reaction override', () => {
  test('Hu Tao CA vape + N1 vape + N2 none: one compile equals the independent sum, no cross-leak', () => {
    const teamNone = buildCalc()
    const teamVape = buildCalc('vaporize')
    // Team reaction deliberately Melt: overrides must beat it, and the
    // `none` row must not inherit it.
    const calc = buildCalc('melt')
    const d = derive([
      row(charged, 2, 'vaporize'),
      row(n1, 1, 'vaporize'),
      row(n2, 3, 'none'),
    ])
    expect(d.error).toBeUndefined()
    expect(d.frames.map((f) => f.tag.rxn)).toEqual([
      'vaporize',
      'vaporize',
      'none',
    ])
    // Preview reads (row tags on the Melt calc) = independent team calcs.
    const expectedRows = [
      readTag(teamVape, plainTag(charged)),
      readTag(teamVape, plainTag(n1)),
      readTag(teamNone, plainTag(n2)),
    ]
    d.rows.forEach((r, i) =>
      expect(readTag(calc, r.tag)).toBeCloseTo(expectedRows[i]!, 8)
    )
    expect(expectedRows[0]).toBeGreaterThan(
      readTag(teamNone, plainTag(charged))
    )
    // Solver: the mixed objective in ONE compile equals the same frames
    // compiled one row at a time on the independent team calcs (same
    // candidates, EM included), weighted.
    const mixed = objective(d.frames, calc)
    const independent =
      objective([{ tag: plainTag(charged), multiplier: 2 }], teamVape) +
      objective([{ tag: plainTag(n1), multiplier: 1 }], teamVape) +
      objective([{ tag: plainTag(n2), multiplier: 3 }], teamNone)
    expect(mixed).toBeCloseTo(independent, 6)
    // And it is neither all-vape nor all-none: no row leaked.
    expect(mixed).not.toBeCloseTo(
      objective(
        derive([
          row(charged, 2, 'vaporize'),
          row(n1, 1, 'vaporize'),
          row(n2, 3, 'vaporize'),
        ]).frames,
        calc
      ),
      3
    )
  })

  test('team row inherits, named reaction turns the other bucket off, element gate holds', () => {
    const calc = buildCalc('melt', 'aggravate')
    const teamRow = derive([row(charged, 1, 'team')]).rows[0]!
    expect(teamRow.tag).toEqual(plainTag(charged)) // nothing pinned
    expect(readTag(calc, teamRow.tag)).toBeCloseTo(
      readTag(buildCalc('melt'), plainTag(charged)),
      8
    )
    // Pyro hit + Aggravate row: catalyze cannot apply and amp is off,
    // so exactly the no-reaction number despite team Melt.
    const agg = derive([row(charged, 1, 'aggravate')]).rows[0]!
    expect(readTag(calc, agg.tag)).toBeCloseTo(
      readTag(buildCalc(), plainTag(charged)),
      8
    )
    // Electro catalyze for real: Fischl skill, Aggravate row on a
    // no-reaction team = team-Aggravate calc; `none` row on a
    // team-Aggravate calc = plain.
    const skill = { sheet: 'Fischl', name: 'skill_oz', dim: 'dmg' }
    const fDerive = (reaction: RowReaction) =>
      deriveOptTarget({
        forceOnField: false,
        multiOpt: { enabled: true, rows: [row(skill, 1, reaction)] },
        memberKeys: ['0'],
        activeMember: '0',
      }).rows[0]!
    const plain = buildCalc('', '', 'Fischl')
    const aggravated = buildCalc('', 'aggravate', 'Fischl')
    expect(readTag(plain, fDerive('aggravate').tag)).toBeCloseTo(
      readTag(aggravated, plainTag(skill)),
      8
    )
    expect(readTag(plain, fDerive('aggravate').tag)).toBeGreaterThan(
      readTag(plain, plainTag(skill))
    )
    expect(readTag(aggravated, fDerive('none').tag)).toBeCloseTo(
      readTag(plain, plainTag(skill)),
      8
    )
  })

  test('reaction mixes with field context in one objective; disabled is the old single frame', () => {
    const calc = buildCalc('vaporize')
    const d = derive([
      row(charged, 1, 'vaporize', 'offField'),
      row(n2, 1, 'none', 'team'),
    ])
    expect(d.frames.map((f) => [f.preset, f.tag.rxn])).toEqual([
      ['preset5', 'vaporize'],
      [undefined, 'none'],
    ])
    expect(Number.isFinite(objective(d.frames, calc))).toBe(true)
    // Disabled: stored overrides inert, frame = catalog tag untouched,
    // detached nodes JSON identical to a derivation with no rows at all.
    // (forceOnField.spec pins this shape to the 23316-char pre-M2 golden.)
    const off = derive([row(n1, 9, 'melt')], false)
    const bare = derive([], false)
    expect(off.frames).toEqual(bare.frames)
    expect(off.frames[0]!.tag).toEqual(plainTag(charged))
    expect(JSON.stringify(solverConfig(off.frames, calc).nodes)).toBe(
      JSON.stringify(solverConfig(bare.frames, calc).nodes)
    )
  })
})
