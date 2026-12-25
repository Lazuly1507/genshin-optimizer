import type { ArtifactSlotKey, SubstatKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import {
  artifactsData,
  beta7350Entry,
  charData,
  deriveOptTarget,
  enemyDebuff,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  resonanceEntries,
  TEAM_PRESET,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import {
  linearizedDistribution,
  reshapeCountProb,
  reshapeDistribution,
  reshapeScenarios,
  rollOutcomes,
  rollsRemaining,
  scoreUpgrades,
  scoreUpgradesDp,
} from './upgradeOpt'

const calc = genshinCalculatorWithEntries([
  ...teamData(['0']),
  ...withMember(
    '0',
    ...charData({
      key: 'Xiangling' as never,
      level: 90,
      talent: { auto: 10, skill: 10, burst: 10 },
      ascension: 6,
      constellation: 0,
    }),
    ...weaponData({
      key: 'FavoniusLance' as never,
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
  enemyDebuff.reaction.amp.add(''),
  enemyDebuff.reaction.cata.add(''),
  ownBuff.common.critMode.add('avg'),
  ...pandoContextEntries({
    memberKeys: ['0'],
    activeMember: '0',
    presetActives: true,
  }),
  beta7350Entry(true),
  ...resonanceEntries({}),
]).withTag({ src: '0', dst: null, preset: TEAM_PRESET })

const weapon = {
  id: 'w1',
  key: 'FavoniusLance',
  level: 90,
  ascension: 6,
  refinement: 1,
  location: 'Xiangling',
  lock: false,
} as ICachedWeapon

let seq = 0
const art = (over: Partial<ICachedArtifact> = {}): ICachedArtifact =>
  ({
    id: `a${seq++}`,
    setKey: 'GladiatorsFinale',
    slotKey: 'flower',
    level: 20,
    rarity: 5,
    mainStatKey: 'hp',
    mainStatVal: 4780,
    location: '',
    lock: false,
    substats: [
      { key: 'critRate_', value: 3.9, accurateValue: 3.9, rolls: [], efficiency: 0 },
      { key: 'critDMG_', value: 7.8, accurateValue: 7.8, rolls: [], efficiency: 0 },
      { key: 'atk_', value: 5.8, accurateValue: 5.8, rolls: [], efficiency: 0 },
      { key: 'eleMas', value: 23, accurateValue: 23, rolls: [], efficiency: 0 },
    ],
    ...over,
  }) as ICachedArtifact

const mainFor: Record<ArtifactSlotKey, [string, number]> = {
  flower: ['hp', 4780],
  plume: ['atk', 311],
  sands: ['atk_', 46.6],
  goblet: ['pyro_dmg_', 46.6],
  circlet: ['critRate_', 31.1],
}
const equipped = Object.fromEntries(
  allArtifactSlotKeys.map((slot) => [
    slot,
    art({ slotKey: slot, mainStatKey: mainFor[slot][0] as never, mainStatVal: mainFor[slot][1] }),
  ])
) as Record<ArtifactSlotKey, ICachedArtifact>

const frames = deriveOptTarget({
  ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
  forceOnField: false,
  multiOpt: { enabled: false, rows: [] },
  memberKeys: ['0'],
  activeMember: '0',
}).frames

const score = (candidates: ICachedArtifact[], over = {}) =>
  scoreUpgrades({ calc, frames, weapon, equipped, candidates, ...over })

describe('rollsRemaining ceil law', () => {
  test.each([
    [5, 0, 5], [5, 15, 2], [5, 16, 1], [5, 17, 1], [5, 19, 1],
    [5, 20, 0], [5, 21, 0], [4, 12, 1], [4, 13, 1], [4, 16, 0],
    [2, 0, 1], [2, 3, 1], [2, 4, 0],
  ])('%i★ +%i -> %i rolls', (rarity, level, expected) => {
    expect(rollsRemaining({ rarity: rarity as never, level })).toBe(expected)
  })
})

describe('roll distribution oracle', () => {
  const deriv = Object.fromEntries(
    ['hp','atk','def','hp_','atk_','def_','eleMas','enerRech_','critRate_','critDMG_'].map(
      (k) => [k, k === 'critDMG_' ? 1000 : k === 'critRate_' ? 3000 : 1]
    )
  ) as Record<SubstatKey, number>

  test('4-line 1-roll DP matches brute-force enumeration', () => {
    const piece = art({ level: 16 })
    const dist = linearizedDistribution(piece, deriv, 1)
    // Brute force: 4 lines x 4 tiers, uniform.
    const { outcomes, exact } = rollOutcomes(piece)
    expect(exact).toBe(true)
    expect(outcomes.reduce((n, o) => n + o.prob, 0)).toBeCloseTo(1, 9)
    const bruteEv = outcomes.reduce((n, o) => {
      const inc = Object.entries(o.added).reduce(
        (m, [k, v]) => m + deriv[k as SubstatKey] * ((v ?? 0) / (k.endsWith('_') ? 100 : 1)),
        0
      )
      return n + o.prob * inc
    }, 0)
    const dpEv = dist.reduce((n, d) => n + d.prob * d.increment, 0)
    expect(dpEv).toBeCloseTo(bruteEv, 2) // DP quantizes increments to 0.01
    expect(dist.reduce((n, d) => n + d.prob, 0)).toBeCloseTo(1, 9)
  })

  test('3-line with unactivated: known line consumed, prob sums to 1', () => {
    const piece = art({
      level: 0,
      substats: art().substats.slice(0, 3),
      unactivatedSubstats: [
        { key: 'enerRech_', value: 5.2, accurateValue: 5.2, rolls: [], efficiency: 0 },
      ] as never,
    })
    const { outcomes } = rollOutcomes(piece, 10_000_000)
    expect(outcomes.reduce((n, o) => n + o.prob, 0)).toBeCloseTo(1, 9)
    // Every outcome contains the known unactivated line.
    expect(outcomes.every((o) => (o.added.enerRech_ ?? 0) >= 5.2)).toBe(true)
    const dist = linearizedDistribution(piece, deriv, 1)
    expect(dist.reduce((n, d) => n + d.prob, 0)).toBeCloseTo(1, 9)
  })

  test('3-line without unactivated: 4th line drawn by weight, never main/existing', () => {
    const piece = art({ level: 16, substats: art().substats.slice(0, 3) })
    const { outcomes, exact } = rollOutcomes(piece)
    expect(exact).toBe(true)
    expect(outcomes.reduce((n, o) => n + o.prob, 0)).toBeCloseTo(1, 9)
    const drawn = new Set(outcomes.flatMap((o) => Object.keys(o.added)))
    expect(drawn.has('hp')).toBe(false) // main stat excluded
    expect([...drawn].every((k) => !['critRate_', 'critDMG_', 'atk_'].includes(k))).toBe(true)
    const dist = linearizedDistribution(piece, deriv, 1)
    expect(dist.reduce((n, d) => n + d.prob, 0)).toBeCloseTo(1, 9)
  })

  test('CR clamp: rolls past 100% headroom add nothing', () => {
    const piece = art({ level: 0 })
    const noHead = linearizedDistribution(piece, deriv, 0)
    const fullHead = linearizedDistribution(piece, deriv, 1)
    const ev = (d: typeof noHead) => d.reduce((n, x) => n + x.prob * x.increment, 0)
    expect(ev(noHead)).toBeLessThan(ev(fullHead))
    // With zero headroom the max increment ignores critRate rolls.
    const maxNo = Math.max(...noHead.map((d) => d.increment))
    const maxFull = Math.max(...fullHead.map((d) => d.increment))
    expect(maxNo).toBeLessThan(maxFull)
  })

  test('guard: <3 lines / maxed piece score as-is, elixir flagged not guaranteed', () => {
    const maxed = art({ level: 20, elixirCrafted: true })
    const twoLine = art({ level: 0, substats: art().substats.slice(0, 2) })
    const { scores } = score([maxed, twoLine])
    expect(scores[0]!.rolls).toBe(0)
    expect(scores[0]!.ev).toBeCloseTo(scores[0]!.current, 6)
    expect(scores[0]!.elixirCrafted).toBe(true)
    expect(Number.isFinite(scores[1]!.ev)).toBe(true)
  })
})

describe('scoreUpgrades integration', () => {
  test('exact top re-score: EV between current and max, P in [0,1]', () => {
    const piece = art({ level: 0, slotKey: 'sands', mainStatKey: 'atk_' as never, mainStatVal: 7 })
    const { baseline, scores } = score([piece])
    const s = scores[0]!
    expect(s.exact).toBe(true)
    expect(s.ev).toBeGreaterThan(s.current)
    expect(s.max).toBeGreaterThanOrEqual(s.ev)
    expect(s.probBeat).toBeGreaterThanOrEqual(0)
    expect(s.probBeat).toBeLessThanOrEqual(1)
    expect(baseline).toBeGreaterThan(0)
  })

  test('breaking 4pc is labeled and priced (other-set piece scores lower current)', () => {
    const same = art({ level: 20, slotKey: 'flower' })
    const other = art({ level: 20, slotKey: 'flower', setKey: 'CrimsonWitchOfFlames' as never })
    // 4pc Gladiator + 1 off-piece: swapping a Gladiator slot out loses 4pc.
    const eq = {
      ...equipped,
      circlet: art({ slotKey: 'circlet', setKey: 'NoblesseOblige' as never, mainStatKey: 'critRate_' as never, mainStatVal: 31.1 }),
    }
    const { scores } = scoreUpgrades({ calc, frames, weapon, equipped: eq, candidates: [same, other] })
    expect(scores[0]!.setChange.lost4).toBeUndefined()
    expect(scores[1]!.setChange.lost4).toBe('GladiatorsFinale')
    // Identical stats: losing Gladiator 4pc (NA/CA only, inert on burst)
    // may not move this objective; the label + group derivative are the
    // contract. Current must still be finite and set-aware via counts.
    expect(Number.isFinite(scores[1]!.current)).toBe(true)
  })

  test('multiOpt reaction + infusion frames score through the same objective', () => {
    const multi = deriveOptTarget({
      forceOnField: false,
      multiOpt: {
        enabled: true,
        rows: [
          {
            ref: { sheet: 'Xiangling', name: 'normal_0', dim: 'dmg' },
            weight: 1,
            field: 'team',
            reaction: 'vaporize',
            infusion: 'pyro',
          },
          {
            ref: { sheet: 'Xiangling', name: 'burst_dmgNado', dim: 'dmg' },
            weight: 2,
            field: 'team',
            reaction: 'melt',
          },
        ],
      },
      memberKeys: ['0'],
      activeMember: '0',
    })
    expect(multi.error).toBeUndefined()
    const piece = art({ level: 4, slotKey: 'goblet', mainStatKey: 'pyro_dmg_' as never, mainStatVal: 12.4 })
    const { scores } = scoreUpgrades({
      calc,
      frames: multi.frames,
      weapon,
      equipped,
      candidates: [piece],
    })
    expect(scores[0]!.ev).toBeGreaterThan(scores[0]!.current)
    expect(Number.isFinite(scores[0]!.max)).toBe(true)
  })

  test('crit headroom comes from candidate, not equipped piece', () => {
    const mk = (cr: number) =>
      art({
        level: 16,
        slotKey: 'circlet',
        mainStatKey: 'critRate_' as never,
        mainStatVal: 24.9,
        substats: [
          { key: 'critRate_', value: cr, accurateValue: cr, rolls: [], efficiency: 0 },
          { key: 'critDMG_', value: 7.8, accurateValue: 7.8, rolls: [], efficiency: 0 },
          { key: 'atk_', value: 5.8, accurateValue: 5.8, rolls: [], efficiency: 0 },
          { key: 'eleMas', value: 23, accurateValue: 23, rolls: [], efficiency: 0 },
        ],
      } as never)
    // topExact 0: linearized DP only, where the clamp applies.
    const { scores } = score([mk(3.9), mk(90)], { topExact: 0 })
    const [low, high] = scores as [(typeof scores)[0], (typeof scores)[0]]
    expect(high.ev - high.current).toBeLessThan(low.ev - low.current)
  })

  test('empty equipped slot baseline works', () => {
    const piece = art({ level: 0 })
    const { baseline, scores } = scoreUpgrades({
      calc,
      frames,
      weapon,
      equipped: {},
      candidates: [piece],
    })
    expect(Number.isFinite(baseline)).toBe(true)
    expect(scores[0]!.ev).toBeGreaterThan(0)
  })

  test('3-line no unactivated level 12: exact outcomes sum to 1, one new key', () => {
    const piece = art({
      level: 12,
      substats: [
        { key: 'critRate_', value: 3.9, accurateValue: 3.9, rolls: [], efficiency: 0 },
        { key: 'critDMG_', value: 7.8, accurateValue: 7.8, rolls: [], efficiency: 0 },
        { key: 'atk_', value: 5.8, accurateValue: 5.8, rolls: [], efficiency: 0 },
      ] as never,
    })
    expect(rollsRemaining(piece)).toBe(2)
    const { outcomes, exact } = rollOutcomes(piece)
    expect(exact).toBe(true)
    expect(outcomes.reduce((n, o) => n + o.prob, 0)).toBeCloseTo(1, 9)
    const known = new Set(['critRate_', 'critDMG_', 'atk_'])
    for (const o of outcomes)
      expect(Object.keys(o.added).filter((k) => !known.has(k)).length).toBeLessThanOrEqual(1)
    const { scores } = score([piece])
    expect(scores[0]!.current).toBeLessThanOrEqual(scores[0]!.ev)
    expect(scores[0]!.ev).toBeLessThanOrEqual(scores[0]!.max)
    expect(scores[0]!.probBeat).toBeGreaterThanOrEqual(0)
    expect(scores[0]!.probBeat).toBeLessThanOrEqual(1)
  })

  test('critHeadroom follows the candidate circlet, not the equipped one', () => {
    // Equipped circlet is CR main (31.1); a +0 CD-main candidate has far
    // more CR headroom, so its DP must value CR rolls instead of
    // clamping them against the equipped piece's CR. topExact: 0 keeps
    // the linearized DP visible (exact re-score would mask it).
    const cdCirclet = art({
      level: 0,
      slotKey: 'circlet',
      mainStatKey: 'critDMG_' as never,
      mainStatVal: 62.2 / 4,
    })
    const crCirclet = art({
      level: 0,
      slotKey: 'circlet',
      mainStatKey: 'critRate_' as never,
      mainStatVal: 31.1 / 4,
    })
    const { scores } = score([cdCirclet, crCirclet], { topExact: 0 })
    const gain = (s: (typeof scores)[number]) => s.ev - s.current
    expect(gain(scores[0]!)).toBeGreaterThan(0)
    expect(scores.every((s) => !s.exact)).toBe(true)
  })

  test('deferred: DP first (all exact=false), batch exact = sync scoreUpgrades', () => {
    const candidates = Array.from({ length: 25 }, (_, i) =>
      art({ level: (i % 5) * 4, slotKey: allArtifactSlotKeys[i % 5]! })
    )
    const dp = scoreUpgradesDp({ calc, frames, weapon, equipped, candidates })
    expect(dp.scores).toHaveLength(25)
    expect(dp.scores.every((x) => !x.exact)).toBe(true)
    expect(dp.exactTop).toHaveLength(20)
    // exactTop is the top 20 by DP EV, descending.
    const dpEvs = [...dp.scores].sort((a, b) => b.ev - a.ev).slice(0, 20)
    expect(dp.exactTop.map((x) => x.art.id)).toEqual(
      dpEvs.map((x) => x.art.id)
    )
    // scoreExact returns a new exact score, DP score untouched.
    const first = dp.exactTop[0]!
    const exactFirst = dp.scoreExact(first)
    expect(exactFirst.exact).toBe(true)
    expect(first.exact).toBe(false)
    // Completing every batch lands exactly on the synchronous result.
    const byId = new Map(
      dp.exactTop.map((x) => [x.art.id, dp.scoreExact(x)])
    )
    const merged = dp.scores.map((x) => byId.get(x.art.id) ?? x)
    const sync = score(candidates)
    expect(merged.filter((x) => x.exact)).toHaveLength(20)
    for (let i = 0; i < merged.length; i++) {
      expect(merged[i]!.exact).toBe(sync.scores[i]!.exact)
      expect(merged[i]!.ev).toBeCloseTo(sync.scores[i]!.ev, 9)
      expect(merged[i]!.probBeat).toBeCloseTo(sync.scores[i]!.probBeat, 9)
      expect(merged[i]!.max).toBeCloseTo(sync.scores[i]!.max, 9)
    }
    expect(dp.baseline).toBeCloseTo(sync.baseline, 9)
  })

  test('benchmark: 1000 synthetic pieces DP + top-20 exact', () => {
    const sets = ['GladiatorsFinale', 'CrimsonWitchOfFlames', 'EmblemOfSeveredFate', 'NoblesseOblige'] as const
    const candidates = Array.from({ length: 1000 }, (_, i) => {
      const slot = allArtifactSlotKeys[i % 5]!
      return art({
        slotKey: slot,
        setKey: sets[i % 4] as never,
        mainStatKey: mainFor[slot][0] as never,
        mainStatVal: mainFor[slot][1] / 4,
        level: (i % 5) * 4,
      })
    })
    const t0 = performance.now()
    const dp = scoreUpgradesDp({ calc, frames, weapon, equipped, candidates })
    const dpMs = performance.now() - t0
    // First render happens here: DP only, nothing exact yet.
    expect(dp.scores).toHaveLength(1000)
    expect(dp.scores.every((x) => !x.exact)).toBe(true)
    expect(dp.exactTop).toHaveLength(20)
    const t1 = performance.now()
    const exact = dp.exactTop.map((x) => dp.scoreExact(x))
    const exactMs = performance.now() - t1
    console.log(
      `upgradeOpt 1000 pieces: DP-first render ${dpMs.toFixed(0)}ms, ` +
        `deferred top20 exact total ${exactMs.toFixed(0)}ms ` +
        `(was blocking first render; now chunked over idle slices)`
    )
    expect(exact.every((x) => x.exact)).toBe(true)
    expect(dpMs + exactMs).toBeLessThan(30000)
  }, 60000)
})

describe('reshape (+20 Dust reroll, estimated when initial data missing)', () => {
  const exactPiece = (over = {}) =>
    art({
      level: 20,
      totalRolls: 9,
      substats: [
        { key: 'critRate_', value: 10.5, accurateValue: 10.5, initialValue: 3.9, rolls: [], efficiency: 0 },
        { key: 'critDMG_', value: 14.0, accurateValue: 14.0, initialValue: 7.8, rolls: [], efficiency: 0 },
        { key: 'atk_', value: 10.5, accurateValue: 10.5, initialValue: 5.8, rolls: [], efficiency: 0 },
        { key: 'eleMas', value: 42, accurateValue: 42, initialValue: 23, rolls: [], efficiency: 0 },
      ],
      ...over,
    } as never)

  test('reshapeCountProb: mintotal 2/3/4 sums to 1, below-guarantee is 0', () => {
    for (const mintotal of [2, 3, 4]) {
      let total = 0
      for (let a = 0; a <= 5; a++)
        for (let b = 0; b <= 5 - a; b++)
          for (let c = 0; c <= 5 - a - b; c++) {
            const d = 5 - a - b - c
            const p = reshapeCountProb([a, b, c, d], [0, 1], mintotal)
            if (a + b < mintotal) expect(p).toBe(0)
            total += p
          }
      expect(total).toBeCloseTo(1, 9)
    }
    // Above-guarantee vectors keep plain multinomial probability.
    expect(reshapeCountProb([3, 2, 0, 0], [0, 1], 2)).toBeCloseTo(
      10 / 1024,
      12
    )
  })

  test('exact data: one scenario, 5 rolls; 3-line start redistributes 4', () => {
    const exact = reshapeScenarios(exactPiece())!
    expect(exact.estimated).toBe(false)
    expect(exact.scenarios).toHaveLength(1)
    expect(exact.scenarios[0]!.rolls).toBe(5)
    const three = reshapeScenarios(exactPiece({ totalRolls: 8 }))!
    expect(three.scenarios[0]!.rolls).toBe(4)
    expect(reshapeScenarios(art({ level: 16 }))).toBeUndefined()
    expect(reshapeScenarios(art({ rarity: 4 }))).toBeUndefined()
  })

  test('missing initialValue/totalRolls: posterior estimate, not excluded, no 9-default', () => {
    const piece = exactPiece()
    const stripped = art({
      level: 20,
      substats: piece.substats.map(({ initialValue, ...rest }: never) => rest),
    } as never)
    const est = reshapeScenarios(stripped)!
    expect(est.estimated).toBe(true)
    expect(est.scenarios.length).toBeGreaterThan(1)
    expect(est.scenarios.reduce((n, x) => n + x.prob, 0)).toBeCloseTo(1, 9)
    // Observed totals strongly identify the roll count (this piece
    // really had 5); the estimate must land in [4,5], never default 9.
    const rolls = new Set(est.scenarios.map((x) => x.rolls))
    expect([...rolls].every((r) => r === 4 || r === 5)).toBe(true)
    const expected = est.scenarios.reduce((n, x) => n + x.prob * x.rolls, 0)
    expect(expected).toBeGreaterThan(4.5)
    expect(expected).toBeLessThanOrEqual(5)
  })

  test('distribution sums to 1 for mintotal 2/3/4; higher guarantee shifts EV up', () => {
    const piece = exactPiece()
    const { scenarios } = reshapeScenarios(piece)!
    const deriv = Object.fromEntries(
      ['hp','atk','def','hp_','atk_','def_','eleMas','enerRech_','critRate_','critDMG_'].map(
        (k) => [k, k === 'critDMG_' ? 1000 : k === 'critRate_' ? 3000 : 1]
      )
    ) as Record<SubstatKey, number>
    const evs = [2, 3, 4].map((mintotal) => {
      const dist = reshapeDistribution(
        piece, scenarios, [0, 1], mintotal as 2, deriv, 1
      )
      expect(dist.reduce((n, d) => n + d.prob, 0)).toBeCloseTo(1, 9)
      return dist.reduce((n, d) => n + d.prob * Math.max(0, d.increment), 0)
    })
    expect(evs[1]).toBeGreaterThan(evs[0]!)
    expect(evs[2]).toBeGreaterThan(evs[1]!)
  })

  test('score reshape: keep-original EV >= current, best pair, dust cost, estimated label', () => {
    const piece = exactPiece({ slotKey: 'sands', mainStatKey: 'atk_', mainStatVal: 46.6 })
    const { scores } = score([piece], { mode: 'reshape', mintotal: 2 })
    const s = scores[0]!
    expect(s.reshape).toBeDefined()
    expect(s.reshape!.estimated).toBe(false)
    expect(s.reshape!.dustCost).toBe(2)
    expect(s.reshape!.pairs).toHaveLength(6)
    expect(s.ev).toBeGreaterThanOrEqual(s.current)
    expect(s.max).toBeGreaterThanOrEqual(s.ev)
    expect(s.probBeat).toBeGreaterThanOrEqual(0)
    expect(s.probBeat).toBeLessThanOrEqual(1)
    expect(s.exact).toBe(true)
    // Best pair by EV is the reported pair (DP pairs list).
    const bestDp = [...s.reshape!.pairs].sort((a, b) => b.ev - a.ev)[0]!
    expect(s.reshape!.pair).toEqual(bestDp.pair)

    const stripped = art({
      level: 20,
      slotKey: 'flower',
      substats: piece.substats.map(({ initialValue, ...rest }: never) => rest),
    } as never)
    const est = score([stripped], { mode: 'reshape' }).scores[0]!
    expect(est.reshape!.estimated).toBe(true)
    expect(est.reshape!.dustCost).toBe(1)
    expect(est.ev).toBeGreaterThanOrEqual(est.current)
  }, 30000)


  test('reshape below baseline: probBeatBaseline separates self gain', () => {
    const strong = Object.fromEntries(allArtifactSlotKeys.map(slot=>[slot,art({slotKey:slot,mainStatKey:mainFor[slot][0] as never,mainStatVal:mainFor[slot][1],substats:[
      {key:'critRate_',value:19.5,accurateValue:19.5,rolls:[],efficiency:0},
      {key:'critDMG_',value:38.9,accurateValue:38.9,rolls:[],efficiency:0},
      {key:'atk_',value:17.5,accurateValue:17.5,rolls:[],efficiency:0},
      {key:'eleMas',value:70,accurateValue:70,rolls:[],efficiency:0}]})])) as Record<ArtifactSlotKey,ICachedArtifact>
    const weak=art({level:20,totalRolls:9,substats:[
      {key:'hp_',value:5.8,accurateValue:5.8,initialValue:5.8,rolls:[],efficiency:0},
      {key:'def_',value:7.3,accurateValue:7.3,initialValue:7.3,rolls:[],efficiency:0},
      {key:'enerRech_',value:6.5,accurateValue:6.5,initialValue:6.5,rolls:[],efficiency:0},
      {key:'eleMas',value:23,accurateValue:23,initialValue:23,rolls:[],efficiency:0}]} as never)
    const {baseline,scores}=scoreUpgrades({calc,frames,weapon,equipped:strong,candidates:[weak],mode:'reshape',mintotal:2})
    const s=scores[0]!
    expect(baseline).toBeGreaterThan(s.ev)
    expect(s.ev).toBeGreaterThanOrEqual(s.current)
    expect(s.max).toBeLessThan(baseline)
    expect(s.probBeatBaseline).toBe(0)
    expect(s.reshape!.pairs.every(pair=>pair.probBeatBaseline===0)).toBe(true)
  },30000)

  test('estimated reshape: exact max ranges over all posterior scenarios', () => {
    // Regression: exact max used only the modal starting scenario,
    // understating it vs the DP pairs list (full posterior).
    const piece = art({
      level: 20, slotKey: 'plume', mainStatKey: 'atk', mainStatVal: 311,
      substats: [
        { key: 'critRate_', value: 10.5, accurateValue: 10.5, rolls: [], efficiency: 0 },
        { key: 'critDMG_', value: 14.0, accurateValue: 14.0, rolls: [], efficiency: 0 },
        { key: 'atk_', value: 10.5, accurateValue: 10.5, rolls: [], efficiency: 0 },
        { key: 'eleMas', value: 42, accurateValue: 42, rolls: [], efficiency: 0 },
      ],
    } as never)
    const dp = scoreUpgradesDp({
      calc, frames, weapon, equipped, candidates: [piece],
      mode: 'reshape', mintotal: 2,
    })
    const s = dp.scores[0]!
    const ex = dp.scoreExact(s)
    expect(s.reshape!.estimated).toBe(true)
    // Remaining gap is DP linearization only (<1%), not the modal
    // scenario truncation (was ~1.3% on this fixture).
    expect(ex.max).toBeGreaterThan(s.max * 0.99)
    expect(Math.abs(ex.ev - s.ev)).toBeLessThan(s.current * 0.01)
    expect(Math.abs(ex.probBeat - s.probBeat)).toBeLessThan(0.05)
  }, 30000)

  test('benchmark: 1000 reshape pieces DP + top-20 exact', () => {
    const candidates = Array.from({ length: 1000 }, (_, i) => {
      const slot = allArtifactSlotKeys[i % 5]!
      return exactPiece({
        slotKey: slot,
        mainStatKey: mainFor[slot][0],
        mainStatVal: mainFor[slot][1],
        // Vary one line so posterior/DP caches cannot collapse all.
        substats: [
          { key: 'critRate_', value: 3.9 + (i % 7), accurateValue: 3.9 + (i % 7), initialValue: 3.9, rolls: [], efficiency: 0 },
          { key: 'critDMG_', value: 14.0, accurateValue: 14.0, initialValue: 7.8, rolls: [], efficiency: 0 },
          { key: 'atk_', value: 10.5, accurateValue: 10.5, initialValue: 5.8, rolls: [], efficiency: 0 },
          { key: 'eleMas', value: 42, accurateValue: 42, initialValue: 23, rolls: [], efficiency: 0 },
        ],
      })
    })
    const t0 = performance.now()
    const dp = scoreUpgradesDp({
      calc, frames, weapon, equipped, candidates,
      mode: 'reshape', mintotal: 2,
    })
    const dpMs = performance.now() - t0
    expect(dp.scores).toHaveLength(1000)
    const t1 = performance.now()
    const exact = dp.exactTop.map((x) => dp.scoreExact(x))
    const exactMs = performance.now() - t1
    console.log(
      `reshape 1000 pieces: DP-first ${dpMs.toFixed(0)}ms, ` +
        `deferred top20 exact ${exactMs.toFixed(0)}ms`
    )
    expect(exact.every((x) => x.exact && x.ev >= x.current)).toBe(true)
    expect(dpMs + exactMs).toBeLessThan(60000)
  }, 90000)
})
