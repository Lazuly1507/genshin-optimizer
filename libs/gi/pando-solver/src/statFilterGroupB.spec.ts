import { objKeyMap } from '@genshin-optimizer/common/util'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type {
  ICachedArtifact,
  ICachedWeapon,
  PandoStatFilterTag,
} from '@genshin-optimizer/gi/db'
import { pandoStatFilterReactionKeys } from '@genshin-optimizer/gi/db'
import type { Calculator, Tag } from '@genshin-optimizer/gi/formula'
import {
  activePreset,
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile, read } from '@genshin-optimizer/pando/engine'
import { dropHopelessGroups } from './boundDrop'
import type { CreateSolverConfigArgs } from './index'
import { createSolverConfig, StatFilterTagToTag } from './index'

// Group B stat filters: incHeal_ / moveSPD_ / cdRed_ plain % buckets,
// res_ = the character's own <ele>_res_ (never enemy RES shred), and
// reaction_dmg_ = the per-reaction DMG Bonus bucket only (untagged
// all-DMG%, element and move DMG% must not leak into it).
const art = (
  slotKey: ArtifactSlotKey,
  setKey: ArtifactSetKey = 'GladiatorsFinale',
  mainStatVal = 100
): ICachedArtifact =>
  ({
    id: `${slotKey}-${setKey}`,
    slotKey,
    setKey,
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
    mainStatVal,
    substats: [{ key: 'eleMas', value: 0 }],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as ICachedArtifact

const weapon: ICachedWeapon = {
  id: 'w1',
  key: 'FavoniusGreatsword',
  level: 90,
  ascension: 6,
  refinement: 1,
  location: '',
  lock: false,
} as ICachedWeapon

function solverArgs(
  calc: Calculator,
  partial: Partial<CreateSolverConfigArgs> = {}
): CreateSolverConfigArgs {
  return {
    calc,
    frames: [{ tag: { qt: 'final', q: 'atk' } as Tag, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [weapon],
    artsBySlot: objKeyMap(allArtifactSlotKeys, (s) => [art(s)]),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
    ...partial,
  }
}

/** Constraint values (nodes[1..]) for the first candidate per slot. */
function constraintValues(
  calc: Calculator,
  tags: PandoStatFilterTag[],
  partial: Partial<CreateSolverConfigArgs> = {}
) {
  const cfg = createSolverConfig(
    solverArgs(calc, {
      statFilters: tags.map((tag) => ({ tag, value: 0, isMax: false })),
      ...partial,
    })
  )
  const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
  return {
    cfg,
    values: evaluate(
      cfg.candidates.map((c: (typeof cfg.candidates)[number]) => c[0]!)
    ),
  }
}

describe('stat filter group B reads', () => {
  const reactionWriters = pandoStatFilterReactionKeys.map((reaction, i) =>
    (
      ownBuff.premod.dmg_ as unknown as Record<
        string,
        { add: (v: number) => unknown }
      >
    )[reaction]!.add((i + 1) / 100)
  )
  const calc = genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
    ...withMember(
      '0',
      ownBuff.premod.incHeal_.add(0.2),
      ownBuff.premod.moveSPD_.add(0.1),
      // cdRed_ is stored negative (anemo resonance writes -0.05).
      ownBuff.premod.cdRed_.add(-0.05),
      ownBuff.premod.res_.pyro.add(0.4),
      ownBuff.premod.res_.electro.add(0.2),
      // Leak bait for the reaction bucket: untagged / ele / move DMG%.
      ownBuff.premod.dmg_.add(0.05),
      ownBuff.premod.dmg_.pyro.add(0.3),
      ownBuff.premod.dmg_.burst.add(0.2),
      ...(reactionWriters as never[])
    ),
  ]).withTag({ src: '0' })

  test('StatFilterTagToTag scopes res_ by ele, reaction by dimension', () => {
    expect(
      StatFilterTagToTag({ q: 'res_', qt: 'final', ele: 'pyro' })
    ).toMatchObject({ q: 'res_', qt: 'final', ele: 'pyro' })
    expect(
      StatFilterTagToTag({
        q: 'reaction_dmg_',
        qt: 'final',
        reaction: 'overloaded',
      })
    ).toMatchObject({ q: 'dmg_', trans: 'overloaded' })
    expect(
      StatFilterTagToTag({
        q: 'reaction_dmg_',
        qt: 'final',
        reaction: 'vaporize',
      })
    ).toMatchObject({ q: 'dmg_', amp: 'vaporize' })
    expect(
      StatFilterTagToTag({
        q: 'reaction_dmg_',
        qt: 'final',
        reaction: 'aggravate',
      })
    ).toMatchObject({ q: 'dmg_', cata: 'aggravate' })
    // Cast-in garbage reaction fails closed (reads 0), never all-DMG%.
    expect(
      StatFilterTagToTag({
        q: 'reaction_dmg_',
        qt: 'final',
        reaction: 'crystallize' as never,
      }).q
    ).toBe('reaction_dmg_')
  })

  test('each group B key reads its own bucket', () => {
    const tags: PandoStatFilterTag[] = [
      { q: 'incHeal_', qt: 'final' },
      { q: 'moveSPD_', qt: 'premod' },
      { q: 'cdRed_', qt: 'final' },
      { q: 'res_', qt: 'final', ele: 'pyro' },
      { q: 'res_', qt: 'final', ele: 'electro' },
      { q: 'res_', qt: 'final', ele: 'physical' },
    ]
    const { values } = constraintValues(calc, tags)
    expect(values.slice(1, 7)).toEqual([
      expect.closeTo(0.2, 10),
      expect.closeTo(0.1, 10),
      expect.closeTo(-0.05, 10),
      expect.closeTo(0.4, 10),
      expect.closeTo(0.2, 10),
      expect.closeTo(0, 10),
    ])
  })

  test('every reaction reads only its own bucket, no leak', () => {
    const tags = pandoStatFilterReactionKeys.map(
      (reaction): PandoStatFilterTag => ({
        q: 'reaction_dmg_',
        qt: 'final',
        reaction,
      })
    )
    const { values } = constraintValues(calc, tags)
    pandoStatFilterReactionKeys.forEach((reaction, i) => {
      // Exactly the reaction writer: not +0.05 untagged, not +0.3
      // pyro, not +0.2 burst, not a neighbouring reaction.
      expect(values[i + 1], reaction).toBeCloseTo((i + 1) / 100, 10)
    })
  })

  test('minimum converts percent points; MAX flips sign', () => {
    const cfg = createSolverConfig(
      solverArgs(calc, {
        statFilters: [
          { tag: { q: 'incHeal_', qt: 'final' }, value: 20, isMax: false },
          { tag: { q: 'cdRed_', qt: 'final' }, value: -5, isMax: true },
          {
            tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
            value: 15,
            isMax: false,
          },
        ],
      })
    )
    expect(cfg.minimum[1]).toBeCloseTo(0.2, 6)
    expect(cfg.minimum[2]).toBeCloseTo(0.05, 6)
    expect(cfg.minimum[3]).toBeCloseTo(0.15, 6)
    const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
    const values = evaluate(
      cfg.candidates.map((c: (typeof cfg.candidates)[number]) => c[0]!)
    )
    expect(values[2]).toBeCloseTo(0.05, 10) // -(-0.05) for MAX
  })

  test('filters off: no constraint node, nodes unchanged', () => {
    const none = createSolverConfig(solverArgs(calc))
    const again = createSolverConfig(solverArgs(calc))
    // Objective + the two set-count minima only.
    expect(none.minimum).toHaveLength(3)
    expect(JSON.stringify(none.nodes)).toBe(JSON.stringify(again.nodes))
    const one = createSolverConfig(
      solverArgs(calc, {
        statFilters: [
          { tag: { q: 'incHeal_', qt: 'final' }, value: 0, isMax: false },
        ],
      })
    )
    expect(one.minimum).toHaveLength(4)
    expect(one.nodes.length).toBe(none.nodes.length + 1)
  })

  test('detached nodes stay inside the boundDrop op/read vocabulary', () => {
    // boundDrop bails (keeps every group) on an unknown op or a
    // non-sum/keyless read; group B constraints must not trip either,
    // and interval arithmetic over these ops never understates a
    // maximum (under = 0), the reaction difference included.
    const tags: PandoStatFilterTag[] = [
      { q: 'incHeal_', qt: 'final' },
      { q: 'moveSPD_', qt: 'final' },
      { q: 'cdRed_', qt: 'final' },
      { q: 'res_', qt: 'final', ele: 'pyro' },
      { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
      { q: 'reaction_dmg_', qt: 'final', reaction: 'swirl' },
      { q: 'reaction_dmg_', qt: 'final', reaction: 'spread' },
    ]
    const { cfg } = constraintValues(calc, tags)
    const ops = new Set([
      'const',
      'read',
      'sum',
      'prod',
      'min',
      'max',
      'thres',
      'match',
      'sumfrac',
      'subscript',
      'lookup',
    ])
    const seen = new Set<unknown>()
    const visit = (n: {
      op: string
      x: unknown[]
      br: unknown[]
      ex?: unknown
      tag?: Record<string, string>
    }) => {
      if (seen.has(n)) return
      seen.add(n)
      expect(ops.has(n.op), n.op).toBe(true)
      if (n.op === 'read') {
        expect(n.ex === undefined || n.ex === 'sum').toBe(true)
        expect(n.tag?.['q']).toBeTruthy()
      }
      n.x.forEach((c) => visit(c as never))
      n.br.forEach((c) => visit(c as never))
    }
    cfg.nodes.forEach((n: unknown) => visit(n as never))
  })
})

describe('stat filter group B forceOnField / multi-frame', () => {
  // Aino C6 reaction DMG% is teamBuff dest-gated to the on-field
  // member: member 0 off-field reads 0 in the team context, the full
  // bucket when a single frame forces member 0 on-field, and 0 again
  // for multi-frame (mixed contexts keep the team context).
  const calc = genshinCalculatorWithEntries([
    ...teamData(['0', '1']),
    ...withMember(
      '0',
      ...charData({
        key: 'Xiangling',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...artifactsData([])
    ),
    ...withMember(
      '1',
      ...charData({
        key: 'Aino',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 6,
      })
    ),
    ...pandoContextEntries({
      memberKeys: ['0', '1'],
      activeMember: '1',
      presetActives: true,
    }),
    beta7350Entry(true),
    conditionalEntries('Aino', '1', null)('c6AfterBurst', 1),
  ]).withTag({ src: '0' })

  const tag: PandoStatFilterTag = {
    q: 'reaction_dmg_',
    qt: 'final',
    reaction: 'electrocharged',
  }
  const frame = { tag: { qt: 'final', q: 'atk' } as Tag, multiplier: 1 }
  const forced = { ...frame, preset: activePreset('0') }
  const value = (frames: Array<typeof frame & { preset?: string }>) =>
    constraintValues(calc, [tag], { frames: frames as never }).values[1]!

  test('single forced frame moves it, multi stays team', () => {
    const team = value([frame])
    const on = value([forced])
    expect(team).toBeCloseTo(0, 10)
    expect(on).toBeGreaterThan(0)
    expect(value([forced, frame])).toBe(team)
    expect(value([forced, forced])).toBe(team)
  })
})

describe('stat filter group B boundDrop', () => {
  test('reaction constraint: no bail, no wrongful drop (diff = 0)', () => {
    // The real detached vaporize constraint node (Crimson Witch 4pc
    // is its only candidate-varying writer here) over synthetic
    // candidates/groups, like the group A boundDrop test: the flat
    // interval bound must neither bail (returning the original
    // filter) nor drop a group holding a top build. A real
    // 2+2+1/4+1 inventory's bounds are too loose to drop anything,
    // so the group shape is the synthetic one; the constraint DAG
    // under test is the production one.
    const calc = genshinCalculatorWithEntries([
      ...teamData(['0']),
      ...withMember(
        '0',
        ...charData({
          key: 'Noelle',
          level: 80,
          talent: { auto: 8, skill: 8, burst: 8 },
          ascension: 6,
          constellation: 6,
        }),
        ...weaponData({
          key: 'FavoniusGreatsword',
          level: 90,
          ascension: 6,
          refinement: 1,
          location: 'Noelle',
          lock: false,
        }),
        ...artifactsData([])
      ),
      ...pandoContextEntries({ memberKeys: ['0'], activeMember: '0' }),
    ]).withTag({ src: '0' })
    const real = createSolverConfig(
      solverArgs(calc, {
        statFilters: [
          {
            tag: { q: 'reaction_dmg_', qt: 'final', reaction: 'vaporize' },
            value: 15,
            isMax: false,
          },
        ],
      })
    )
    const constraint = real.nodes[1]!
    // Sanity: the node is exactly 0.15 at Crimson count >= 4, else 0.
    const evalConstraint = compile([constraint], 'q', 6)
    const crimson = (n: number) =>
      Array.from({ length: 6 }, (_, i) => ({
        id: `c${i}`,
        CrimsonWitchOfFlames: i < n ? 1 : 0,
      }))
    expect(evalConstraint(crimson(4) as never)[0]).toBeCloseTo(0.15, 10)
    expect(evalConstraint(crimson(3) as never)[0]).toBeCloseTo(0, 10)

    // Deterministic pseudo-random objective values.
    let seed = 23
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    type Cand = { id: string; a: number; CrimsonWitchOfFlames: number }
    const slot = (name: string, n: number, crimsonAll: boolean): Cand[] =>
      Array.from({ length: n }, (_, i) => ({
        id: `${name}-${i}`,
        a: Math.floor(rand() * 40),
        CrimsonWitchOfFlames: crimsonAll || i % 2 === 0 ? 1 : 0,
      }))
    // Weapon + 5 artifact slots; sands/goblet/circlet always Crimson,
    // so feasibility (count >= 4) needs flower or plume Crimson too.
    const slots: Cand[][] = [
      [{ id: 'w', a: 0, CrimsonWitchOfFlames: 0 }],
      slot('flower', 30, false),
      slot('plume', 30, false),
      slot('sands', 30, true),
      slot('goblet', 4, true),
      slot('circlet', 4, true),
    ]
    const filter: Set<string>[] = []
    for (const x of slots[1]!)
      for (const y of slots[2]!)
        filter.push(
          new Set([
            'w',
            x.id,
            y.id,
            ...slots[3]!.map((c) => c.id),
            ...slots[4]!.map((c) => c.id),
            ...slots[5]!.map((c) => c.id),
          ])
        )
    const cfg = {
      nodes: [read({ q: 'a' }, 'sum'), constraint],
      minimum: [Number.NEGATIVE_INFINITY, real.minimum[1]!],
      candidates: slots,
      topN: 3,
      numWorkers: 1,
      setProgress: () => {},
      filter,
    } as unknown as Parameters<typeof dropHopelessGroups>[0]
    const topBuilds = (groups: Set<string>[]) => {
      const seen = new Map<string, number>()
      for (const g of groups) {
        const cols = slots.map((col) => col.filter((c) => g.has(c.id)))
        for (const a of cols[1]!)
          for (const b of cols[2]!)
            for (const c of cols[3]!)
              for (const d of cols[4]!)
                for (const e of cols[5]!) {
                  const build = [a, b, c, d, e]
                  if (
                    build.reduce((s, x) => s + x.CrimsonWitchOfFlames, 0) >= 4
                  )
                    seen.set(
                      build.map((x) => x.id).join(','),
                      build.reduce((s, x) => s + x.a, 0)
                    )
                }
      }
      return [...seen].sort((x, y) => y[1] - x[1]).slice(0, 3)
    }
    const survivors = dropHopelessGroups(cfg)!
    expect(survivors).not.toBe(cfg.filter)
    expect(survivors.length).toBeLessThan(filter.length)
    expect(topBuilds(survivors)).toEqual(topBuilds(filter))
  })
})
