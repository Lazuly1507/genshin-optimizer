export type Unit = '' | '%' | 's' | '/s'
/**
 * Print out a number in percent with fixed decimal places
 */
export function valueString(
  value: number,
  unit: Unit = '',
  fixed = -1
): string {
  if (!Number.isFinite(value)) {
    if (value > 0) return '\u221E'
    if (value < 0) return '-\u221E'
    return 'NaN'
  }
  if (unit === '%') value *= 100
  if (Number.isInteger(value)) fixed = 0
  else if (fixed === -1 && value !== 0 && Math.abs(value) < 0.1) {
    // A small nonzero coefficient must never read as zero: Odette's A4
    // is 0.015% per ATK, and the default 1-decimal percent printed
    // `(ATK + -1000) * 0.0%` in the formula tooltip. Only this range
    // gains digits (trailing zeros trimmed, so 0.015% stays 0.015%);
    // ordinary values keep their width (`100%`, `12.3%`). An explicit
    // `fixed` from the caller is still honoured as-is.
    const trimmed = value.toFixed(6).replace(/\.?0+$/, '')
    return `${trimmed === '-0' || trimmed === '0' ? value.toPrecision(2) : trimmed}${unit}`
  } else if (fixed === -1) {
    if (unit === '%') fixed = 1
    else
      fixed =
        Math.abs(value) < 10
          ? 3
          : Math.abs(value) < 1000
            ? 2
            : Math.abs(value) < 10000
              ? 1
              : 0
  }
  return `${value.toFixed(fixed)}${unit}`
}
export function isPercentStat<Key extends string>(key: Key): boolean {
  return key.endsWith('_')
}
export function getUnitStr<Key extends string>(key: Key): Unit {
  if (isPercentStat(key)) return '%'
  return ''
}

export function statKeyToFixed(statKey: string) {
  return statKey.endsWith('_') ? 1 : 0
}

export function roundStat(value: number, statKey: string) {
  return isPercentStat(statKey)
    ? Math.round(value * 10000) / 10000
    : Math.round(value * 100) / 100
}
