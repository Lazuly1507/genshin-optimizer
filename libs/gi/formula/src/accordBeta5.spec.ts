import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { allStats } from '@genshin-optimizer/gi/stats'
import { accordActive, grandAccordBase } from './data/char/util'
import { conditionalEntries, enemy, own, ownBuff, team } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { beta7350Entry } from './data/common/conds'
import { charData, pandoContextEntries, teamData, weaponData, withMember } from './util'

// Phase 5-0 scaffold: Pingmo (10000142) and Qingping (10000144) formula
// sheets register base stats and the Enlightened counters declared in
// data/char/util.ts. No weapon is equipped, so base ATK is the character's
// own. Full kits land in Phase 5-1 (Pingmo) and 5-2 (Qingping).
const char = (key: string) =>
  ({
    key,
    level: 90,
    talent: { auto: 10, skill: 10, burst: 10 },
    ascension: 6,
    constellation: 0,
  }) as ICharacter
function calc(keys: string[]) {
  const members = keys.map((_, i) => `${i}` as '0' | '1' | '2' | '3')
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({ memberKeys: members, activeMember: members[0] }),
    ...keys.flatMap((key, i) =>
      withMember(`${i}` as '0' | '1' | '2' | '3', ...charData(char(key)))
    ),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(), // beta 7.3.50 gate on; engine default 0 = official
  ])
}
type Calc = ReturnType<typeof calc>

// Read the raw counters and the exported Accord nodes themselves, not a
// formula rebuilt in the test, so a change in data/char/util.ts is caught.
const counters = (c: Calc) => ({
  yang: c.compute(team.common.enlightenedYang.sum).val,
  yin: c.compute(team.common.enlightenedYin.sum).val,
  enlightened: c.compute(team.common.enlightened.sum).val,
  accordActive: c.compute(accordActive).val,
  grandAccordBase: c.compute(grandAccordBase).val,
})

describe('Phase 5-0 Pingmo/Qingping scaffold', () => {
  it('loads clean base stats for Pingmo (Hydro polearm, 5-star)', () => {
    const data = allStats.char.data.Pingmo
    expect(data.ele).toBe('hydro')
    expect(data.weaponType).toBe('polearm')
    expect(data.rarity).toBe(5)
    const c = calc(['Pingmo']).withTag({ src: '0', dst: '0' })
    for (const read of [
      own.base.hp,
      own.base.atk,
      own.base.def,
      own.final.hp,
      own.final.atk,
      own.final.def,
      own.final.eleMas,
      own.final.critRate_,
      own.final.critDMG_,
      own.final.enerRech_,
    ]) {
      const val = c.compute(read).val
      expect(typeof val).toBe('number')
      expect(Number.isFinite(val)).toBe(true)
    }
    // A missing/unregistered sheet would compute 0, which is still finite.
    expect(c.compute(own.base.hp).val).toBeGreaterThan(0)
    expect(c.compute(own.base.atk).val).toBeGreaterThan(0)
    expect(c.compute(own.base.def).val).toBeGreaterThan(0)
    // Ascension specialized stat: CRIT DMG 38.4% at A6, on top of 50% base.
    expect(c.compute(own.final.critDMG_).val).toBeCloseTo(0.884, 6)
  })

  it('loads clean base stats for Qingping (Cryo catalyst, 4-star)', () => {
    const data = allStats.char.data.Qingping
    expect(data.ele).toBe('cryo')
    expect(data.weaponType).toBe('catalyst')
    expect(data.rarity).toBe(4)
    const c = calc(['Qingping']).withTag({ src: '0', dst: '0' })
    for (const read of [
      own.base.hp,
      own.base.atk,
      own.base.def,
      own.final.hp,
      own.final.atk,
      own.final.def,
      own.final.eleMas,
      own.final.critRate_,
      own.final.critDMG_,
      own.final.enerRech_,
    ]) {
      const val = c.compute(read).val
      expect(typeof val).toBe('number')
      expect(Number.isFinite(val)).toBe(true)
    }
    expect(c.compute(own.base.hp).val).toBeGreaterThan(0)
    expect(c.compute(own.base.atk).val).toBeGreaterThan(0)
    expect(c.compute(own.base.def).val).toBeGreaterThan(0)
    // Ascension specialized stat: ATK 24% at A6.
    expect(c.compute(own.final.atk).val).toBeCloseTo(
      c.compute(own.base.atk).val * 1.24,
      6
    )
  })

  // BETA ASSUMPTION: dual-faction Pingmo alone satisfies Accord. CHS Accord
  // requires at least one Yang and at least one Yin character and does not
  // say "another character", unlike Grand Accord, which explicitly requires
  // another character with the opposite trait. Grand therefore stays 0 solo
  // because grandAccordBase also requires enlightened.sum >= 2.
  it.each([
    [
      'Pingmo solo counts as both factions, Accord on, Grand off',
      ['Pingmo'],
      { yang: 1, yin: 1, enlightened: 1, accordActive: 1, grandAccordBase: 0 },
    ],
    [
      'Qingping solo is Yin only, Accord and Grand off',
      ['Qingping'],
      { yang: 0, yin: 1, enlightened: 1, accordActive: 0, grandAccordBase: 0 },
    ],
    [
      'Pingmo + Qingping turns Accord and Grand on',
      ['Pingmo', 'Qingping'],
      { yang: 1, yin: 2, enlightened: 2, accordActive: 1, grandAccordBase: 1 },
    ],
    [
      'Qingping (Yin) + Xiao (Yang) turns Accord and Grand on',
      ['Qingping', 'Xiao'],
      { yang: 1, yin: 1, enlightened: 2, accordActive: 1, grandAccordBase: 1 },
    ],
    [
      'Pingmo + Yelan (Yin teammate) turns Grand on',
      ['Pingmo', 'Yelan'],
      { yang: 1, yin: 2, enlightened: 2, accordActive: 1, grandAccordBase: 1 },
    ],
    // BETA ASSUMPTION (see data/char/util.ts): CHS only requires another
    // character with the opposite trait, so two dual-faction characters
    // satisfy each other; no single-faction character is required.
    [
      'Pingmo + Zhongli (both dual-faction) turns Accord and Grand on',
      ['Pingmo', 'Zhongli'],
      { yang: 2, yin: 2, enlightened: 2, accordActive: 1, grandAccordBase: 1 },
    ],
  ])('%s', (_name, keys, expected) => {
    expect(counters(calc(keys as string[]))).toEqual(expected)
  })
})

// Phase 5-1 Pingmo kit. Separate harness from the 5-0 scaffold above,
// copied from accordBeta4C.spec.ts: FavoniusLance for everyone (ER only,
// no damage passive), talents 10/10/10, A6 unless stated, manual
// conditionals, and `extra` for injecting flat ATK past the caps.
// Pingmo is dual-faction, so Accord is always on while she is present;
// there is no Accord-off case to test, only Grand Accord's base.
const kitChar = (key: string, constellation = 0, ascension = 6) =>
  ({ key, level: 90, talent: { auto: 10, skill: 10, burst: 10 }, ascension, constellation }) as ICharacter
const kitWeapon = () => ({ key: 'FavoniusLance', level: 90, ascension: 6, refinement: 1, location: '', lock: false }) as IWeapon
function kitCalc(chars: { key: string; constellation?: number; ascension?: number }[], conds: [string, number, string, number | string][] = [], activeMemberIndex = 0, extra: unknown[] = []) {
  const members = chars.map((_, i) => `${i}` as '0' | '1' | '2' | '3')
  return genshinCalculatorWithEntries([
    ...teamData(members), ...pandoContextEntries({ memberKeys: members, activeMember: members[activeMemberIndex] }),
    ...chars.flatMap(({ key, constellation = 0, ascension = 6 }, i) => withMember(`${i}` as '0' | '1' | '2' | '3', ...charData(kitChar(key, constellation, ascension)), ...weaponData(kitWeapon()))),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(), // beta 7.3.50 gate on; engine default 0 = official
    ...conds.map(([sheet, i, key, value]) => conditionalEntries(sheet as never, `${i}` as '0' | '1' | '2' | '3', null)(key, value)),
    ...(extra as never[]),
  ])
}
type KitCalc = ReturnType<typeof kitCalc>
type Member = '0' | '1' | '2' | '3'
type Move = 'normal' | 'charged' | 'plunging' | 'skill' | 'burst'
const cond = (key: string, value = 1): [string, number, string, number] => ['Pingmo', 0, key, value]
const hit = (c: KitCalc, m: Member, name: string, move: Move, ele: string, sheet: string) =>
  c.withTag({ src: m, dst: m, name, move, ele, sheet }).compute(own.formula.base[ele as 'hydro']).val
const pHit = (c: KitCalc, name: string, move: Move, ele = 'physical') => hit(c, '0', name, move, ele, 'Pingmo')
const memberAtk = (c: KitCalc, m: Member = '0') => c.withTag({ src: m, dst: m }).compute(own.final.atk).val
const atk_ = (c: KitCalc, m: Member) => c.withTag({ src: m, dst: m }).compute(own.premod.atk_).val
const critDMG_ = (c: KitCalc, m: Member) => c.withTag({ src: m, dst: m }).compute(own.premod.critDMG_).val
const dmgEle_ = (c: KitCalc, m: Member, ele: 'hydro' | 'pyro' | 'physical') =>
  c.withTag({ src: m, dst: m }).compute(own.premod.dmg_[ele]).val
const bigAtk = () => [...withMember('0', ownBuff.premod.atk.add(5000))]

describe('Pingmo 7.3.50 kit', () => {
  it('registers every Lv10 hit at its raw scaling, C3/C5 at Lv13', () => {
    const c = kitCalc([{ key: 'Pingmo' }])
    const atk = memberAtk(c)
    // Below the 2500 Cleansing cap, so the uncapped tests below are clean.
    expect(atk).toBeLessThan(2500)
    expect(pHit(c, 'normal_0', 'normal') / atk).toBeCloseTo(0.8429, 6)
    expect(pHit(c, 'normal_1', 'normal') / atk).toBeCloseTo(0.8488, 6)
    // NA3 scaling is per hit, 3 hits.
    expect(pHit(c, 'normal_2', 'normal') / atk).toBeCloseTo(0.3378, 6)
    expect(pHit(c, 'normal_3', 'normal') / atk).toBeCloseTo(1.1794, 6)
    expect(pHit(c, 'normal_4', 'normal') / atk).toBeCloseTo(1.4582, 6)
    expect(pHit(c, 'charged', 'charged') / atk).toBeCloseTo(2.0536, 6)
    expect(pHit(c, 'plunging_dmg', 'plunging') / atk).toBeCloseTo(1.2638, 6)
    expect(pHit(c, 'plunging_low', 'plunging') / atk).toBeCloseTo(2.527, 6)
    expect(pHit(c, 'plunging_high', 'plunging') / atk).toBeCloseTo(3.1564, 6)
    expect(pHit(c, 'skill', 'skill', 'hydro') / atk).toBeCloseTo(1.7712, 6)
    expect(pHit(c, 'burst', 'burst', 'hydro') / atk).toBeCloseTo(3.816, 6)
    expect(pHit(c, 'burst_lotus', 'burst', 'hydro') / atk).toBeCloseTo(2.268, 6)
    expect(pHit(c, 'burst_pavilion', 'burst', 'hydro') / atk).toBeCloseTo(2.268, 6)
    expect(pHit(c, 'burst_tree', 'burst', 'hydro') / atk).toBeCloseTo(2.772, 6)
    const c3 = kitCalc([{ key: 'Pingmo', constellation: 3 }])
    expect(pHit(c3, 'skill', 'skill', 'hydro') / memberAtk(c3)).toBeCloseTo(2.091, 6)
    expect(pHit(c3, 'burst', 'burst', 'hydro') / memberAtk(c3)).toBeCloseTo(3.816, 6)
    const c5 = kitCalc([{ key: 'Pingmo', constellation: 5 }])
    expect(pHit(c5, 'burst', 'burst', 'hydro') / memberAtk(c5)).toBeCloseTo(4.505, 6)
    expect(pHit(c5, 'burst_tree', 'burst', 'hydro') / memberAtk(c5)).toBeCloseTo(3.2725, 6)
  })

  it('spends Cleansing on-field only on Normal/Charged/Plunging, off-field only on Skill/Burst', () => {
    const solo = [{ key: 'Pingmo' }]
    const off = kitCalc(solo)
    const atk = memberAtk(off)
    const on = kitCalc(solo, [cond('cleansing')])
    expect((pHit(on, 'normal_0', 'normal') - pHit(off, 'normal_0', 'normal')) / atk).toBeCloseTo(1.3133, 6)
    expect((pHit(on, 'charged', 'charged') - pHit(off, 'charged', 'charged')) / atk).toBeCloseTo(1.3133, 6)
    expect((pHit(on, 'plunging_dmg', 'plunging') - pHit(off, 'plunging_dmg', 'plunging')) / atk).toBeCloseTo(1.3133, 6)
    // On-field Skill/Burst never eat a stack.
    expect(pHit(on, 'skill', 'skill', 'hydro') - pHit(off, 'skill', 'skill', 'hydro')).toBe(0)
    expect(pHit(on, 'burst', 'burst', 'hydro') - pHit(off, 'burst', 'burst', 'hydro')).toBe(0)
    const offField = kitCalc(solo, [cond('cleansing'), cond('offField')])
    expect((pHit(offField, 'skill', 'skill', 'hydro') - pHit(off, 'skill', 'skill', 'hydro')) / atk).toBeCloseTo(0.5832, 6)
    expect((pHit(offField, 'burst', 'burst', 'hydro') - pHit(off, 'burst', 'burst', 'hydro')) / atk).toBeCloseTo(0.5832, 6)
    expect(pHit(offField, 'normal_0', 'normal') - pHit(off, 'normal_0', 'normal')).toBe(0)
    expect(pHit(offField, 'charged', 'charged') - pHit(off, 'charged', 'charged')).toBe(0)
  })

  it('caps Cleansing ATK at 2500, 3000 at C1', () => {
    const delta = (constellation: number) => {
      const chars = [{ key: 'Pingmo', constellation }]
      const on = kitCalc(chars, [cond('cleansing')], 0, bigAtk())
      const off = kitCalc(chars, [], 0, bigAtk())
      expect(memberAtk(on)).toBeGreaterThan(3000)
      return pHit(on, 'normal_0', 'normal') - pHit(off, 'normal_0', 'normal')
    }
    expect(delta(0)).toBeCloseTo(2500 * 1.3133, 6)
    expect(delta(1)).toBeCloseTo(3000 * 1.3133, 6)
  })

  it('makes C2 exactly x1.5 on the flat amount only, talent base untouched', () => {
    const flat = (constellation: number, conds: [string, number, string, number][], name: string, move: Move, ele = 'physical') => {
      const chars = [{ key: 'Pingmo', constellation }]
      return pHit(kitCalc(chars, conds), name, move, ele) - pHit(kitCalc(chars), name, move, ele)
    }
    // ATK is under 2500, so the C1 cap cannot contaminate the ratio.
    expect(flat(2, [cond('cleansing')], 'normal_0', 'normal') / flat(1, [cond('cleansing')], 'normal_0', 'normal')).toBeCloseTo(1.5, 6)
    expect(flat(2, [cond('cleansing'), cond('offField')], 'skill', 'skill', 'hydro') /
      flat(1, [cond('cleansing'), cond('offField')], 'skill', 'skill', 'hydro')).toBeCloseTo(1.5, 6)
    // With Cleansing off, C1 and C2 bases are identical: no base multiplier.
    const c1 = kitCalc([{ key: 'Pingmo', constellation: 1 }])
    const c2 = kitCalc([{ key: 'Pingmo', constellation: 2 }])
    expect(pHit(c2, 'normal_0', 'normal')).toBeCloseTo(pHit(c1, 'normal_0', 'normal'), 6)
    expect(pHit(c2, 'skill', 'skill', 'hydro')).toBeCloseTo(pHit(c1, 'skill', 'skill', 'hydro'), 6)
  })

  it('shares Cleansing with Enlightened teammates at Pingmo ATK, on- and off-field, never doubling self', () => {
    const team = [{ key: 'Pingmo' }, { key: 'Yelan' }]
    // Yelan active: her Normal eats the on-field flat, her Skill does not.
    const yActive = kitCalc(team, [cond('cleansing')], 1)
    const yActiveOff = kitCalc(team, [], 1)
    const atk = memberAtk(yActive)
    expect((hit(yActive, '1', 'normal_0', 'normal', 'physical', 'Yelan') -
      hit(yActiveOff, '1', 'normal_0', 'normal', 'physical', 'Yelan')) / atk).toBeCloseTo(1.3133, 6)
    expect(hit(yActive, '1', 'skill', 'skill', 'hydro', 'Yelan') -
      hit(yActiveOff, '1', 'skill', 'skill', 'hydro', 'Yelan')).toBe(0)
    // Pingmo active: Yelan off-field Skill/Burst eat the off-field flat,
    // her Normal does not, and Pingmo herself gets the flat once, not 2x.
    const pActive = kitCalc(team, [cond('cleansing')], 0)
    const pActiveOff = kitCalc(team, [], 0)
    expect((hit(pActive, '1', 'skill', 'skill', 'hydro', 'Yelan') -
      hit(pActiveOff, '1', 'skill', 'skill', 'hydro', 'Yelan')) / atk).toBeCloseTo(0.5832, 6)
    expect((hit(pActive, '1', 'burst_throw', 'burst', 'hydro', 'Yelan') -
      hit(pActiveOff, '1', 'burst_throw', 'burst', 'hydro', 'Yelan')) / atk).toBeCloseTo(0.5832, 6)
    expect(hit(pActive, '1', 'normal_0', 'normal', 'physical', 'Yelan') -
      hit(pActiveOff, '1', 'normal_0', 'normal', 'physical', 'Yelan')).toBe(0)
    expect((pHit(pActive, 'normal_0', 'normal') - pHit(pActiveOff, 'normal_0', 'normal')) / atk).toBeCloseTo(1.3133, 6)
  })

  it('extends sharing to every teammate at C2, x1.5 included', () => {
    const amberDelta = (constellation: number) => {
      const team = [{ key: 'Pingmo', constellation }, { key: 'Amber' }]
      const on = kitCalc(team, [cond('cleansing')], 1)
      const off = kitCalc(team, [], 1)
      return {
        delta: hit(on, '1', 'normal_0', 'normal', 'physical', 'Amber') -
          hit(off, '1', 'normal_0', 'normal', 'physical', 'Amber'),
        atk: memberAtk(on),
      }
    }
    expect(amberDelta(0).delta).toBe(0)
    expect(amberDelta(1).delta).toBe(0)
    const c2 = amberDelta(2)
    expect(c2.delta / c2.atk).toBeCloseTo(1.3133 * 1.5, 6)
    // Enlightened teammates get the same C2 x1.5, not a second copy.
    const team = [{ key: 'Pingmo', constellation: 2 }, { key: 'Yelan' }]
    const on = kitCalc(team, [cond('cleansing')], 1)
    const off = kitCalc(team, [], 1)
    expect((hit(on, '1', 'normal_0', 'normal', 'physical', 'Yelan') -
      hit(off, '1', 'normal_0', 'normal', 'physical', 'Yelan')) / memberAtk(on)).toBeCloseTo(1.3133 * 1.5, 6)
  })

  it('gives Grand Accord +30% ATK to Enlightened members only, never solo', () => {
    const grand = [cond('grandAccordActive')]
    const solo = [{ key: 'Pingmo' }]
    expect(atk_(kitCalc(solo, grand), '0') - atk_(kitCalc(solo), '0')).toBe(0)
    const team = [{ key: 'Pingmo' }, { key: 'Yelan' }, { key: 'Amber' }]
    const on = kitCalc(team, grand)
    const off = kitCalc(team)
    expect(atk_(on, '0') - atk_(off, '0')).toBeCloseTo(0.3, 6)
    expect(atk_(on, '1') - atk_(off, '1')).toBeCloseTo(0.3, 6)
    expect(atk_(on, '2') - atk_(off, '2')).toBe(0)
  })

  it('applies A4 Panorama elemental DMG Bonus from Pingmo ATK, capped at 40%, no Physical', () => {
    // CHS: 队伍中附近的所有角色 — every nearby party character, so Amber
    // (not Enlightened) receives it too, not only Pingmo and Yelan.
    const team = [{ key: 'Pingmo' }, { key: 'Yelan' }, { key: 'Amber' }]
    const on = kitCalc(team, [cond('panorama')])
    const off = kitCalc(team)
    const expected = memberAtk(off) * 0.00016
    for (const m of ['0', '1', '2'] as const) {
      expect(dmgEle_(on, m, 'hydro') - dmgEle_(off, m, 'hydro')).toBeCloseTo(expected, 6)
      expect(dmgEle_(on, m, 'pyro') - dmgEle_(off, m, 'pyro')).toBeCloseTo(expected, 6)
      expect(dmgEle_(on, m, 'physical') - dmgEle_(off, m, 'physical')).toBe(0)
    }
    const capped = kitCalc(team, [cond('panorama')], 0, bigAtk())
    const cappedOff = kitCalc(team, [], 0, bigAtk())
    expect(memberAtk(cappedOff) * 0.00016).toBeGreaterThan(0.4)
    expect(dmgEle_(capped, '1', 'hydro') - dmgEle_(cappedOff, '1', 'hydro')).toBeCloseTo(0.4, 6)
    // A4 not unlocked: nothing.
    const a3 = [{ key: 'Pingmo', ascension: 3 }, { key: 'Yelan' }]
    expect(dmgEle_(kitCalc(a3, [cond('panorama')]), '1', 'hydro') - dmgEle_(kitCalc(a3), '1', 'hydro')).toBe(0)
  })

  it('gates C1 vista/Panorama ATK and C4 DEF reduction', () => {
    const c1 = [{ key: 'Pingmo', constellation: 1 }]
    expect(atk_(kitCalc(c1, [cond('c1VistaStacks', 3)]), '0') - atk_(kitCalc(c1), '0')).toBeCloseTo(0.3, 6)
    // Num conditionals do not clamp themselves; the sheet does.
    expect(atk_(kitCalc(c1, [cond('c1VistaStacks', 5)]), '0') - atk_(kitCalc(c1), '0')).toBeCloseTo(0.3, 6)
    expect(atk_(kitCalc(c1, [cond('panorama')]), '0') - atk_(kitCalc(c1), '0')).toBeCloseTo(0.2, 6)
    const c0 = [{ key: 'Pingmo' }]
    expect(atk_(kitCalc(c0, [cond('c1VistaStacks', 3)]), '0') - atk_(kitCalc(c0), '0')).toBe(0)
    expect(atk_(kitCalc(c0, [cond('panorama')]), '0') - atk_(kitCalc(c0), '0')).toBe(0)
    expect(kitCalc([{ key: 'Pingmo', constellation: 4 }], [cond('c4Vista')]).compute(enemy.common.defRed_).val).toBeCloseTo(0.3, 6)
    expect(kitCalc([{ key: 'Pingmo', constellation: 4 }]).compute(enemy.common.defRed_).val).toBe(0)
    expect(kitCalc([{ key: 'Pingmo', constellation: 3 }], [cond('c4Vista')]).compute(enemy.common.defRed_).val).toBe(0)
  })

  it('gives C6 +100% CRIT DMG to self and every teammate, nothing at C5', () => {
    const team = (constellation: number) =>
      [{ key: 'Pingmo', constellation }, { key: 'Yelan' }, { key: 'Amber' }]
    const on = kitCalc(team(6), [cond('c6CleansingCrit')])
    const off = kitCalc(team(6))
    for (const m of ['0', '1', '2'] as const)
      expect(critDMG_(on, m) - critDMG_(off, m)).toBeCloseTo(1, 6)
    const c5On = kitCalc(team(5), [cond('c6CleansingCrit')])
    const c5Off = kitCalc(team(5))
    for (const m of ['0', '1', '2'] as const)
      expect(critDMG_(c5On, m) - critDMG_(c5Off, m)).toBe(0)
  })

  it('infuses Hydro after Burst at C6 with 360% ATK flat on Normal only, uncapped', () => {
    const c6 = [{ key: 'Pingmo', constellation: 6 }]
    const on = kitCalc(c6, [cond('c6AfterBurst')])
    const off = kitCalc(c6)
    expect(on.withTag({ src: '0', dst: '0' }).compute(own.reaction.infusion).val).toBe('hydro')
    expect(off.withTag({ src: '0', dst: '0' }).compute(own.reaction.infusion).val).toBe('physical')
    expect((pHit(on, 'normal_0', 'normal', 'hydro') - pHit(off, 'normal_0', 'normal', 'hydro')) / memberAtk(on)).toBeCloseTo(3.6, 6)
    expect(pHit(on, 'charged', 'charged', 'hydro') - pHit(off, 'charged', 'charged', 'hydro')).toBe(0)
    expect(pHit(on, 'plunging_dmg', 'plunging', 'hydro') - pHit(off, 'plunging_dmg', 'plunging', 'hydro')).toBe(0)
    // No 2500/3000 Cleansing cap on this flat.
    const bigOn = kitCalc(c6, [cond('c6AfterBurst')], 0, bigAtk())
    const bigOff = kitCalc(c6, [], 0, bigAtk())
    expect(memberAtk(bigOn)).toBeGreaterThan(3000)
    expect((pHit(bigOn, 'normal_0', 'normal', 'hydro') - pHit(bigOff, 'normal_0', 'normal', 'hydro')) / memberAtk(bigOn)).toBeCloseTo(3.6, 6)
    const c5 = [{ key: 'Pingmo', constellation: 5 }]
    const c5On = kitCalc(c5, [cond('c6AfterBurst')])
    expect(c5On.withTag({ src: '0', dst: '0' }).compute(own.reaction.infusion).val).toBe('physical')
    expect(pHit(c5On, 'normal_0', 'normal', 'hydro') - pHit(kitCalc(c5), 'normal_0', 'normal', 'hydro')).toBe(0)
  })
  it('shares Cleansing with Qingping before her own sheet lands', () => {
    // Qingping has no damage formulas until Phase 5-2, so her unnamed
    // formula base is the shared flat alone.
    const team = [{ key: 'Pingmo' }, { key: 'Qingping' }]
    const base = (c: KitCalc, move: Move) =>
      c.withTag({ src: '1', dst: '1', move }).compute(own.formula.base).val
    const qActive = kitCalc(team, [cond('cleansing')], 1)
    expect(base(qActive, 'normal') / memberAtk(qActive)).toBeCloseTo(1.3133, 6)
    expect(base(qActive, 'skill')).toBe(0)
    const pActive = kitCalc(team, [cond('cleansing')], 0)
    expect(base(pActive, 'skill') / memberAtk(pActive)).toBeCloseTo(0.5832, 6)
    expect(base(pActive, 'normal')).toBe(0)
    expect(base(kitCalc(team, [], 1), 'normal')).toBe(0)
  })
})

// Phase 5-2 Qingping kit. Same harness as Pingmo above; every assertion is a
// delta (on - off) or a ratio to ATK, so a teammate's own default-off
// conditionals cannot contaminate the numbers. Qingping is Yin only: solo or
// with Amber Accord is off, with Xiao (Yang) it is on.
const qCond = (key: string, value = 1): [string, number, string, number] => ['Qingping', 0, key, value]
const qHit = (c: KitCalc, name: string, move: Move) => hit(c, '0', name, move, 'cryo', 'Qingping')
const allDmg_ = (c: KitCalc, m: Member) => c.withTag({ src: m, dst: m }).compute(own.premod.dmg_).val
const critRate_ = (c: KitCalc, m: Member) => c.withTag({ src: m, dst: m }).compute(own.premod.critRate_).val
const enerRech_ = (c: KitCalc, m: Member) => c.withTag({ src: m, dst: m }).compute(own.premod.enerRech_).val
const qTaggedDmg_ = (c: KitCalc, name: string) =>
  c.withTag({ src: '0', dst: '0', name, move: 'skill', ele: 'cryo', sheet: 'Qingping' }).compute(own.premod.dmg_).val
const qParam = (c: KitCalc, name: string) =>
  c.withTag({ src: '0', dst: '0', name, sheet: 'Qingping' }).compute(own.formula.base).val
const a1All = (n: number) => [qCond('a1DmgStacks', n), qCond('a1CritStacks', n), qCond('a1ErStacks', n)]

describe('Qingping 7.3.50 kit', () => {
  it('registers every Lv10 Cryo hit at its raw scaling, C3/C5 at Lv13', () => {
    const c = kitCalc([{ key: 'Qingping' }])
    const atk = memberAtk(c)
    expect(qHit(c, 'normal_0', 'normal') / atk).toBeCloseTo(0.803, 6)
    expect(qHit(c, 'normal_1', 'normal') / atk).toBeCloseTo(0.6638, 6)
    expect(qHit(c, 'normal_2', 'normal') / atk).toBeCloseTo(1.0661, 6)
    expect(qHit(c, 'charged', 'charged') / atk).toBeCloseTo(2.3803, 6)
    expect(qHit(c, 'plunging_dmg', 'plunging') / atk).toBeCloseTo(1.1234, 6)
    expect(qHit(c, 'plunging_low', 'plunging') / atk).toBeCloseTo(2.2462, 6)
    expect(qHit(c, 'plunging_high', 'plunging') / atk).toBeCloseTo(2.8057, 6)
    expect(qHit(c, 'skill', 'skill') / atk).toBeCloseTo(1.3824, 6)
    expect(qHit(c, 'skill_capture', 'skill') / atk).toBeCloseTo(2.16, 6)
    expect(qHit(c, 'burst', 'burst') / atk).toBeCloseTo(3.5424, 6)
    const c3 = kitCalc([{ key: 'Qingping', constellation: 3 }])
    expect(qHit(c3, 'skill', 'skill') / memberAtk(c3)).toBeCloseTo(1.632, 6)
    expect(qHit(c3, 'skill_capture', 'skill') / memberAtk(c3)).toBeCloseTo(2.55, 6)
    expect(qHit(c3, 'burst', 'burst') / memberAtk(c3)).toBeCloseTo(3.5424, 6)
    const c5 = kitCalc([{ key: 'Qingping', constellation: 5 }])
    expect(qHit(c5, 'burst', 'burst') / memberAtk(c5)).toBeCloseTo(4.182, 6)
  })

  it('adds the Black Stone into the Capture base only, cast and dmg_ untouched', () => {
    const solo = [{ key: 'Qingping' }]
    const off = kitCalc(solo)
    const on = kitCalc(solo, [qCond('blackStone')])
    const atk = memberAtk(off)
    expect((qHit(on, 'skill_capture', 'skill') - qHit(off, 'skill_capture', 'skill')) / atk).toBeCloseTo(4.032, 6)
    expect(qHit(on, 'skill_capture', 'skill') / atk).toBeCloseTo(6.192, 6)
    expect(qHit(on, 'skill', 'skill') - qHit(off, 'skill', 'skill')).toBe(0)
    // MV/base of one hit, never a DMG Bonus bucket.
    expect(allDmg_(on, '0') - allDmg_(off, '0')).toBe(0)
    expect(qTaggedDmg_(on, 'skill_capture') - qTaggedDmg_(off, 'skill_capture')).toBe(0)
    // C3 Black Stone line is the Lv13 table value.
    const c3 = [{ key: 'Qingping', constellation: 3 }]
    expect((qHit(kitCalc(c3, [qCond('blackStone')]), 'skill_capture', 'skill') -
      qHit(kitCalc(c3), 'skill_capture', 'skill')) / memberAtk(kitCalc(c3))).toBeCloseTo(4.76, 6)
  })

  it('raises A4 Capture TO 444% ATK, Black Stone added after, nothing below A4', () => {
    const solo = [{ key: 'Qingping' }]
    const atk = memberAtk(kitCalc(solo))
    expect(qHit(kitCalc(solo), 'skill_capture', 'skill') / atk).toBeCloseTo(2.16, 6)
    // Exactly 4.44: replaced, not 2.16 + 4.44 = 6.60.
    expect(qHit(kitCalc(solo, [qCond('a4Capture')]), 'skill_capture', 'skill') / atk).toBeCloseTo(4.44, 6)
    expect(qHit(kitCalc(solo, [qCond('a4Capture'), qCond('blackStone')]), 'skill_capture', 'skill') / atk).toBeCloseTo(8.472, 6)
    // The cast hit is not the Capture A4 raises.
    expect(qHit(kitCalc(solo, [qCond('a4Capture')]), 'skill', 'skill') - qHit(kitCalc(solo), 'skill', 'skill')).toBe(0)
    const a3 = [{ key: 'Qingping', ascension: 3 }]
    expect(qHit(kitCalc(a3, [qCond('a4Capture')]), 'skill_capture', 'skill') / memberAtk(kitCalc(a3))).toBeCloseTo(2.16, 6)
  })

  it('caps each A1 type at 4 without Accord, 6 with Xiao, nothing below A1', () => {
    // Solo and with Amber Accord is off: 6 chosen stacks clamp to 4.
    for (const chars of [[{ key: 'Qingping' }], [{ key: 'Qingping' }, { key: 'Amber' }]]) {
      const on = kitCalc(chars, a1All(6))
      const off = kitCalc(chars)
      expect(allDmg_(on, '0') - allDmg_(off, '0')).toBeCloseTo(0.16, 6)
      expect(critRate_(on, '0') - critRate_(off, '0')).toBeCloseTo(0.16, 6)
      expect(enerRech_(on, '0') - enerRech_(off, '0')).toBeCloseTo(0.16, 6)
    }
    // Independent counts: one type moving does not move the others.
    const solo = [{ key: 'Qingping' }]
    const dmgOnly = kitCalc(solo, [qCond('a1DmgStacks', 2)])
    expect(allDmg_(dmgOnly, '0') - allDmg_(kitCalc(solo), '0')).toBeCloseTo(0.08, 6)
    expect(critRate_(dmgOnly, '0') - critRate_(kitCalc(solo), '0')).toBe(0)
    expect(enerRech_(dmgOnly, '0') - enerRech_(kitCalc(solo), '0')).toBe(0)
    // Xiao (Yang) turns Accord on: the same 6 stacks now count in full.
    const team = [{ key: 'Qingping' }, { key: 'Xiao' }]
    const on = kitCalc(team, a1All(6))
    const off = kitCalc(team)
    expect(allDmg_(on, '0') - allDmg_(off, '0')).toBeCloseTo(0.24, 6)
    expect(critRate_(on, '0') - critRate_(off, '0')).toBeCloseTo(0.24, 6)
    expect(enerRech_(on, '0') - enerRech_(off, '0')).toBeCloseTo(0.24, 6)
    // Accord raises the cap only: 9 chosen still clamp to 6, Xiao gets
    // nothing from A1 itself.
    const over = kitCalc(team, a1All(9))
    expect(allDmg_(over, '0') - allDmg_(off, '0')).toBeCloseTo(0.24, 6)
    expect(allDmg_(on, '1') - allDmg_(off, '1')).toBe(0)
    const a0 = [{ key: 'Qingping', ascension: 0 }]
    const a0On = kitCalc(a0, a1All(4))
    expect(allDmg_(a0On, '0') - allDmg_(kitCalc(a0), '0')).toBe(0)
    expect(critRate_(a0On, '0') - critRate_(kitCalc(a0), '0')).toBe(0)
    expect(enerRech_(a0On, '0') - enerRech_(kitCalc(a0), '0')).toBe(0)
  })

  it('shares 75% of current A1 with other Enlightened on Grand Accord, never self or Amber', () => {
    const team = [{ key: 'Qingping' }, { key: 'Xiao' }, { key: 'Amber' }]
    // Trigger off: Xiao gets nothing even with A1 up.
    const a1Only = kitCalc(team, a1All(4))
    const off = kitCalc(team)
    expect(allDmg_(a1Only, '1') - allDmg_(off, '1')).toBe(0)
    // 4 stacks: Qingping 0.16, Xiao 75% = 0.12 of every type, Amber 0.
    const grand4 = kitCalc(team, [...a1All(4), qCond('grandAccordActive')])
    for (const read of [allDmg_, critRate_, enerRech_]) {
      expect(read(grand4, '0') - read(off, '0')).toBeCloseTo(0.16, 6)
      expect(read(grand4, '1') - read(off, '1')).toBeCloseTo(0.12, 6)
      expect(read(grand4, '2') - read(off, '2')).toBe(0)
    }
    // 6 stacks under Accord: Qingping keeps 100% (0.24, not 175%), Xiao 0.18.
    const grand6 = kitCalc(team, [...a1All(6), qCond('grandAccordActive')])
    for (const read of [allDmg_, critRate_, enerRech_]) {
      expect(read(grand6, '0') - read(off, '0')).toBeCloseTo(0.24, 6)
      expect(read(grand6, '1') - read(off, '1')).toBeCloseTo(0.18, 6)
      expect(read(grand6, '2') - read(off, '2')).toBe(0)
    }
    // No grandAccordBase (Qingping + Amber, no Yang): trigger does nothing.
    const noBase = [{ key: 'Qingping' }, { key: 'Amber' }]
    const nbOn = kitCalc(noBase, [...a1All(4), qCond('grandAccordActive')])
    const nbA1 = kitCalc(noBase, a1All(4))
    for (const read of [allDmg_, critRate_, enerRech_]) {
      expect(read(nbOn, '0') - read(nbA1, '0')).toBe(0)
      expect(read(nbOn, '1') - read(nbA1, '1')).toBe(0)
    }
  })

  it('gives C1 Board 15s -> 21s and C2 all-DMG Bonus clamped at 3', () => {
    expect(qParam(kitCalc([{ key: 'Qingping' }]), 'skill_boardDuration')).toBe(15)
    expect(qParam(kitCalc([{ key: 'Qingping', constellation: 1 }]), 'skill_boardDuration')).toBe(21)
    expect(qParam(kitCalc([{ key: 'Qingping' }]), 'skill_cd')).toBe(15)
    expect(qParam(kitCalc([{ key: 'Qingping' }]), 'burst_cd')).toBe(18)
    expect(qParam(kitCalc([{ key: 'Qingping' }]), 'burst_enerCost')).toBe(60)
    expect(qParam(kitCalc([{ key: 'Qingping' }]), 'burst_whiteStones')).toBe(4)
    const c2 = [{ key: 'Qingping', constellation: 2 }]
    const off = kitCalc(c2)
    expect(qTaggedDmg_(kitCalc(c2, [qCond('c2Stacks', 1)]), 'skill_capture') - qTaggedDmg_(off, 'skill_capture')).toBeCloseTo(0.25, 6)
    const over = kitCalc(c2, [qCond('c2Stacks', 5)])
    expect(qTaggedDmg_(over, 'skill_capture') - qTaggedDmg_(off, 'skill_capture')).toBeCloseTo(0.75, 6)
    // All-DMG (raw limits no hit; Capture is only the trigger): the cast
    // hit and untagged dmg_ eat the same capped +75%.
    expect(qTaggedDmg_(over, 'skill') - qTaggedDmg_(off, 'skill')).toBeCloseTo(0.75, 6)
    expect(allDmg_(over, '0') - allDmg_(off, '0')).toBeCloseTo(0.75, 6)
    const c1 = [{ key: 'Qingping', constellation: 1 }]
    expect(qTaggedDmg_(kitCalc(c1, [qCond('c2Stacks', 3)]), 'skill_capture') -
      qTaggedDmg_(kitCalc(c1), 'skill_capture')).toBe(0)
  })

  it('makes C6 A1 6% per stack, Grand share included, nothing at C5', () => {
    const team = (constellation: number) => [{ key: 'Qingping', constellation }, { key: 'Xiao' }]
    const off6 = kitCalc(team(6))
    const on6 = kitCalc(team(6), [...a1All(6), qCond('grandAccordActive')])
    for (const read of [allDmg_, critRate_, enerRech_]) {
      expect(read(on6, '0') - read(off6, '0')).toBeCloseTo(0.36, 6)
      expect(read(on6, '1') - read(off6, '1')).toBeCloseTo(0.27, 6)
    }
    // C6 factor sits on the A1 nodes: solo cap 4 still applies, 4 x 6%.
    const solo6 = [{ key: 'Qingping', constellation: 6 }]
    expect(allDmg_(kitCalc(solo6, a1All(6)), '0') - allDmg_(kitCalc(solo6), '0')).toBeCloseTo(0.24, 6)
    const off5 = kitCalc(team(5))
    const on5 = kitCalc(team(5), [...a1All(6), qCond('grandAccordActive')])
    expect(allDmg_(on5, '0') - allDmg_(off5, '0')).toBeCloseTo(0.24, 6)
    expect(allDmg_(on5, '1') - allDmg_(off5, '1')).toBeCloseTo(0.18, 6)
  })
})
