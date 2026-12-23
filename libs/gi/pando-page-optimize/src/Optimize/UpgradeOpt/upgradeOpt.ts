import { toDecimal } from '@genshin-optimizer/common/util'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  SubstatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSlotKeys,
  allSubstatKeys,
  artMaxLevel,
} from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type { Calculator, OptTargetFrame } from '@genshin-optimizer/gi/formula'
import {
  assumedMainStatVal,
  createObjectiveEvaluator,
} from '@genshin-optimizer/gi/pando-solver'
import {
  getMainStatDisplayValue,
  getSubstatValuesPercent,
} from '@genshin-optimizer/gi/util'

/**
 * Upgrade Opt core (Đợt C): score every not-yet-maxed artifact by what
 * leveling it to max does to the CURRENT objective (the same
 * deriveOptTarget frames Generate uses, so reaction / critMode /
 * infusion / enemy RES / beta all ride along), swapped into its slot
 * of the equipped build.
 *
 * Method: candidates are grouped by the set-count signature after the
 * swap; per group, finite-difference derivatives of the exact Pando
 * objective are taken at the equipped build carrying that group's set
 * counts, so breaking/activating 2pc/4pc is priced straight into the
 * numbers. A discrete DP over roll outcomes (line x 4 value tiers,
 * critRate clamped at the 100% headroom) gives EV / P(beat equipped)
 * / max increment for the whole inventory; the top ~20 are then
 * re-scored by exact Pando evaluation over enumerated (small) or
 * seeded-sampled (large) roll outcomes -- E[f(stats)], never
 * f(E[stats]) -- which fixes the nonlinear cases (CR cap, conversion
 * caps) where the linearization is weakest.
 *
 * Elixir/Astral guaranteed rolls are NOT modeled (the DB stores only
 * booleans); such pieces are scored as ordinary pieces and flagged
 * for the UI note. Hard stat filters are not applied.
 */

// Substat appearance weights (wiki distribution; same table as
// gi/upopt consts, copied because that package index also exports the
// sheets-bound objective -- this file must stay sheets-free/lazy).
const substatWeights: Record<SubstatKey, number> = {
  hp: 6,
  atk: 6,
  def: 6,
  hp_: 4,
  atk_: 4,
  def_: 4,
  eleMas: 4,
  enerRech_: 4,
  critRate_: 3,
  critDMG_: 3,
}

export function rollsRemaining(
  art: Pick<ICachedArtifact, 'level' | 'rarity'>
): number {
  const max = artMaxLevel[art.rarity]
  if (max === undefined) return 0
  return Math.max(0, Math.ceil((max - art.level) / 4))
}

/** Main stat projected to the rarity max level, never lowered. */
export function projectedMainStatVal(art: ICachedArtifact): number {
  const max = artMaxLevel[art.rarity]
  if (max === undefined || art.level >= max) return art.mainStatVal
  return Math.max(
    art.mainStatVal,
    getMainStatDisplayValue(art.mainStatKey, art.rarity, max)
  )
}

type StatMap = Partial<Record<SubstatKey, number>>

function currentSubstats(art: ICachedArtifact): StatMap {
  const out: StatMap = {}
  for (const sub of art.substats)
    if (sub.key) out[sub.key] = (out[sub.key] ?? 0) + (sub.accurateValue || sub.value)
  return out
}

function knownLines(art: ICachedArtifact): SubstatKey[] {
  return art.substats.flatMap((s) => (s.key ? [s.key] : []))
}

function unactivated(art: ICachedArtifact) {
  return art.unactivatedSubstats?.find((s) => s.key)
}

/** One roll outcome step: added display values per substat key. */
type RollStep = { key: SubstatKey; values: number[]; prob: number }

/**
 * The sequence of roll steps leveling this piece still has: a known
 * unactivated 4th line is consumed first at its known value, an
 * unknown 4th line is drawn by weight from the remaining pool
 * (excluding main stat and existing lines) at a random tier, and
 * every later roll picks uniformly among the 4 lines x 4 tiers.
 * Guard: <3 known lines or 0 rolls -> no steps (scored as-is).
 */
function rollSteps(art: ICachedArtifact): RollStep[][] {
  const rolls = rollsRemaining(art)
  const lines = knownLines(art)
  if (!rolls || lines.length < 3) return []
  const tiers = (key: SubstatKey) =>
    getSubstatValuesPercent(key, art.rarity)
  const steps: RollStep[][] = []
  let active = [...lines]
  let left = rolls
  if (lines.length === 3) {
    const un = unactivated(art)
    if (un?.key) {
      steps.push([{ key: un.key, values: [un.value], prob: 1 }])
      active = [...lines, un.key]
    } else {
      const pool = allSubstatKeys.filter(
        (k) => k !== art.mainStatKey && !lines.includes(k)
      )
      const total = pool.reduce((n, k) => n + substatWeights[k], 0)
      steps.push(
        pool.map((key) => ({
          key,
          values: tiers(key),
          prob: substatWeights[key] / total,
        }))
      )
      // Consumers (rollOutcomes / linearizedDistribution) handle the
      // unknown-unlock case themselves per drawn key; this unlock step
      // alone is never consumed for that case.
      return steps
    }
    left -= 1
  }
  for (let i = 0; i < left; i++)
    steps.push(
      active.map((key) => ({ key, values: tiers(key), prob: 1 / active.length }))
    )
  return steps
}

/** Remaining uniform rolls among `lines` (after an unlock draw). */
function uniformSteps(
  art: ICachedArtifact,
  lines: SubstatKey[],
  count: number
): RollStep[][] {
  return Array.from({ length: count }, () =>
    lines.map((key) => ({
      key,
      values: getSubstatValuesPercent(key, art.rarity),
      prob: 1 / lines.length,
    }))
  )
}

type Outcome = { added: StatMap; prob: number }

/**
 * Exact outcome enumeration when small enough, else seeded sampling.
 * Returns added-substat maps with probabilities summing to 1.
 */
export function rollOutcomes(
  art: ICachedArtifact,
  maxExact = 20000,
  samples = 2000,
  seed = 0x9e3779b9
): { outcomes: Outcome[]; exact: boolean } {
  const rolls = rollsRemaining(art)
  const lines = knownLines(art)
  if (!rolls || lines.length < 3)
    return { outcomes: [{ added: {}, prob: 1 }], exact: true }
  // Branching estimate: unlock pool x (4 lines x 4 tiers)^rolls.
  const branch = Math.pow(16, rolls) * (lines.length === 3 ? 7 : 1)
  if (branch <= maxExact) {
    const out: Outcome[] = []
    const walk = (
      steps: RollStep[][],
      i: number,
      added: StatMap,
      prob: number
    ) => {
      if (i >= steps.length) {
        out.push({ added: { ...added }, prob })
        return
      }
      for (const step of steps[i]!) {
        for (const v of step.values)
          walk(
            steps,
            i + 1,
            { ...added, [step.key]: (added[step.key] ?? 0) + v },
            (prob * step.prob) / step.values.length
          )
      }
    }
    if (lines.length === 3 && !unactivated(art)?.key) {
      // Unlock draw first (weighted), then uniform rolls among
      // known + drawn — same shape as linearizedDistribution.
      const pool = allSubstatKeys.filter(
        (k) => k !== art.mainStatKey && !lines.includes(k)
      )
      const total = pool.reduce((n, k) => n + substatWeights[k], 0)
      for (const drawn of pool) {
        const unlock: RollStep[][] = [
          [
            {
              key: drawn,
              values: getSubstatValuesPercent(drawn, art.rarity),
              prob: 1,
            },
          ],
        ]
        const rest = uniformSteps(art, [...lines, drawn], rolls - 1)
        walk([...unlock, ...rest], 0, {}, substatWeights[drawn] / total)
      }
    } else {
      walk(rollSteps(art), 0, {}, 1)
    }
    return { outcomes: out, exact: true }
  }
  // Seeded xorshift sampling; deterministic per artifact id + seed.
  let state =
    (seed ^ [...art.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)) || 1
  const rand = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!
  const counts = new Map<string, Outcome & { n: number }>()
  for (let s = 0; s < samples; s++) {
    const added: StatMap = {}
    let active = [...lines]
    let left = rolls
    if (lines.length === 3) {
      const un = unactivated(art)
      if (un?.key) {
        added[un.key] = (added[un.key] ?? 0) + un.value
        active = [...lines, un.key]
      } else {
        const pool = allSubstatKeys.filter(
          (k) => k !== art.mainStatKey && !lines.includes(k)
        )
        const total = pool.reduce((n, k) => n + substatWeights[k], 0)
        let r = rand() * total
        const drawn = pool.find((k) => (r -= substatWeights[k]) < 0) ?? pool[0]!
        added[drawn] =
          (added[drawn] ?? 0) +
          pick(getSubstatValuesPercent(drawn, art.rarity))
        active = [...lines, drawn]
      }
      left -= 1
    }
    for (let i = 0; i < left; i++) {
      const key = pick(active)
      added[key] =
        (added[key] ?? 0) + pick(getSubstatValuesPercent(key, art.rarity))
    }
    const sig = JSON.stringify(added)
    const prev = counts.get(sig)
    if (prev) prev.n++
    else counts.set(sig, { added, prob: 0, n: 1 })
  }
  return {
    outcomes: [...counts.values()].map(({ added, n }) => ({
      added,
      prob: n / samples,
    })),
    exact: false,
  }
}

/**
 * Linearized DP over roll outcomes: distribution of score increment
 * under per-stat derivatives, critRate contribution clamped to the
 * remaining headroom below 100%. State is (nonCritScore, addedCR)
 * quantized, so CR rolls past the cap add nothing.
 */
export function linearizedDistribution(
  art: ICachedArtifact,
  deriv: Record<SubstatKey, number>,
  critHeadroom: number
): Array<{ increment: number; prob: number }> {
  const rolls = rollsRemaining(art)
  const lines = knownLines(art)
  if (!rolls || lines.length < 3) return [{ increment: 0, prob: 1 }]
  const q = (x: number) => Math.round(x * 100) / 100
  const stateKey = (score: number, cr: number) =>
    Math.round(score * 100) * 100000 + Math.round(cr * 10000)
  let states = new Map<number, { score: number; cr: number; prob: number }>([
    [0, { score: 0, cr: 0, prob: 1 }],
  ])
  const applySteps = (
    cur: typeof states,
    steps: RollStep[][]
  ): typeof states => {
    let next = cur
    for (const step of steps) {
      const merged = new Map<number, { score: number; cr: number; prob: number }>()
      for (const st of next.values())
        for (const s of step) {
          if (!s.values.length) continue
          for (const v of s.values) {
            const d = toDecimal(v, s.key)
            const score =
              s.key === 'critRate_' ? st.score : st.score + deriv[s.key] * d
            const cr = s.key === 'critRate_' ? st.cr + d : st.cr
            const key = stateKey(score, cr)
            const prob = st.prob * s.prob / s.values.length
            const prev = merged.get(key)
            if (prev) prev.prob += prob
            else merged.set(key, { score, cr, prob })
          }
        }
      next = merged
    }
    return next
  }
  if (lines.length === 3 && !unactivated(art)?.key) {
    // Unlock draw first, then uniform rolls among known + drawn.
    const pool = allSubstatKeys.filter(
      (k) => k !== art.mainStatKey && !lines.includes(k)
    )
    const total = pool.reduce((n, k) => n + substatWeights[k], 0)
    const combined = new Map<number, { score: number; cr: number; prob: number }>()
    for (const drawn of pool) {
      const w = substatWeights[drawn] / total
      const unlock: RollStep[][] = [
        [{ key: drawn, values: getSubstatValuesPercent(drawn, art.rarity), prob: 1 }],
      ]
      const rest = uniformSteps(art, [...lines, drawn], rolls - 1)
      const done = applySteps(applySteps(states, unlock), rest)
      for (const st of done.values()) {
        const key = stateKey(st.score, st.cr)
        const prev = combined.get(key)
        if (prev) prev.prob += st.prob * w
        else combined.set(key, { ...st, prob: st.prob * w })
      }
    }
    states = combined
  } else {
    states = applySteps(states, rollSteps(art))
  }
  const out = new Map<number, number>()
  for (const st of states.values()) {
    const increment =
      st.score + deriv.critRate_ * Math.min(st.cr, Math.max(0, critHeadroom))
    const key = q(increment)
    out.set(key, (out.get(key) ?? 0) + st.prob)
  }
  return [...out.entries()].map(([increment, prob]) => ({ increment, prob }))
}

function artRecord(
  art: ICachedArtifact,
  added: StatMap = {}
): Record<string, number> {
  const subs = currentSubstats(art)
  for (const [k, v] of Object.entries(added))
    subs[k as SubstatKey] = (subs[k as SubstatKey] ?? 0) + (v ?? 0)
  return {
    [art.mainStatKey]: toDecimal(projectedMainStatVal(art), art.mainStatKey),
    ...Object.fromEntries(
      Object.entries(subs).map(([k, v]) => [k, toDecimal(v ?? 0, k)])
    ),
    [art.setKey]: 1,
  }
}

function equippedRecord(art: ICachedArtifact): Record<string, number> {
  const subs = currentSubstats(art)
  return {
    [art.mainStatKey]: toDecimal(
      assumedMainStatVal(art, 0),
      art.mainStatKey
    ),
    ...Object.fromEntries(
      Object.entries(subs).map(([k, v]) => [k, toDecimal(v ?? 0, k)])
    ),
    [art.setKey]: 1,
  }
}

export type UpgradeScore = {
  art: ICachedArtifact
  rolls: number
  /** Exact objective with this piece swapped in at current substats,
   * main stat projected to max. */
  current: number
  /** Expected objective after leveling to max. */
  ev: number
  /** Best-case objective (all rolls best line, max tier; exact for
   * the re-scored top, linearized otherwise). */
  max: number
  /** P(final objective > equipped baseline objective). */
  probBeat: number
  /** Set-count changes vs equipped, e.g. { lost4: setKey }. */
  setChange: { lost4?: ArtifactSetKey; gained4?: ArtifactSetKey; lost2?: ArtifactSetKey; gained2?: ArtifactSetKey }
  elixirCrafted: boolean
  astralMark: boolean
  /** True when EV/P/max came from exact Pando re-evaluation. */
  exact: boolean
}

export type UpgradeOptInput = {
  calc: Calculator
  frames: OptTargetFrame[]
  weapon: ICachedWeapon | undefined
  equipped: Partial<Record<ArtifactSlotKey, ICachedArtifact>>
  candidates: ICachedArtifact[]
  /** Exact re-score count (default 20). */
  topExact?: number
}

const derivDelta: Record<SubstatKey, number> = {
  hp: 100,
  atk: 10,
  def: 10,
  hp_: 0.01,
  atk_: 0.01,
  def_: 0.01,
  eleMas: 10,
  enerRech_: 0.01,
  critRate_: 0.01,
  critDMG_: 0.01,
}

export type UpgradeScoring = {
  baseline: number
  /** DP scores for every candidate, all `exact: false` -- renderable
   * immediately, before any exact re-score runs. */
  scores: UpgradeScore[]
  /** Top candidates by DP EV awaiting exact re-score (<= topExact). */
  exactTop: UpgradeScore[]
  /** Exact re-score of one DP score; returns a NEW score with
   * `exact: true`, never mutates the DP score it was given. */
  scoreExact: (score: UpgradeScore) => UpgradeScore
}

/**
 * DP phase only: scores every candidate with the linearized DP and
 * hands back the top-`topExact` queue plus a per-piece exact scorer,
 * so callers can render DP results first and defer the exact phase
 * in chunks (UpgradeOptPanel does; `scoreUpgrades` runs it inline).
 */
export function scoreUpgradesDp(input: UpgradeOptInput): UpgradeScoring {
  const { calc, frames, weapon, equipped, candidates } = input
  const evaluate = createObjectiveEvaluator(calc, frames, [
    { et: 'own', sheet: 'agg', src: '0', qt: 'final', q: 'critRate_' } as never,
  ])
  const weaponRecord: Record<string, number> = weapon
    ? {
        lvl: weapon.level,
        ascension: weapon.ascension,
        refinement: weapon.refinement,
        [weapon.key]: 1,
      }
    : {}
  const equippedRecords = allArtifactSlotKeys.map((slot) => {
    const art = equipped[slot]
    return art ? equippedRecord(art) : {}
  })
  const build = (slot: ArtifactSlotKey, record: Record<string, number>) =>
    allArtifactSlotKeys.map((s, i) =>
      s === slot ? record : equippedRecords[i]!
    )
  const [baseline] = evaluate([weaponRecord, ...equippedRecords]) as [
    number,
    number,
  ]
  const equippedCounts = new Map<ArtifactSetKey, number>()
  for (const art of Object.values(equipped))
    if (art) equippedCounts.set(art.setKey, (equippedCounts.get(art.setKey) ?? 0) + 1)

  // Group by set-count signature after the swap.
  type Group = {
    deriv: Record<SubstatKey, number>
    counts: Map<ArtifactSetKey, number>
  }
  const groups = new Map<string, Group>()
  const groupFor = (art: ICachedArtifact): Group => {
    const counts = new Map(equippedCounts)
    const old = equipped[art.slotKey]
    if (old) counts.set(old.setKey, (counts.get(old.setKey) ?? 1) - 1)
    counts.set(art.setKey, (counts.get(art.setKey) ?? 0) + 1)
    const sig = [...counts.entries()]
      .filter(([, n]) => n > 0)
      .sort()
      .map(([k, n]) => `${k}:${n}`)
      .join(',')
    let group = groups.get(sig)
    if (group) return group
    // Group baseline: equipped stats, but set counts of this group --
    // rewrite the swapped slot's set key on the equipped record (or an
    // empty record carrying only the set count for an empty slot).
    const slotRecord = { ...(old ? equippedRecord(old) : {}) }
    if (old) delete slotRecord[old.setKey]
    slotRecord[art.setKey] = (slotRecord[art.setKey] ?? 0) + 1
    const records = [weaponRecord, ...build(art.slotKey, slotRecord)]
    const [base] = evaluate(records) as [number, number]
    const deriv = {} as Record<SubstatKey, number>
    for (const key of allSubstatKeys) {
      const bumped = records.map((r, i) =>
        i === 1 + allArtifactSlotKeys.indexOf(art.slotKey)
          ? { ...r, [key]: (r[key] ?? 0) + derivDelta[key] }
          : r
      )
      deriv[key] = (evaluate(bumped)[0]! - base) / derivDelta[key]
    }
    group = { deriv, counts }
    groups.set(sig, group)
    return group
  }

  const distCache = new Map<string, ReturnType<typeof linearizedDistribution>>()
  const scores: UpgradeScore[] = candidates.map((art) => {
    const group = groupFor(art)
    const [current, candCritRate] = evaluate([
      weaponRecord,
      ...build(art.slotKey, artRecord(art)),
    ]) as [number, number]
    // CR headroom from the candidate itself (main projected, current
    // subs), not the equipped piece it replaces.
    const critHeadroom = 1 - (candCritRate ?? 0)
    const distKey = [
      art.rarity,
      art.level,
      art.mainStatKey,
      knownLines(art).join(','),
      unactivated(art)?.key ?? '',
      unactivated(art)?.value ?? '',
      [...group.counts.entries()].sort().join(','),
      Math.round(critHeadroom * 10000),
    ].join('|')
    let dist = distCache.get(distKey)
    if (!dist) {
      dist = linearizedDistribution(art, group.deriv, critHeadroom)
      distCache.set(distKey, dist)
    }
    let ev = 0
    let probBeat = 0
    let maxInc = 0
    for (const { increment, prob } of dist) {
      ev += prob * (current + increment)
      if (current + increment > baseline) probBeat += prob
      maxInc = Math.max(maxInc, increment)
    }
    const setChange: UpgradeScore['setChange'] = {}
    const allSets = new Set([...equippedCounts.keys(), ...group.counts.keys()])
    for (const setKey of allSets) {
      const before = equippedCounts.get(setKey) ?? 0
      const after = group.counts.get(setKey) ?? 0
      if (before >= 4 && after < 4) setChange.lost4 = setKey
      if (before < 4 && after >= 4) setChange.gained4 = setKey
      if (before >= 2 && after < 2) setChange.lost2 = setKey
      if (before < 2 && after >= 2) setChange.gained2 = setKey
    }
    return {
      art,
      rolls: rollsRemaining(art),
      current,
      ev,
      max: current + maxInc,
      probBeat,
      setChange,
      elixirCrafted: !!art.elixirCrafted,
      astralMark: !!art.astralMark,
      exact: false,
    }
  })

  // Exact re-score of one top candidate by linearized EV.
  const exactTop = [...scores]
    .sort((a, b) => b.ev - a.ev)
    .slice(0, input.topExact ?? 20)
  const scoreExact = (score: UpgradeScore): UpgradeScore => {
    const { art } = score
    const { outcomes } = rollOutcomes(art)
    let ev = 0
    let probBeat = 0
    for (const { added, prob } of outcomes) {
      const value = evaluate([
        weaponRecord,
        ...build(art.slotKey, artRecord(art, added)),
      ])[0]!
      ev += prob * value
      if (value > baseline) probBeat += prob
    }
    // Exact max: every roll into one line at max tier (unlock variants
    // included); nonlinear objectives make the best line empirical.
    let max = score.current
    const lines = knownLines(art)
    const rolls = rollsRemaining(art)
    if (rolls && lines.length >= 3) {
      const un = lines.length === 3 ? unactivated(art) : undefined
      const pool =
        lines.length === 3 && !un?.key
          ? allSubstatKeys.filter(
              (k) => k !== art.mainStatKey && !lines.includes(k)
            )
          : []
      const variants: StatMap[] = []
      const activeSets: SubstatKey[][] =
        lines.length === 4
          ? [lines]
          : un?.key
            ? [[...lines, un.key]]
            : pool.map((k) => [...lines, k])
      for (const active of activeSets)
        for (const key of active) {
          const added: StatMap = {}
          let left = rolls
          if (lines.length === 3) {
            const unlockKey = active[3]!
            added[unlockKey] =
              un?.key === unlockKey
                ? un.value
                : Math.max(...getSubstatValuesPercent(unlockKey, art.rarity))
            left -= 1
          }
          added[key] =
            (added[key] ?? 0) +
            left * Math.max(...getSubstatValuesPercent(key, art.rarity))
          variants.push(added)
        }
      for (const added of variants)
        max = Math.max(
          max,
          evaluate([weaponRecord, ...build(art.slotKey, artRecord(art, added))])[0]!
        )
    }
    return { ...score, ev, probBeat, max, exact: true }
  }
  return { baseline, scores, exactTop, scoreExact }
}

/** Synchronous DP + inline exact top re-score (tests / non-UI). */
export function scoreUpgrades(input: UpgradeOptInput): {
  baseline: number
  scores: UpgradeScore[]
} {
  const { baseline, scores, exactTop, scoreExact } = scoreUpgradesDp(input)
  const exactByScore = new Map(exactTop.map((s) => [s, scoreExact(s)]))
  return {
    baseline,
    scores: scores.map((s) => exactByScore.get(s) ?? s),
  }
}
