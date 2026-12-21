import { describe, expect, it } from 'vitest'
import { valueString } from './numDisplay'

describe('valueString', () => {
  it('never prints a small nonzero coefficient as zero', () => {
    // Odette A4: 1.5% per 100 ATK over 1000 is 0.00015 per ATK, and the
    // default 1-decimal percent rendered `(ATK + -1000) * 0.0%`.
    expect(valueString(0.00015, '%')).toBe('0.015%')
    expect(valueString(-0.00015, '%')).toBe('-0.015%')
    expect(valueString(0.0004, '%')).toBe('0.04%')
    expect(valueString(0.000001, '%')).toBe('0.0001%')
    expect(valueString(0.00015, '')).toBe('0.00015')
  })

  it('keeps ordinary widths and explicit fixed', () => {
    expect(valueString(1, '%')).toBe('100%')
    expect(valueString(0.12345, '%')).toBe('12.3%')
    expect(valueString(0.45, '%')).toBe('45%')
    expect(valueString(0, '%')).toBe('0%')
    expect(valueString(1792.9, '')).toBe('1792.9')
    // A caller that asked for 1 decimal (delta percents) still gets it.
    expect(valueString(0.00015, '%', 1)).toBe('0.0%')
  })
})
