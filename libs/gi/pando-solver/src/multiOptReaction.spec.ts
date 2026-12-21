import { objKeyMap } from '@genshin-optimizer/common/util'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type {
  OptTargetFrame,
  OptTargetRowInput,
  RowCritMode,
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
  own,
  ownBuff,
  pandoContextEntries,
  percent,
  Read,
  resonanceEntries,
  rowCritModeApplies,
  rowReactionApplies,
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
type CalcKey = 'HuTao' | 'Fischl' | 'Nahida' | 'Flins'
const calcWeapon: Record<CalcKey, string> = {
  HuTao: 'DragonsBane',
  Fischl: 'TheStringless',
  Nahida: 'FavoniusCodex',
  Flins: 'FavoniusLance',
}
type CalcOpts = {
  crit?: RowCritMode
  /** Flat EM on the member (bonus-stat shaped, so the EM curve is exact). */
  em?: number
  /** +60% CR / +120% CD, so avg sits strictly between nonCrit and crit. */
  critStats?: boolean
  /** Real 4pc Crimson Witch of Flames, no stats: +15% Vaporize/Melt. */
  crimson?: boolean
}
function buildCalc(
  amp = '',
  cata = '',
  key: CalcKey = 'HuTao',
  opts: CalcOpts = {}
) {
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
        key: calcWeapon[key] as never,
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      }),
      ...artifactsData(
        opts.crimson
          ? Array.from({ length: 4 }, () => ({
              set: 'CrimsonWitchOfFlames' as const,
              stats: [],
            }))
          : []
      ),
      ...(opts.em ? [ownBuff.premod.eleMas.add(opts.em)] : []),
      ...(opts.critStats
        ? [
            ownBuff.premod.critRate_.add(percent(0.6)),
            ownBuff.premod.critDMG_.add(percent(1.2)),
          ]
        : [])
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    enemyDebuff.common.defRed_.add(0),
    enemyDebuff.common.defIgn.add(0),
    enemyDebuff.reaction.amp.add(amp),
    enemyDebuff.reaction.cata.add(cata),
    ownBuff.common.critMode.add(opts.crit ?? 'avg'),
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

describe('M4a supplement: standard case, EM math, inert rows, crit mode', () => {
  test('standard Hu Tao: CA(vape)x1 + N1(vape)x2 + N2(none)x2, one compile', () => {
    // Team Melt on purpose: every row must beat or ignore it on its own.
    const calc = buildCalc('melt')
    const teamVape = buildCalc('vaporize')
    const teamNone = buildCalc()
    const d = derive([
      row(charged, 1, 'vaporize'),
      row(n1, 2, 'vaporize'),
      row(n2, 2, 'none'),
    ])
    expect(d.error).toBeUndefined()
    // Each row = the single target of the same configuration, preview read
    // and compiled solver objective alike (same CW/EM candidates).
    const singles = [
      { calc: teamVape, ref: charged, weight: 1 },
      { calc: teamVape, ref: n1, weight: 2 },
      { calc: teamNone, ref: n2, weight: 2 },
    ]
    d.rows.forEach((r, i) =>
      expect(readTag(calc, r.tag)).toBeCloseTo(
        readTag(singles[i]!.calc, plainTag(singles[i]!.ref)),
        8
      )
    )
    const independent = singles.reduce(
      (sum, x) =>
        sum +
        objective([{ tag: plainTag(x.ref), multiplier: x.weight }], x.calc),
      0
    )
    expect(objective(d.frames, calc)).toBeCloseTo(independent, 6)
    // N2 carries no Vaporize multiplier and no Vaporize bonus: on the Melt
    // calc it is the plain hit, strictly below the same row vaporized.
    const n2None = readTag(calc, d.rows[2]!.tag)
    expect(n2None).toBeCloseTo(readTag(teamNone, plainTag(n2)), 8)
    expect(n2None).toBeLessThan(
      readTag(calc, derive([row(n2, 1, 'vaporize')]).rows[0]!.tag)
    )
  })

  test('EM derivative is the exact amplifying curve; Crimson Witch bonus named', () => {
    // Pyro Vaporize = 1.5 x (1 + 25/9 x EM/(EM+1400) + Reaction Bonus).
    // Without a Reaction Bonus the row ratio is that curve to the digit,
    // and +200 EM raises the vape row's share against the none row by
    // exactly the curve's move -- the none row itself does not move.
    const curve = (em: number, bonus = 0) =>
      1.5 * (1 + (25 / 9) * (em / (em + 1400)) + bonus)
    const ratio = (opts: CalcOpts) => {
      const calc = buildCalc('', '', 'HuTao', { crit: 'nonCrit', ...opts })
      const em = calc.compute(own.final.eleMas).val as number
      const vape = readTag(
        calc,
        derive([row(charged, 1, 'vaporize')]).rows[0]!.tag
      )
      const none = readTag(calc, derive([row(charged, 1, 'none')]).rows[0]!.tag)
      return { em, vape, none, ratio: vape / none }
    }
    const base = ratio({})
    const more = ratio({ em: 200 })
    expect(more.em).toBeCloseTo(base.em + 200, 8)
    expect(more.none).toBeCloseTo(base.none, 8)
    expect(base.ratio).toBeCloseTo(curve(base.em), 10)
    expect(more.ratio).toBeCloseTo(curve(more.em), 10)
    expect(more.ratio).toBeGreaterThan(base.ratio)
    // 4pc Crimson Witch of Flames: +15% Vaporize Reaction Bonus, in the
    // amplifying bucket to the digit. Mona C1 / Durin (`premod.dmg_.
    // vaporize`), Thundering Fury (`.aggravate`) and Baizhu A4
    // (`.aggravate`/`.spread`) are the same `premod.dmg_.*` writer path
    // into `reactionOnly`, so they are not re-staged here.
    const crimson = buildCalc('', '', 'HuTao', {
      crit: 'nonCrit',
      crimson: true,
    })
    expect(
      crimson
        .withTag({ amp: 'vaporize', ele: 'pyro' })
        .compute(own.reaction.ampMulti).val
    ).toBeCloseTo(curve(base.em, 0.15), 10)
    // KNOWN DEFECT, found by this test (2026-12-21, not M4a's and not
    // fixed in M4a -- it moves team-reaction numbers too, so it needs its
    // own approved change): `dmg.out` reads plain `final.dmg_` in amp/cata
    // context (data/common/dmg.ts), so a reaction-tagged bonus ALSO enters
    // the DMG Bonus bucket. Crimson Witch here: the hit ratio is the
    // correct curve x (1 + 0.15 Pyro + 0.15 Vaporize)/(1 + 0.15 Pyro).
    // Fix direction: erase amp/cata/trans on that one read; this pin must
    // then be replaced by `curve(em, 0.15)`.
    expect(ratio({ crimson: true }).ratio).toBeCloseTo(
      (curve(base.em, 0.15) * 1.3) / 1.15,
      10
    )
  })

  test('Spread: independent team calc and the exact Catalyze EM curve', () => {
    const ref = { sheet: 'Nahida', name: 'normal_0', dim: 'dmg' }
    const rowTag = derive([row(ref, 1, 'spread')]).rows[0]!.tag
    const plain = buildCalc('', '', 'Nahida', { crit: 'nonCrit' })
    const teamSpread = buildCalc('', 'spread', 'Nahida', { crit: 'nonCrit' })
    expect(readTag(plain, rowTag)).toBeCloseTo(
      readTag(teamSpread, plainTag(ref)),
      8
    )
    // The flat Catalyze term is 1.25 x level x (1 + 5EM/(EM+1200)); the
    // plain Dendro hit does not move with EM, so the spread-minus-plain
    // difference scales by exactly that curve.
    const diff = (em: number) => {
      const calc = buildCalc('', '', 'Nahida', { crit: 'nonCrit', em })
      return {
        em: calc.compute(own.final.eleMas).val as number,
        plain: readTag(calc, plainTag(ref)),
        diff: readTag(calc, rowTag) - readTag(calc, plainTag(ref)),
      }
    }
    const a = diff(0)
    const b = diff(300)
    expect(b.plain).toBeCloseTo(a.plain, 8)
    expect(a.diff).toBeGreaterThan(0)
    const cata = (em: number) => 1 + (5 * em) / (em + 1200)
    expect(b.diff / a.diff).toBeCloseTo(cata(b.em) / cata(a.em), 10)
  })

  test('all-default multi-row objective is the pre-M4a derivation, JSON included', () => {
    const calc = buildCalc('vaporize', 'aggravate')
    const bare = derive([
      { ref: charged, weight: 2, field: 'team' },
      { ref: n1, weight: 1, field: 'offField' },
      { ref: n2, weight: 3, field: 'team' },
    ])
    const explicit = derive([
      row(charged, 2, 'team'),
      row(n1, 1, 'team', 'offField'),
      row(n2, 3, 'team'),
    ])
    expect(explicit.frames).toEqual(bare.frames)
    expect(bare.frames.map((f) => f.tag)).toEqual([
      plainTag(charged),
      plainTag(n1),
      plainTag(n2),
    ])
    expect(JSON.stringify(solverConfig(explicit.frames, calc).nodes)).toBe(
      JSON.stringify(solverConfig(bare.frames, calc).nodes)
    )
    // Disabled with stored overrides of both kinds: still the bare single.
    const off = derive(
      [{ ...row(n1, 9, 'melt'), critMode: 'crit' as const }],
      false
    )
    expect(off.frames).toEqual(derive([], false).frames)
    expect(JSON.stringify(solverConfig(off.frames, calc).nodes)).toBe(
      JSON.stringify(solverConfig(derive([], false).frames, calc).nodes)
    )
  })

  test('special/heal rows: reaction override inert to the digit; selector gates', () => {
    const special = {
      sheet: 'Flins',
      name: 'burst_middleLunarDmg',
      dim: 'special',
    }
    const calc = buildCalc('melt', 'aggravate', 'Flins', { critStats: true })
    const plainValue = readTag(
      buildCalc('', '', 'Flins', { critStats: true }),
      plainTag(special)
    )
    expect(plainValue).toBeGreaterThan(0)
    for (const reaction of ['vaporize', 'none', 'spread'] as const)
      expect(
        readTag(calc, derive([row(special, 1, reaction)]).rows[0]!.tag)
      ).toBe(plainValue)
    const heal = { sheet: 'HuTao', name: 'burst_regen', dim: 'heal' }
    const hu = buildCalc('melt')
    expect(readTag(hu, derive([row(heal, 1, 'vaporize')]).rows[0]!.tag)).toBe(
      readTag(buildCalc(), plainTag(heal))
    )
    // Gates read the real catalog tag. trans/swirl listings are not in the
    // catalog today (dynamic static listings), so their tag shape -- as
    // reaction.ts stamps it -- is stated directly.
    const gate = (ref: typeof charged) => [
      rowReactionApplies(plainTag(ref)),
      rowCritModeApplies(plainTag(ref)),
    ]
    expect(gate(charged)).toEqual([true, true])
    expect(gate(special)).toEqual([false, true])
    expect(gate(heal)).toEqual([false, false])
    expect(gate({ sheet: 'HuTao', name: 'skill_atk', dim: 'param' })).toEqual([
      false,
      false,
    ])
    expect(gate({ sheet: 'stat', name: 'atk', dim: 'final' })).toEqual([
      false,
      false,
    ])
    const q = (name: string) => ({ qt: 'formula', q: name }) as Tag
    expect([
      rowReactionApplies(q('swirl')),
      rowCritModeApplies(q('swirl')),
    ]).toEqual([true, true])
    expect([
      rowReactionApplies(q('transCrit')),
      rowCritModeApplies(q('transCrit')),
    ]).toEqual([false, true])
    expect([
      rowReactionApplies(q('trans')),
      rowCritModeApplies(q('trans')),
    ]).toEqual([false, false])
    expect([
      rowReactionApplies(q('shield')),
      rowCritModeApplies(q('shield')),
    ]).toEqual([false, false])
  })

  test('per-row crit mode: crit/nonCrit/avg independent, special included, no leak', () => {
    // Team crit mode deliberately `crit`: default rows crit, overrides win.
    const calc = buildCalc('', '', 'HuTao', { crit: 'crit', critStats: true })
    const team = (crit: RowCritMode) =>
      buildCalc('', '', 'HuTao', { crit, critStats: true })
    const critRow = (critMode?: RowCritMode, weight = 1) => ({
      ref: charged,
      weight,
      field: 'team' as const,
      ...(critMode ? { critMode } : {}),
    })
    const d = derive([
      critRow('nonCrit'),
      critRow('avg', 2),
      critRow(undefined, 3),
    ])
    expect(d.frames.map((f) => f.tag['crit'])).toEqual([
      'nonCrit',
      'avg',
      undefined,
    ])
    const expected = [
      readTag(team('nonCrit'), plainTag(charged)),
      readTag(team('avg'), plainTag(charged)),
      readTag(team('crit'), plainTag(charged)),
    ]
    d.rows.forEach((r, i) =>
      expect(readTag(calc, r.tag)).toBeCloseTo(expected[i]!, 8)
    )
    expect(expected[0]).toBeLessThan(expected[1]!)
    expect(expected[1]).toBeLessThan(expected[2]!)
    // One compile = the three independent single calcs, weighted.
    expect(objective(d.frames, calc)).toBeCloseTo(
      objective([{ tag: plainTag(charged), multiplier: 1 }], team('nonCrit')) +
        objective([{ tag: plainTag(charged), multiplier: 2 }], team('avg')) +
        objective([{ tag: plainTag(charged), multiplier: 3 }], team('crit')),
      6
    )
    // Crit and reaction pins compose on one row.
    const both = derive([
      { ...row(charged, 1, 'vaporize'), critMode: 'nonCrit' as const },
    ]).rows[0]!
    expect(readTag(calc, both.tag)).toBeCloseTo(
      readTag(
        buildCalc('vaporize', '', 'HuTao', {
          crit: 'nonCrit',
          critStats: true,
        }),
        plainTag(charged)
      ),
      8
    )
    // Direct Lunar (`formula.special`, trans.critMulti): the row mode
    // replaces the team mode exactly as the team mode acted.
    const special = {
      sheet: 'Flins',
      name: 'burst_middleLunarDmg',
      dim: 'special',
    }
    const flins = (crit: RowCritMode) =>
      buildCalc('', '', 'Flins', { crit, critStats: true })
    const onNonCrit = flins('nonCrit')
    for (const mode of ['crit', 'avg', 'nonCrit'] as const)
      expect(
        readTag(
          onNonCrit,
          derive([{ ref: special, weight: 1, field: 'team', critMode: mode }])
            .rows[0]!.tag
        )
      ).toBeCloseTo(readTag(flins(mode), plainTag(special)), 8)
    expect(readTag(flins('crit'), plainTag(special))).toBeGreaterThan(
      readTag(onNonCrit, plainTag(special))
    )
  })
})
