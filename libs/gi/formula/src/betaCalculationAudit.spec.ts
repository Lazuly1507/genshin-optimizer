import type { Calculator } from './calculator'
import {
  evaluateBetaCalculationAudit,
  formatBetaCalculationAuditMismatch,
  type BetaCalculationAuditClaim,
} from './betaCalculationAudit'
import { teamData, withMember } from './util'
import { own, ownBuff } from './data/util'
import { genshinCalculatorWithEntries } from './index'

const claim = (
  expected: number,
  tolerance = 0
): BetaCalculationAuditClaim => ({
  id: 'hutao.beta.crit-average',
  source: {
    entityId: '10000046',
    version: '7.3.50',
    locale: 'en',
    path: 'passives.p1.betaDescription.0',
    text: 'CRIT Rate and CRIT DMG increase while the state is active.',
  },
  formula: own.dmg.critMulti,
  expected,
  tolerance,
})

function makeCalculator(): Calculator {
  return genshinCalculatorWithEntries([
    ...teamData(['0']),
    ...withMember(
      '0',
      ownBuff.premod.critRate_.add(0.6),
      ownBuff.premod.critDMG_.add(1.2)
    ),
    ownBuff.common.critMode.add('avg'),
  ]).withTag({ src: '0' })
}

describe('beta calculation audit', () => {
  it('compares the app calculator to an independent expected value', () => {
    const result = evaluateBetaCalculationAudit(makeCalculator(), claim(1.72))

    expect(result.actual).toBeCloseTo(1.72, 12)
    expect(result.delta).toBeCloseTo(0, 12)
    expect(result.matches).toBe(true)
  })

  it('accepts an absolute difference exactly equal to tolerance', () => {
    const calculator = { compute: () => ({ val: 1.75 }) } as unknown as Calculator
    const result = evaluateBetaCalculationAudit(
      calculator,
      claim(1.5, 0.25)
    )

    expect(result.delta).toBe(0.25)
    expect(result.matches).toBe(true)
  })

  it('reports source provenance and the production formula tag on mismatch', () => {
    const result = evaluateBetaCalculationAudit(
      makeCalculator(),
      claim(1.8, 0.01)
    )

    expect(result.matches).toBe(false)
    expect(formatBetaCalculationAuditMismatch(result)).toContain(
      '7.3.50/en:10000046/passives.p1.betaDescription.0'
    )
    expect(formatBetaCalculationAuditMismatch(result)).toContain('hutao.beta.crit-average')
    expect(formatBetaCalculationAuditMismatch(result)).toContain('tolerance=0.01')
  })

  it('rejects a non-numeric formula value with claim context', () => {
    const calculator = {
      compute: () => ({ val: 'not a number' }),
    } as unknown as Calculator

    expect(() => evaluateBetaCalculationAudit(calculator, claim(1))).toThrow(
      /hutao\.beta\.crit-average.*passives\.p1\.betaDescription\.0.*formula/i
    )
  })

  it('adds claim context without hiding calculator failures', () => {
    const calculator = {
      compute: () => {
        throw new Error('broken app formula')
      },
    } as unknown as Calculator

    expect(() => evaluateBetaCalculationAudit(calculator, claim(1))).toThrow(
      /hutao\.beta\.crit-average.*broken app formula/
    )
  })
})
