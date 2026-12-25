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


/** Dust of Enlightenment cost by slot: flower/plume 1, others 2. */
export function reshapeDustCost(slot: ArtifactSlotKey): number {
  return slot === 'flower' || slot === 'plume' ? 1 : 2
}

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1))

/**
 * Probability of an ordered roll-count vector under the reshape
 * guarantee (legacy gi/upopt rollCountProb semantics): uniform
 * 4-line rolls, except count vectors landing fewer than `mintotal`
 * rolls in the chosen pair are impossible and their mass moves onto
 * exactly-`mintotal` vectors. Equivalent sequential process: roll
 * uniformly, but force pair lines when the remaining rolls are
 * exactly what the guarantee still needs.
 */
export function reshapeCountProb(
  counts: number[],
  pair: [number, number],
  mintotal: number
): number {
  const rolls = counts.reduce((a, b) => a + b, 0)
  const pairTotal = counts[pair[0]]! + counts[pair[1]]!
  if (pairTotal < mintotal) return 0
  const uniform =
    (factorial(rolls) / counts.reduce((a, c) => a * factorial(c), 1)) *
    4 ** -rolls
  if (pairTotal > mintotal) return uniform
  // P(uniform pair total <= mintotal) / P(uniform pair total = mintotal)
  let cdf = 0
  for (let k = 0; k <= mintotal; k++)
    cdf +=
      (factorial(rolls) / factorial(k) / factorial(rolls - k)) * 2 ** -rolls
  const exact =
    (factorial(rolls) / factorial(mintotal) / factorial(rolls - mintotal)) *
    2 ** -rolls
  return uniform * (cdf / exact)
}

export type ReshapeScenario = {
  /** Starting (initial) display value per line, aligned with substats. */
  initial: number[]
  /** Upgrade rolls redistributed: 5 (4-line start) or 4 (3-line). */
  rolls: number
  prob: number
}

/**
 * Starting-line scenarios for a reshape. With initialValue +
 * totalRolls present this is one exact scenario. The game never
 * shows initialValue, so when data is missing we estimate instead
 * of excluding the piece: posterior over (3-line vs 4-line start,
 * initial tier, upgrade-roll allocation and tiers) conditioned on
 * each line's observed total (display rounding), with uniform tier
 * priors and a 20% 4-line-start prior. Never defaults to 9 total
 * rolls. `estimated` flags any missing input for the UI label.
 */
export function reshapeScenarios(
  art: ICachedArtifact
): { scenarios: ReshapeScenario[]; estimated: boolean } | undefined {
  const lines = knownLines(art)
  if (art.rarity !== 5 || art.level < 20 || lines.length !== 4)
    return undefined
  const subs = art.substats.filter((s) => s.key)
  const exactInitial = subs.every((s) => s.initialValue !== undefined)
  const totalKnown = art.totalRolls === 8 || art.totalRolls === 9
  if (exactInitial && totalKnown)
    return {
      scenarios: [
        {
          initial: subs.map((s) => s.initialValue!),
          rolls: art.totalRolls! - 4,
          prob: 1,
        },
      ],
      estimated: false,
    }
  const observed = subs.map((s) => s.accurateValue || s.value)
  const tiers = lines.map((k) => getSubstatValuesPercent(k, art.rarity))
  const flat = (k: SubstatKey) =>
    k === 'hp' || k === 'atk' || k === 'def' || k === 'eleMas'
  type LineOption = { initial: number; rolls: number; weight: number }
  const lineOptions = (i: number, tolScale: number): LineOption[] => {
    const tol = (flat(lines[i]!) ? 0.51 : 0.051) * tolScale
    const initials =
      subs[i]!.initialValue !== undefined
        ? [{ value: subs[i]!.initialValue!, weight: 1 }]
        : tiers[i]!.map((value) => ({ value, weight: 0.25 }))
    const out: LineOption[] = []
    for (const init of initials)
      for (let k = 0; k <= 5; k++) {
        // Sum distribution of k upgrade tiers matching the observed
        // total; weight carries tier priors, allocation is joint.
        let ways = 0
        const walk = (left: number, sum: number) => {
          if (!left) {
            if (Math.abs(init.value + sum - observed[i]!) <= tol) ways++
            return
          }
          for (const v of tiers[i]!) walk(left - 1, sum + v)
        }
        walk(k, 0)
        if (ways)
          out.push({
            initial: init.value,
            rolls: k,
            weight: init.weight * ways * 0.25 ** k,
          })
      }
    return out
  }
  for (const tolScale of [1, 2, 4, 8, 16, 32]) {
    const perLine = lines.map((_, i) => lineOptions(i, tolScale))
    if (perLine.some((o) => !o.length)) continue
    const collapsed = new Map<string, ReshapeScenario>()
    for (const rolls of totalKnown ? [art.totalRolls! - 4] : [4, 5]) {
      const startPrior = totalKnown ? 1 : rolls === 5 ? 0.2 : 0.8
      const chosen: LineOption[] = []
      const combine = (i: number, left: number, weight: number) => {
        if (i === 4) {
          if (left) return
          const initial = chosen.map((c) => c.initial)
          const key = `${rolls}|${initial.join(',')}`
          const prob =
            startPrior *
            weight *
            ((factorial(rolls) /
              chosen.reduce((a, c) => a * factorial(c.rolls), 1)) *
              4 ** -rolls)
          const prev = collapsed.get(key)
          if (prev) prev.prob += prob
          else collapsed.set(key, { initial, rolls, prob })
          return
        }
        for (const opt of perLine[i]!)
          if (opt.rolls <= left) {
            chosen.push(opt)
            combine(i + 1, left - opt.rolls, weight * opt.weight)
            chosen.pop()
          }
      }
      combine(0, rolls, 1)
    }
    const scenarios = [...collapsed.values()]
    const total = scenarios.reduce((n, s) => n + s.prob, 0)
    if (total > 0)
      return {
        scenarios: scenarios.map((s) => ({ ...s, prob: s.prob / total })),
        estimated: true,
      }
  }
  // Observed totals match no tier combination (edited/corrupt data):
  // conservative fallback, expected initial tier, 4 rolls, labeled.
  return {
    scenarios: [
      {
        initial: tiers.map((t, i) =>
          Math.min(observed[i]!, t.reduce((a, b) => a + b, 0) / t.length)
        ),
        rolls: 4,
        prob: 1,
      },
    ],
    estimated: true,
  }
}

/**
 * Linearized distribution of score increment (vs the piece as-is)
 * after reshaping with `pair` guaranteed `mintotal` rolls, over the
 * starting-line scenarios. Sequential forced-roll process matching
 * reshapeCountProb; critRate clamped at the 100% headroom.
 */
function reshapeDistributionUncached(
  art: ICachedArtifact,
  scenarios: ReshapeScenario[],
  pair: [number, number],
  mintotal: number,
  deriv: Record<SubstatKey, number>,
  critHeadroom: number
): Array<{ increment: number; prob: number }> {
  void critHeadroom
  const lines = knownLines(art)
  // Precomputed per-line tier transitions; score quantized to whole
  // objective points so estimated pieces (many starting scenarios)
  // stay fast -- exact top-20 re-score fixes the top rows anyway.
  const transitions = lines.map((key) =>
    getSubstatValuesPercent(key, art.rarity).map((v) => {
      const d = toDecimal(v, key)
      return key === 'critRate_'
        ? { ds: 0, dcr: d }
        : { ds: deriv[key] * d, dcr: 0 }
    })
  )
  const out = new Map<number, number>()
  for (const rolls of [4, 5]) {
    type State = { score: number; cr: number; pairCount: number; prob: number }
    let states = new Map<number, State>()
    for (const scenario of scenarios) {
      if (scenario.rolls !== rolls) continue
      let score = 0
      let cr = 0
      lines.forEach((key, i) => {
        const d = toDecimal(scenario.initial[i]!, key)
        if (key === 'critRate_') cr += d
        else score += deriv[key] * d
      })
      const id = (Math.round(score) + 100000) * 1000 + Math.round(cr * 1000)
      const prev = states.get(id)
      if (prev) prev.prob += scenario.prob
      else states.set(id, { score, cr, pairCount: 0, prob: scenario.prob })
    }
    if (!states.size) continue
    for (let step = 0; step < rolls; step++) {
      const merged = new Map<number, State>()
      for (const st of states.values()) {
        const forced =
          st.pairCount < mintotal &&
          st.pairCount + (rolls - step) === mintotal
        const allowed = forced ? pair : [0, 1, 2, 3]
        for (const li of allowed) {
          const pairCount = Math.min(
            mintotal,
            st.pairCount + (pair.includes(li) ? 1 : 0)
          )
          for (const tr of transitions[li]!) {
            const score = st.score + tr.ds
            const cr = st.cr + tr.dcr
            const prob = st.prob / allowed.length / 4
            const id =
              ((Math.round(score) + 100000) * 1000 +
                Math.round(cr * 1000)) *
                8 +
              pairCount
            const prev = merged.get(id)
            if (prev) prev.prob += prob
            else merged.set(id, { score, cr, pairCount, prob })
          }
        }
      }
      states = merged
    }
    for (const st of states.values()) {
      const key = Math.round(st.score) * 1000 + Math.round(st.cr * 1000)
      out.set(key, (out.get(key) ?? 0) + st.prob)
    }
  }
  return [...out.entries()].map(([key, prob]) => ({
    increment: key,
    prob,
  }))
}

const reshapeDistCache = new Map<
  string,
  Array<{ increment: number; prob: number }>
>()

export function reshapeDistribution(
  art: ICachedArtifact,
  scenarios: ReshapeScenario[],
  pair: [number, number],
  mintotal: number,
  deriv: Record<SubstatKey, number>,
  critHeadroom: number
): Array<{ increment: number; prob: number }> {
  // Cache the final-score distribution (independent of the piece's
  // current totals, so pieces sharing lines/initial tiers reuse it);
  // the increment transform below is per-piece and cheap.
  const key = [
    knownLines(art).join(','),
    scenarios
      .map((sc) => `${sc.rolls}:${sc.initial.join(',')}:${sc.prob.toFixed(6)}`)
      .join(';'),
    pair.join(','),
    mintotal,
    allSubstatKeys.map((k) => deriv[k].toFixed(4)).join(','),
  ].join('|')
  let finalDist = reshapeDistCache.get(key)
  if (!finalDist) {
    if (reshapeDistCache.size > 4000) reshapeDistCache.clear()
    finalDist = reshapeDistributionUncached(
      art, scenarios, pair, mintotal, deriv, critHeadroom
    )
    reshapeDistCache.set(key, finalDist)
  }
  const current = currentSubstats(art)
  const currentCr = toDecimal(current.critRate_ ?? 0, 'critRate_')
  const capCr = currentCr + Math.max(0, critHeadroom)
  let currentLin = deriv.critRate_ * Math.min(currentCr, capCr)
  for (const k of knownLines(art))
    if (k !== 'critRate_')
      currentLin += deriv[k] * toDecimal(current[k] ?? 0, k)
  const out = new Map<number, number>()
  for (const { increment: encoded, prob } of finalDist) {
    const cr = (encoded % 1000) / 1000
    const score = Math.floor(encoded / 1000)
    const increment =
      score + deriv.critRate_ * Math.min(cr, capCr) - currentLin
    const q = Math.round(increment * 100) / 100
    out.set(q, (out.get(q) ?? 0) + prob)
  }
  return [...out.entries()].map(([increment, prob]) => ({ increment, prob }))
}

function artRecordSubs(
  art: ICachedArtifact,
  subs: StatMap
): Record<string, number> {
  return {
    [art.mainStatKey]: toDecimal(projectedMainStatVal(art), art.mainStatKey),
    ...Object.fromEntries(
      Object.entries(subs).map(([k, v]) => [k, toDecimal(v ?? 0, k)])
    ),
    [art.setKey]: 1,
  }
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
  /** Upgrade: P(final > baseline). Reshape: P(reshaped > this piece). */
  probBeat: number
  /** P(final objective, keep-original included for reshape, > baseline). */
  probBeatBaseline: number
  /** Set-count changes vs equipped, e.g. { lost4: setKey }. */
  setChange: { lost4?: ArtifactSetKey; gained4?: ArtifactSetKey; lost2?: ArtifactSetKey; gained2?: ArtifactSetKey }
  elixirCrafted: boolean
  astralMark: boolean
  /** True when EV/P/max came from exact Pando re-evaluation. */
  exact: boolean
  /** Dust reshape (+20 reroll) detail, reshape mode only. ev already
   * includes the keep-original option; probBeat is P(reshaped piece
   * beats this same piece), not the equipped baseline. */
  reshape?: {
    pair: [SubstatKey, SubstatKey]
    mintotal: number
    dustCost: number
    /** True when initialValue/totalRolls were missing and the
     * starting lines were estimated from the observed totals. */
    estimated: boolean
    /** Expected substat totals after reshape for the best pair
     * (scenario, not a guaranteed outcome). */
    expectedSubs: Array<{ key: SubstatKey; value: number }>
    pairs: Array<{
      pair: [SubstatKey, SubstatKey]
      expectedSubs: Array<{ key: SubstatKey; value: number }>
      ev: number
      probBeat: number
      probBeatBaseline: number
      max: number
    }>
  }
}

export type UpgradeOptInput = {
  calc: Calculator
  frames: OptTargetFrame[]
  weapon: ICachedWeapon | undefined
  equipped: Partial<Record<ArtifactSlotKey, ICachedArtifact>>
  candidates: ICachedArtifact[]
  /** Exact re-score count (default 20). */
  topExact?: number
  /** 'upgrade' (default): level to max. 'reshape': Dust reroll of
   * 5-star +20 pieces, best guaranteed pair per piece. */
  mode?: 'upgrade' | 'reshape'
  /** Reshape guarantee: at least this many upgrade rolls land in the
   * chosen pair (2 normal, 3/4 pity tiers). Default 2. */
  mintotal?: 2 | 3 | 4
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
  const { calc, frames, weapon, equipped } = input
  const reshapeMode = input.mode === 'reshape'
  const mintotal = input.mintotal ?? 2
  const candidates = reshapeMode
    ? input.candidates.filter((a) => reshapeScenarios(a))
    : input.candidates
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
    if (reshapeMode) {
      const { scenarios, estimated } = reshapeScenarios(art)!
      const lines = knownLines(art)
      const pairIdx: Array<[number, number]> = [
        [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
      ]
      const pairs = pairIdx.map((pair) => {
        const dist = reshapeDistribution(
          art, scenarios, pair, mintotal, group.deriv, critHeadroom
        )
        let ev = 0
        let probBeat = 0
        let probBeatBaseline = 0
        let maxInc = 0
        for (const { increment, prob } of dist) {
          // Keep-original option: never below the piece as-is.
          const value = Math.max(current, current + increment)
          ev += prob * value
          if (increment > 0) probBeat += prob
          if (value > baseline) probBeatBaseline += prob
          maxInc = Math.max(maxInc, increment)
        }
        const expectedSubs = lines.map((key, i) => {
          let value = 0
          const tiers = getSubstatValuesPercent(key, art.rarity)
          const meanTier = tiers.reduce((a, b) => a + b, 0) / tiers.length
          for (const sc of scenarios) {
            let expectedCount = 0
            for (let a = 0; a <= sc.rolls; a++)
              for (let b = 0; b <= sc.rolls - a; b++)
                for (let c = 0; c <= sc.rolls - a - b; c++) {
                  const counts = [a, b, c, sc.rolls - a - b - c]
                  expectedCount +=
                    counts[i]! *
                    reshapeCountProb(counts, pair, mintotal)
                }
            value += sc.prob * (sc.initial[i]! + expectedCount * meanTier)
          }
          return { key, value }
        })
        return {
          pair: [lines[pair[0]]!, lines[pair[1]]!] as [SubstatKey, SubstatKey],
          expectedSubs,
          ev,
          probBeat,
          probBeatBaseline,
          max: Math.max(current, current + maxInc),
        }
      })
      const best = [...pairs].sort(
        (a, b) => b.ev - a.ev || b.probBeat - a.probBeat
      )[0]!
      return {
        art,
        rolls: Math.round(
          scenarios.reduce((n, sc) => n + sc.prob * sc.rolls, 0)
        ),
        current,
        ev: best.ev,
        max: best.max,
        probBeat: best.probBeat,
        probBeatBaseline: best.probBeatBaseline,
        setChange,
        elixirCrafted: !!art.elixirCrafted,
        astralMark: !!art.astralMark,
        exact: false,
        reshape: {
          pair: best.pair,
          mintotal,
          dustCost: reshapeDustCost(art.slotKey),
          estimated,
          expectedSubs: best.expectedSubs,
          pairs,
        },
      }
    }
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
    return {
      art,
      rolls: rollsRemaining(art),
      current,
      ev,
      max: current + maxInc,
      probBeat,
      probBeatBaseline: probBeat,
      setChange,
      elixirCrafted: !!art.elixirCrafted,
      astralMark: !!art.astralMark,
      exact: false,
    }
  })

  // Exact re-score of one top candidate by linearized EV.
  const exactTop = [...scores]
    .sort((a, b) => b.ev - baseline - (a.ev - baseline))
    .slice(0, input.topExact ?? 20)
  const scoreExact = (score: UpgradeScore): UpgradeScore => {
    const { art } = score

    if (reshapeMode && score.reshape) {
      const { scenarios } = reshapeScenarios(art)!
      const lines = knownLines(art)
      const pair = score.reshape.pair.map((k) => lines.indexOf(k)) as [
        number,
        number,
      ]
      let state =
        (0x9e3779b9 ^
          [...art.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) ^
          (pair[0] * 4 + pair[1]) ^
          (mintotal << 8)) ||
        1
      const rand = () => {
        state ^= state << 13
        state ^= state >>> 17
        state ^= state << 5
        return (state >>> 0) / 4294967296
      }
      const samples = 2000
      let ev = 0
      let probBeat = 0
      let probBeatBaseline = 0
      let max = score.current
      for (let n = 0; n < samples; n++) {
        let r = rand()
        const scenario =
          scenarios.find((sc) => (r -= sc.prob) < 0) ??
          scenarios[scenarios.length - 1]!
        const subs: StatMap = {}
        lines.forEach((k, i) => (subs[k] = scenario.initial[i]))
        let pairCount = 0
        for (let step = 0; step < scenario.rolls; step++) {
          const forced =
            pairCount < mintotal &&
            pairCount + (scenario.rolls - step) === mintotal
          const allowed = forced ? pair : [0, 1, 2, 3]
          const li = allowed[Math.floor(rand() * allowed.length)]!
          if (pair.includes(li)) pairCount++
          const key = lines[li]!
          const tiers = getSubstatValuesPercent(key, art.rarity)
          subs[key] =
            (subs[key] ?? 0) + tiers[Math.floor(rand() * tiers.length)]!
        }
        const value = evaluate([
          weaponRecord,
          ...build(art.slotKey, artRecordSubs(art, subs)),
        ])[0]!
        ev += Math.max(score.current, value) / samples
        if (value > score.current) probBeat += 1 / samples
        if (Math.max(score.current, value) > baseline)
          probBeatBaseline += 1 / samples
        max = Math.max(max, value)
      }
      // Exact max: best allocation over EVERY starting scenario
      // (the only one when data is exact). Restricting to the
      // highest-probability scenario understated the max for
      // estimated pieces vs the DP pairs list, which ranges over
      // the full posterior.
      const seenScenarios = new Set<string>()
      for (const scenario of scenarios) {
        const scenarioKey = `${scenario.rolls}|${scenario.initial.join(',')}`
        if (seenScenarios.has(scenarioKey)) continue
        seenScenarios.add(scenarioKey)
        for (let li = 0; li < 4; li++) {
          const subs: StatMap = {}
          lines.forEach((k, i) => (subs[k] = scenario.initial[i]))
          const inPair = pair.includes(li)
          const counts = [0, 0, 0, 0]
          counts[li] = inPair ? scenario.rolls : scenario.rolls - mintotal
          if (!inPair) {
            // Guarantee rolls go to the better pair line at max tier;
            // try both, objective decides.
            for (const pi of pair) {
              const trial = { ...subs }
              const c = [...counts]
              c[pi] = mintotal
              lines.forEach((k, i) => {
                trial[k] =
                  (trial[k] ?? 0) +
                  c[i]! * Math.max(...getSubstatValuesPercent(k, art.rarity))
              })
              max = Math.max(
                max,
                evaluate([
                  weaponRecord,
                  ...build(art.slotKey, artRecordSubs(art, trial)),
                ])[0]!
              )
            }
            continue
          }
          lines.forEach((k, i) => {
            subs[k] =
              (subs[k] ?? 0) +
              counts[i]! * Math.max(...getSubstatValuesPercent(k, art.rarity))
          })
          max = Math.max(
            max,
            evaluate([
              weaponRecord,
              ...build(art.slotKey, artRecordSubs(art, subs)),
            ])[0]!
          )
        }
      }
      return { ...score, ev, probBeat, probBeatBaseline, max, exact: true }
    }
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
    return { ...score, ev, probBeat, probBeatBaseline: probBeat, max, exact: true }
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
