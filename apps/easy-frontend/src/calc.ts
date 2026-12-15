/**
 * Damage calculation with explicitly separated coefficient buckets.
 *
 *   dmg = (scalingStat * talent% + flatDmgInc)
 *       * (1 + dmgBonus%)                 // summed bucket
 *       * prod(1 + independentMulti%)     // each multiplies independently
 *       * critFactor * defFactor * resFactor * reactionMulti
 *
 * Flat/base DMG increase, DMG Bonus % and independent multipliers are
 * different coefficients and are never folded into one another:
 * 300% DMG Bonus + independent 150% => (1+3) * (1+1.5) = 10, not 5.5.
 */
export interface CalcInput {
  scalingStatValue: number
  talentPercent: number
  flatDmgInc: number
  dmgBonusPercent: number
  independentPercents: number[]
  critRatePercent: number
  critDmgPercent: number
  charLevel: number
  enemyLevel: number
  enemyResPercent: number
  resShredPercent: number
  defShredPercent: number
  defIgnorePercent: number
  reactionMulti: number
}

export interface CalcResult {
  base: number
  dmgBonusFactor: number
  independentFactor: number
  defFactor: number
  resFactor: number
  nonCrit: number
  crit: number
  average: number
}

export function resFactor(resPercent: number): number {
  const res = resPercent / 100
  if (res < 0) return 1 - res / 2
  if (res < 0.75) return 1 - res
  return 1 / (1 + 4 * res)
}

export function calculate(input: CalcInput): CalcResult {
  const base =
    (input.scalingStatValue * input.talentPercent) / 100 + input.flatDmgInc
  const dmgBonusFactor = 1 + input.dmgBonusPercent / 100
  const independentFactor = input.independentPercents.reduce(
    (acc, p) => acc * (1 + p / 100),
    1
  )
  const defFactor = Math.min(
    1,
    (input.charLevel + 100) /
      ((input.enemyLevel + 100) *
        (1 - Math.min(input.defShredPercent, 90) / 100) *
        (1 - input.defIgnorePercent / 100) +
        (input.charLevel + 100))
  )
  const res = resFactor(input.enemyResPercent - input.resShredPercent)
  const common =
    base *
    dmgBonusFactor *
    independentFactor *
    defFactor *
    res *
    input.reactionMulti
  const critRate = Math.min(Math.max(input.critRatePercent, 0), 100) / 100
  const critFactor = 1 + input.critDmgPercent / 100
  return {
    base,
    dmgBonusFactor,
    independentFactor,
    defFactor,
    resFactor: res,
    nonCrit: common,
    crit: common * critFactor,
    average: common * (1 + critRate * (input.critDmgPercent / 100)),
  }
}
