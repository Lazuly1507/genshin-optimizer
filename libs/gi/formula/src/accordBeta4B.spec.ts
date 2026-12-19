import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { conditionalEntries, enemy, own, ownBuff } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { beta7350Entry } from './data/common/conds'
import { charData, pandoContextEntries, teamData, weaponData, withMember } from './util'

const char = (key: string, constellation = 0) =>
  ({ key, level: 90, talent: { auto: 10, skill: 10, burst: 10 }, ascension: 6, constellation }) as ICharacter
const weapon = () => ({ key: 'FavoniusWarbow', level: 90, ascension: 6, refinement: 1, location: '', lock: false }) as IWeapon
function calc(chars: { key: string; constellation?: number }[], conds: [string, number, string, number | string][] = [], activeMemberIndex = 0) {
  const members = chars.map((_, i) => `${i}` as '0' | '1' | '2' | '3')
  return genshinCalculatorWithEntries([
    ...teamData(members), ...pandoContextEntries({ memberKeys: members, activeMember: members[activeMemberIndex] }),
    ...chars.flatMap(({ key, constellation = 0 }, i) => withMember(`${i}` as '0' | '1' | '2' | '3', ...charData(char(key, constellation)), ...weaponData(weapon()))),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(), // beta 7.3.50 gate on; engine default 0 = official
    ...conds.map(([sheet, i, key, value]) => conditionalEntries(sheet as never, `${i}` as '0' | '1' | '2' | '3', null)(key, value)),
  ])
}
const atkDelta = (c: ReturnType<typeof calc>, baseline: ReturnType<typeof calc>, m: '0' | '1' | '2' | '3') =>
  (c.withTag({ src: m, dst: m }).compute(own.final.atk).val -
    baseline.withTag({ src: m, dst: m }).compute(own.final.atk).val) /
  c.withTag({ src: m, dst: m }).compute(own.base.atk).val
const formula = (c: ReturnType<typeof calc>, member: '0' | '1' | '2' | '3', key: string, ele: 'anemo' | 'pyro' = 'anemo', move: 'plunging' | 'charged' = 'plunging', sheet = 'Xiao') =>
  c.withTag({ src: member, dst: member, name: key, move, ele, sheet })
    .compute(own.formula.base[ele]).val

describe('Xianyun 7.3.50 Accord', () => {
  it('C2 Accord ATK rides the C2 Skyladder tick, no separate sub-tick', () => {
    // Raw CHS C2: 施放朝起鹤云的步天梯后，闲云的攻击力提升20%，持续15秒；
    // 小合仪：持续期间，队伍中其他启玄角色的攻击力提升50%。 持续期间 is that
    // same 15s, so one tick: Xianyun +20% herself, other Enlightened
    // +50% with Accord, non-Enlightened 0, and tick off means all 0.
    const team = [{ key: 'Xianyun', constellation: 2 }, { key: 'Xiao' }, { key: 'Amber' }]
    const tick: [string, number, string, number][] = [['Xianyun', 0, 'c2AfterSkill', 1]]
    const onXiao = calc(team, tick, 1)
    const onAmber = calc(team, tick, 2)
    const onXianyun = calc(team, tick)
    const c1Team = [{ key: 'Xianyun', constellation: 1 }, { key: 'Xiao' }, { key: 'Amber' }]
    // Xianyun + Shenhe are both Yin: Enlightened teammate, no Accord.
    const yinTeam = [{ key: 'Xianyun', constellation: 2 }, { key: 'Shenhe' }]
    expect(atkDelta(onXiao, calc(team, [], 1), '1')).toBeCloseTo(0.5, 6)
    expect(atkDelta(onAmber, calc(team, [], 2), '2')).toBe(0)
    expect(atkDelta(onXianyun, calc(team), '0')).toBeCloseTo(0.2, 6)
    expect(atkDelta(calc(c1Team, tick), calc(c1Team), '1')).toBe(0)
    expect(atkDelta(calc(c1Team, tick), calc(c1Team), '0')).toBe(0)
    expect(atkDelta(calc(yinTeam, tick), calc(yinTeam), '1')).toBe(0)
    expect(atkDelta(calc(yinTeam, tick), calc(yinTeam), '0')).toBeCloseTo(0.2, 6)
  })
  it('gates Grand Accord RES reduction on its toggle and base requirements', () => {
    const elements = ['pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro'] as const
    const team = [{ key: 'Xianyun' }, { key: 'Chongyun' }, { key: 'Shenhe' }]
    for (const [i, ele] of elements.entries()) {
      const on = calc(team, [['Xianyun', 0, 'grandAccordActive', 1], ['Xianyun', 0, 'activeElement', i + 1]])
      expect(on.compute(enemy.common.preRes[ele]).val).toBeCloseTo(-0.4)
    }
    const physical = calc(team, [['Xianyun', 0, 'grandAccordActive', 1], ['Xianyun', 0, 'activeElement', 6]])
    const other = calc(team, [['Xianyun', 0, 'grandAccordActive', 1], ['Xianyun', 0, 'activeElement', 6]])
    const missingBase = calc([{ key: 'Xianyun' }, { key: 'Shenhe' }], [['Xianyun', 0, 'grandAccordActive', 1], ['Xianyun', 0, 'activeElement', 5]])
    expect(physical.compute(enemy.common.preRes.physical).val).toBe(0)
    expect(other.compute(enemy.common.preRes.pyro).val).toBe(0)
    expect(missingBase.compute(enemy.common.preRes.geo).val).toBe(0)
  })
  it('gates C6 DEF reduction on C6 and Accord', () => {
    const active = calc([{ key: 'Xianyun', constellation: 6 }, { key: 'Chongyun' }, { key: 'Shenhe' }], [['Xianyun', 0, 'c6DefShred', 1]])
    const c5 = calc([{ key: 'Xianyun', constellation: 5 }, { key: 'Chongyun' }, { key: 'Shenhe' }], [['Xianyun', 0, 'c6DefShred', 1]])
    const noAccord = calc([{ key: 'Xianyun', constellation: 6 }], [['Xianyun', 0, 'c6DefShred', 1]])
    expect(active.compute(enemy.common.defRed_).val).toBeCloseTo(0.3)
    expect(c5.compute(enemy.common.defRed_).val).toBe(0)
    expect(noAccord.compute(enemy.common.defRed_).val).toBe(0)
  })
})

describe('Xiao 7.3.50 Accord', () => {
  const team = [{ key: 'Xiao' }, { key: 'Xianyun' }]
  const feather = (constellation: number, accord: boolean, stacks: number) => calc(
    accord ? [{ key: 'Xiao', constellation }, { key: 'Xianyun' }] : [{ key: 'Xiao', constellation }],
    [['Xiao', 0, 'accordFeatheredFight', stacks]],
  )
  it('does not add Accord A1 stacks to the live burst passive', () => {
    const below = calc(team, [['Xiao', 0, 'inBurst', 1], ['Xiao', 0, 'a1BurstStack', 2]])
    const cap = calc(team, [['Xiao', 0, 'inBurst', 1], ['Xiao', 0, 'a1BurstStack', 4]])
    expect(below.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_).val).toBeCloseTo(0.1)
    expect(cap.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_).val).toBeCloseTo(0.2)
  })
  it('gates C2 CRIT DMG on C2 and its manual damage-taken conditional', () => {
    const c1 = calc([{ key: 'Xiao', constellation: 1 }], [['Xiao', 0, 'c2DamageTaken', 1]])
    const c2NoDamage = calc([{ key: 'Xiao', constellation: 2 }])
    const c2Damage = calc([{ key: 'Xiao', constellation: 2 }], [['Xiao', 0, 'c2DamageTaken', 1]])
    const c2DamageCap = calc([{ key: 'Xiao', constellation: 2 }], [['Xiao', 0, 'c2DamageTaken', 3]])
    expect(c1.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.critDMG_).val).toBeCloseTo(0.5)
    expect(c2NoDamage.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.critDMG_).val).toBeCloseTo(0.5)
    expect(c2Damage.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.critDMG_).val).toBeCloseTo(0.75)
    expect(c2DamageCap.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.critDMG_).val).toBeCloseTo(1.25)
  })
  it('turns off Accord buffs and damage when no Yin teammate is present', () => {
    const off = calc([{ key: 'Xiao', constellation: 6 }], [['Xiao', 0, 'accordFeatheredFight', 1], ['Xiao', 0, 'a1BurstStack', 5], ['Xiao', 0, 'grandAccordActive', 1]])
    const tagged = off.withTag({ src: '0', dst: '0' })
    expect(tagged.compute(ownBuff.premod.dmg_).val).toBe(0)
    expect(tagged.compute(ownBuff.premod.critDMG_).val).toBeCloseTo(0.5)
    expect(formula(off, '0', 'accord_feathered_fight')).toBe(0)
    expect(formula(off, '0', 'accord_c6_feathered_fight')).toBe(0)
  })
  it('applies Feathered Fight at 450% ATK only with Accord and its conditional', () => {
    const off = feather(0, true, 0).withTag({ src: '0', dst: '0' })
    const on = feather(0, true, 1).withTag({ src: '0', dst: '0' })
    expect(formula(feather(0, true, 0), '0', 'accord_feathered_fight')).toBe(0)
    expect(formula(on, '0', 'accord_feathered_fight') / on.compute(own.final.atk).val).toBeCloseTo(4.5)
  })
  it('gates the C6 Feathered Fight multiplier at 180% ATK', () => {
    const c5 = feather(5, true, 1).withTag({ src: '0', dst: '0' })
    const noAccord = feather(6, false, 1).withTag({ src: '0', dst: '0' })
    const c6 = feather(6, true, 1).withTag({ src: '0', dst: '0' })
    expect(formula(c5, '0', 'accord_c6_feathered_fight')).toBe(0)
    expect(formula(noAccord, '0', 'accord_c6_feathered_fight')).toBe(0)
    expect(formula(c6, '0', 'accord_c6_feathered_fight') / c6.compute(own.final.atk).val).toBeCloseTo(1.8)
  })
})

describe('Yanfei 7.3.50 Accord', () => {
  const team = [{ key: 'Yanfei', constellation: 6 }, { key: 'Xianyun' }, { key: 'Chongyun' }]
  it('gates Accord charged damage, Sealed Verdict, seal CRIT Rate, and Grand Accord Pyro DMG', () => {
    const off = calc([{ key: 'Yanfei', constellation: 6 }], [
      ['Yanfei', 0, 'sealedVerdict', 1], ['Yanfei', 0, 'accordSealsConsumed', 4], ['Yanfei', 0, 'grandAccordActive', 1],
    ])
    const t = off.withTag({ src: '0', dst: '0' })
    expect(t.compute(ownBuff.premod.dmg_.charged).val).toBe(0)
    expect(t.compute(ownBuff.premod.dmg_.pyro).val).toBeCloseTo(0.24)
    // C6 seal CRIT Rate is a beta delta without an Accord prefix: solo
    // (no Accord) it still applies while beta7350 is on, 5% base + 4*5%.
    expect(t.compute(ownBuff.premod.critRate_.charged).val).toBeCloseTo(0.25)

    const missingGrand = calc([{ key: 'Yanfei' }, { key: 'Amber' }], [['Yanfei', 0, 'grandAccordActive', 1]])
    expect(missingGrand.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_.pyro).val).toBeCloseTo(0.24)
  })
  it('applies the 240% charged multiplier, Sealed Verdict, and Grand Accord values', () => {
    const sealedOnly = calc(team, [['Yanfei', 0, 'sealedVerdict', 1]])
    const grandOnly = calc(team, [['Yanfei', 0, 'grandAccordActive', 1]])
    const on = calc(team, [
      ['Yanfei', 0, 'sealedVerdict', 1], ['Yanfei', 0, 'accordSealsConsumed', 4], ['Yanfei', 0, 'grandAccordActive', 1],
    ])
    const t = on.withTag({ src: '0', dst: '0' })
    expect(t.compute(ownBuff.premod.dmg_.charged).val).toBeCloseTo(0.2) // Sealed Verdict only; the 240% is baseMulti now (accordBeta6)
    expect(t.compute(ownBuff.premod.dmg_.pyro).val).toBeCloseTo(0.54)
    expect(sealedOnly.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_.charged).val).toBeCloseTo(0.2) // Sealed Verdict only; the 240% is baseMulti now (accordBeta6)
    expect(sealedOnly.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_.pyro).val).toBeCloseTo(0.24)
    expect(grandOnly.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.dmg_.pyro).val).toBeCloseTo(0.54)
    expect(t.compute(ownBuff.premod.critRate_.charged).val).toBeCloseTo(0.25)
  })
  it('gates C6 Scarlet Seal CRIT Rate below C6 and scales by consumed seals', () => {
    const c5Team = [{ key: 'Yanfei', constellation: 5 }, { key: 'Xianyun' }, { key: 'Chongyun' }]
    const c5 = calc(c5Team, [['Yanfei', 0, 'accordSealsConsumed', 4]])
    const c5Base = calc(c5Team)
    const c6 = calc(team, [['Yanfei', 0, 'accordSealsConsumed', 4]])
    const c6Base = calc(team)
    const chargedCritRate = (c: ReturnType<typeof calc>) => c.withTag({ src: '0', dst: '0' }).compute(ownBuff.premod.critRate_.charged).val
    expect(chargedCritRate(c5) - chargedCritRate(c5Base)).toBe(0)
    expect(chargedCritRate(c6) - chargedCritRate(c6Base)).toBeCloseTo(0.2)
  })
})
