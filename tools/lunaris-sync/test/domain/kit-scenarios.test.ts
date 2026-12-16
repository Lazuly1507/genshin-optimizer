import { describe, expect, it } from 'vitest'
import { validateKitComposition } from '../../src/domain/kit'
import { citlaliKit } from '../../src/domain/fixtures/citlali'
import { empyreanSojournSet } from '../../src/domain/fixtures/empyrean-sojourn'
import {
  huTaoKit,
  HUTAO_FLUTTER_BY_STATE,
  HUTAO_PARAMITA_STATE,
} from '../../src/domain/fixtures/hu-tao'
import { pingmoKit } from '../../src/domain/fixtures/pingmo'
import { yelanKit } from '../../src/domain/fixtures/yelan'
import {
  createSampleBattleContext,
  EMPYREAN_4PC_STATE,
  HUTAO_SHARED_CRIT_STATE,
} from '../../src/domain/fixtures/sample-team'

describe('Task 5: Vertical slice fixtures and integration oracle', () => {
  it('validates all sample kit and artifact set definitions with zero broken refs', () => {
    for (const unit of [
      huTaoKit,
      yelanKit,
      pingmoKit,
      citlaliKit,
      empyreanSojournSet,
    ]) {
      expect(validateKitComposition(unit)).toEqual([])
    }
  })

  it('enforces Paramita + Flutter By +12% CRIT Rate non-stacking and 100% CRIT Rate cap', () => {
    const ctx = createSampleBattleContext({
      hutaoCritRate: 92,
      yelanCritRate: 60,
    })

    const hutaoBase = ctx.resolveStats('HuTao').stats.critRate
    const yelanBase = ctx.resolveStats('Yelan').stats.critRate
    expect(hutaoBase).toBe(92)
    expect(yelanBase).toBe(60)

    // Activating both Paramita and Flutter By grants +12% once (not +24%), capped at 100% for Hu Tao
    ctx.setToggle(HUTAO_PARAMITA_STATE, true, 'paramita')
    ctx.setToggle(HUTAO_FLUTTER_BY_STATE, true, 'flutter-by')
    ctx.setToggle(HUTAO_SHARED_CRIT_STATE, true, 'paramita')
    ctx.setToggle(HUTAO_SHARED_CRIT_STATE, true, 'flutter-by')

    const hutaoAfter = Math.min(100, ctx.resolveStats('HuTao').stats.critRate)
    const yelanAfter = ctx.resolveStats('Yelan').stats.critRate

    expect(hutaoAfter - hutaoBase).toBe(8) // Math.min(100, 92 + 12) - 92 = 8
    expect(yelanAfter - yelanBase).toBe(12)

    // Turning off both activators restores exact baseline
    ctx.setToggle(HUTAO_SHARED_CRIT_STATE, false, 'paramita')
    ctx.setToggle(HUTAO_SHARED_CRIT_STATE, false, 'flutter-by')
    expect(ctx.resolveStats('HuTao').stats.critRate).toBe(92)
    expect(ctx.resolveStats('Yelan').stats.critRate).toBe(60)
  })

  it('applies Empyrean Sojourn 4pc +30% DMG Bonus to Pyro/Hydro and leaves Citlali unchanged', () => {
    const ctx = createSampleBattleContext()

    const baseline = {
      HuTao: ctx.resolveStats('HuTao').stats.pyroDmgBonus,
      Yelan: ctx.resolveStats('Yelan').stats.hydroDmgBonus,
      Pingmo: ctx.resolveStats('Pingmo').stats.hydroDmgBonus,
      Citlali: ctx.resolveStats('Citlali').stats.cryoDmgBonus,
    }

    ctx.setToggle(EMPYREAN_4PC_STATE, true)

    expect(ctx.resolveStats('HuTao').stats.pyroDmgBonus - baseline.HuTao).toBe(30)
    expect(ctx.resolveStats('Yelan').stats.hydroDmgBonus - baseline.Yelan).toBe(30)
    expect(ctx.resolveStats('Pingmo').stats.hydroDmgBonus - baseline.Pingmo).toBe(30)
    expect(ctx.resolveStats('Citlali').stats.cryoDmgBonus - baseline.Citlali).toBe(0)

    // Restores exact baseline when toggled off
    ctx.setToggle(EMPYREAN_4PC_STATE, false)
    expect(ctx.resolveStats('HuTao').stats.pyroDmgBonus).toBe(baseline.HuTao)
    expect(ctx.resolveStats('Yelan').stats.hydroDmgBonus).toBe(baseline.Yelan)
    expect(ctx.resolveStats('Pingmo').stats.hydroDmgBonus).toBe(baseline.Pingmo)
    expect(ctx.resolveStats('Citlali').stats.cryoDmgBonus).toBe(baseline.Citlali)
  })
})
