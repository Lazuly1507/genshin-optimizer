import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { conditionalEntries, own, ownBuff, percent } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { beta7350Entry } from './data/common/conds'
import { charData, pandoContextEntries, teamData, weaponData, withMember } from './util'

const char = (key: string, constellation = 0) =>
  ({ key, level: 90, talent: { auto: 10, skill: 10, burst: 10 }, ascension: 6, constellation }) as ICharacter
const weapon = () => ({ key: 'FavoniusWarbow', level: 90, ascension: 6, refinement: 1, location: '', lock: false }) as IWeapon
function calc(chars: { key: string; constellation?: number }[], conds: [string, number, string, number | string][] = [], activeMemberIndex = 0, extra: unknown[] = []) {
  const members = chars.map((_, i) => `${i}` as '0' | '1' | '2' | '3')
  return genshinCalculatorWithEntries([
    ...teamData(members), ...pandoContextEntries({ memberKeys: members, activeMember: members[activeMemberIndex] }),
    ...chars.flatMap(({ key, constellation = 0 }, i) => withMember(`${i}` as '0' | '1' | '2' | '3', ...charData(char(key, constellation)), ...weaponData(weapon()))),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(), // beta 7.3.50 gate on; engine default 0 = official
    ...conds.map(([sheet, i, key, value]) => conditionalEntries(sheet as never, `${i}` as '0' | '1' | '2' | '3', null)(key, value)),
    ...(extra as never[]),
  ])
}
type Calc = ReturnType<typeof calc>
const tagged = (c: Calc, name: string, move: 'charged' | 'burst' = 'charged') =>
  c.withTag({ src: '0', dst: '0', name, move, ele: 'cryo', sheet: 'Ganyu' })
const base = (c: Calc, name: string) => tagged(c, name).compute(own.formula.base.cryo).val
const critDMG = (c: Calc, name: string, move: 'charged' | 'burst' = 'charged') =>
  tagged(c, name, move).compute(own.premod.critDMG_).val
const globalCritDMG = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.premod.critDMG_).val
const atk = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.final.atk).val
const baseAtk = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.base.atk).val

const allConds: [string, number, string, number][] = [
  ['Ganyu', 0, 'iceLotusNearby', 1],
  ['Ganyu', 0, 'codexConsumed', 1],
  ['Ganyu', 0, 'c2Discernment', 1],
  ['Ganyu', 0, 'c6FirstArrow', 1],
  ['Ganyu', 0, 'grandAccordActive', 1],
]

describe('Ganyu 7.3.50 Accord', () => {
  it('turns every Accord and Grand Accord effect off without a Yin teammate', () => {
    const team = [{ key: 'Ganyu', constellation: 6 }]
    const on = calc(team, allConds)
    const off = calc(team)
    expect(base(on, 'accord_bloom_single_cryo')).toBe(0)
    expect(base(on, 'accord_bloom_codex')).toBe(0)
    expect(base(on, 'charged_frostflakeBloom')).toBeCloseTo(base(off, 'charged_frostflakeBloom'), 6)
    expect(globalCritDMG(on) - globalCritDMG(off)).toBe(0)
    expect(critDMG(on, 'charged_frostflake') - critDMG(off, 'charged_frostflake')).toBe(0)
    expect(atk(on) - atk(off)).toBe(0)
  })

  it('applies the 300% Bloom only with one Cryo character and a nearby Ice Lotus', () => {
    // Ganyu (yang, the only Cryo) + Xianyun (yin) turns Accord on.
    const team = [{ key: 'Ganyu' }, { key: 'Xianyun' }]
    const on = calc(team, allConds)
    const off = calc(team)
    expect(base(on, 'accord_bloom_single_cryo') / base(on, 'charged_frostflakeBloom')).toBeCloseTo(3, 6)
    expect(base(on, 'accord_bloom_codex')).toBe(0)
    expect(base(off, 'accord_bloom_single_cryo')).toBe(0)
    expect(base(off, 'charged_frostflakeBloom')).toBeGreaterThan(0)
  })

  it('applies the extra 200% Codex Bloom only with at least two Cryo characters', () => {
    // Ganyu (yang) + Shenhe (yin, second Cryo) turns Accord on.
    const team = [{ key: 'Ganyu' }, { key: 'Shenhe' }]
    const on = calc(team, allConds)
    const off = calc(team)
    expect(base(on, 'accord_bloom_codex') / base(on, 'charged_frostflakeBloom')).toBeCloseTo(2, 6)
    expect(base(on, 'accord_bloom_single_cryo')).toBe(0)
    expect(base(off, 'accord_bloom_codex')).toBe(0)
  })

  it('gates C2 Discernment ATK on C2 and Accord', () => {
    const c2Team = [{ key: 'Ganyu', constellation: 2 }, { key: 'Xianyun' }]
    const c1Team = [{ key: 'Ganyu', constellation: 1 }, { key: 'Xianyun' }]
    const cond: [string, number, string, number][] = [['Ganyu', 0, 'c2Discernment', 1]]
    const c2 = calc(c2Team, cond)
    expect((atk(c2) - atk(calc(c2Team))) / baseAtk(c2)).toBeCloseTo(0.5, 6)
    expect(atk(calc(c1Team, cond)) - atk(calc(c1Team))).toBe(0)
    expect(atk(calc([{ key: 'Ganyu', constellation: 2 }], cond)) - atk(calc([{ key: 'Ganyu', constellation: 2 }]))).toBe(0)
  })

  it('scopes C6 Accord +60% CRIT DMG to the first Frostflake Arrow and its Bloom', () => {
    const cond: [string, number, string, number][] = [['Ganyu', 0, 'c6FirstArrow', 1]]
    const c6Team = [{ key: 'Ganyu', constellation: 6 }, { key: 'Xianyun' }]
    const c5Team = [{ key: 'Ganyu', constellation: 5 }, { key: 'Xianyun' }]
    const c6 = calc(c6Team, cond)
    const c6Base = calc(c6Team)
    expect(critDMG(c6, 'charged_frostflake') - critDMG(c6Base, 'charged_frostflake')).toBeCloseTo(0.6, 6)
    expect(critDMG(c6, 'charged_frostflakeBloom') - critDMG(c6Base, 'charged_frostflakeBloom')).toBeCloseTo(0.6, 6)
    expect(critDMG(c6, 'burst', 'burst') - critDMG(c6Base, 'burst', 'burst')).toBe(0)
    expect(critDMG(calc(c5Team, cond), 'charged_frostflake') - critDMG(calc(c5Team), 'charged_frostflake')).toBe(0)
    const solo = [{ key: 'Ganyu', constellation: 6 }]
    expect(critDMG(calc(solo, cond), 'charged_frostflake') - critDMG(calc(solo), 'charged_frostflake')).toBe(0)
  })

  it('applies Grand Accord +40% CRIT DMG globally and stacks it with C6 on the Bloom', () => {
    const team = [{ key: 'Ganyu', constellation: 6 }, { key: 'Xianyun' }, { key: 'Shenhe' }]
    const grand: [string, number, string, number][] = [['Ganyu', 0, 'grandAccordActive', 1]]
    const on = calc(team, grand)
    const off = calc(team)
    expect(globalCritDMG(on) - globalCritDMG(off)).toBeCloseTo(0.4, 6)
    expect(critDMG(on, 'burst', 'burst') - critDMG(off, 'burst', 'burst')).toBeCloseTo(0.4, 6)
    const both = calc(team, [...grand, ['Ganyu', 0, 'c6FirstArrow', 1]])
    expect(critDMG(both, 'charged_frostflakeBloom') - critDMG(off, 'charged_frostflakeBloom')).toBeCloseTo(1, 6)
    // grandAccordBase is accordActive plus at least two Enlightened
    // members, so a team with Accord always satisfies the base; the
    // missing-base case is a team with no Yin teammate at all.
    const missing = [{ key: 'Ganyu' }, { key: 'Amber' }]
    expect(globalCritDMG(calc(missing, grand)) - globalCritDMG(calc(missing))).toBe(0)
  })
})

const yTagged = (c: Calc, name: string, move: 'charged' | 'burst' | 'skill') =>
  c.withTag({ src: '0', dst: '0', name, move, ele: 'hydro', sheet: 'Yelan' })
const yBase = (c: Calc, name: string, move: 'charged' | 'burst' | 'skill' = 'burst') =>
  yTagged(c, name, move).compute(own.formula.base.hydro).val
const yCritDMG = (c: Calc, name: string, move: 'charged' | 'burst' | 'skill') =>
  yTagged(c, name, move).compute(own.premod.critDMG_).val
const yDmg_ = (c: Calc, name: string, move: 'charged' | 'burst' | 'skill') =>
  yTagged(c, name, move).compute(own.premod.dmg_).val
const memberDmg_ = (c: Calc, m: '0' | '1' | '2' | '3') =>
  c.withTag({ src: m, dst: m }).compute(own.premod.dmg_).val
const yHp = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.final.hp).val

describe('Yelan 7.3.50 Accord', () => {
  it('turns every Accord and Grand Accord effect off without a Yang teammate', () => {
    const solo = [{ key: 'Yelan', constellation: 6 }]
    const conds: [string, number, string, number][] = [
      ['Yelan', 0, 'a4Stacks', 9],
      ['Yelan', 0, 'c2AccordStacks', 10],
      ['Yelan', 0, 'breakthroughConsumed', 1],
      ['Yelan', 0, 'grandAccordActive', 1],
    ]
    const on = calc(solo, conds)
    const live = calc(solo, [['Yelan', 0, 'a4Stacks', 9]])
    // Live A4 ramp at 9 stacks stays 1% + 9 x 3.5% = 32.5%.
    expect(memberDmg_(on, '0')).toBeCloseTo(0.325, 6)
    expect(yBase(on, 'accord_exquisite_barb')).toBe(0)
    expect(yCritDMG(on, 'charged_barb', 'charged') - yCritDMG(live, 'charged_barb', 'charged')).toBe(0)
    expect(yDmg_(on, 'charged_barb', 'charged') - yDmg_(live, 'charged_barb', 'charged')).toBe(0)
    // Off-field share needs Accord too: Amber active, Yelan gets nothing.
    const noAccord = calc([{ key: 'Yelan' }, { key: 'Amber' }], [['Yelan', 0, 'a4Stacks', 9]], 1)
    expect(memberDmg_(noAccord, '1')).toBeCloseTo(0.325, 6)
    expect(memberDmg_(noAccord, '0')).toBe(0)
  })

  it('gives off-field characters 60% of A4 and keeps the active character at 100%', () => {
    // Yelan (yin) + Ganyu (yang) turns Accord on.
    const team = [{ key: 'Yelan' }, { key: 'Ganyu' }]
    const conds: [string, number, string, number][] = [['Yelan', 0, 'a4Stacks', 9]]
    const ganyuActive = calc(team, conds, 1)
    expect(memberDmg_(ganyuActive, '1')).toBeCloseTo(0.325, 6)
    expect(memberDmg_(ganyuActive, '0')).toBeCloseTo(0.195, 6)
    const yelanActive = calc(team, conds, 0)
    expect(memberDmg_(yelanActive, '0')).toBeCloseTo(0.325, 6)
    expect(memberDmg_(yelanActive, '1')).toBeCloseTo(0.195, 6)
  })

  it('fires the P4 Exquisite Breakthrough Barb at 8% Max HP only with Accord and consumption', () => {
    const team = [{ key: 'Yelan' }, { key: 'Ganyu' }]
    const on = calc(team, [['Yelan', 0, 'breakthroughConsumed', 1]])
    expect(yBase(on, 'accord_exquisite_barb') / yHp(on)).toBeCloseTo(0.08, 6)
    expect(yBase(calc(team), 'accord_exquisite_barb')).toBe(0)
  })

  it('raises the A4 bonus and cap together with C2 Accord stacks', () => {
    const a4 = (constellation: number, a4Stacks: number, c2Stacks: number, active = 0) =>
      calc(
        [{ key: 'Yelan', constellation }, { key: 'Ganyu' }],
        [
          ['Yelan', 0, 'a4Stacks', a4Stacks],
          ['Yelan', 0, 'c2AccordStacks', c2Stacks],
        ],
        active
      )
    expect(memberDmg_(a4(1, 9, 3), '0')).toBeCloseTo(0.325, 6)
    expect(memberDmg_(a4(2, 9, 3), '0')).toBeCloseTo(0.445, 6)
    // Full ramp plus 3 stacks passes the live 50% cap only because the
    // cap rose with the bonus; 10 stacks lands exactly on the 90% cap.
    expect(memberDmg_(a4(2, 14, 3), '0')).toBeCloseTo(0.62, 6)
    expect(memberDmg_(a4(2, 14, 10), '0')).toBeCloseTo(0.9, 6)
    // Stacks alone, with no dice ramp up, grant nothing.
    expect(memberDmg_(a4(2, 0, 10), '0')).toBe(0)
    // The off-field 60% share includes the C2 portion: 60% of 90%.
    expect(memberDmg_(a4(2, 14, 10, 1), '0')).toBeCloseTo(0.54, 6)
  })

  it('scopes C6 Accord +100% CRIT DMG to the two barbs', () => {
    const c6 = calc([{ key: 'Yelan', constellation: 6 }, { key: 'Ganyu' }])
    const c5 = calc([{ key: 'Yelan', constellation: 5 }, { key: 'Ganyu' }])
    expect(yCritDMG(c6, 'charged_barb', 'charged') - yCritDMG(c5, 'charged_barb', 'charged')).toBeCloseTo(1, 6)
    expect(yCritDMG(c6, 'accord_exquisite_barb', 'burst') - yCritDMG(c5, 'accord_exquisite_barb', 'burst')).toBeCloseTo(1, 6)
    expect(yCritDMG(c6, 'burst_throw', 'burst') - yCritDMG(c5, 'burst_throw', 'burst')).toBe(0)
    expect(yCritDMG(c6, 'skill', 'skill') - yCritDMG(c5, 'skill', 'skill')).toBe(0)
    const soloC6 = calc([{ key: 'Yelan', constellation: 6 }])
    const soloC5 = calc([{ key: 'Yelan', constellation: 5 }])
    expect(yCritDMG(soloC6, 'charged_barb', 'charged') - yCritDMG(soloC5, 'charged_barb', 'charged')).toBe(0)
  })

  it('applies Grand Accord +60% DMG Bonus to the two barbs only, alongside C6', () => {
    const team = [{ key: 'Yelan', constellation: 6 }, { key: 'Ganyu' }, { key: 'Xianyun' }]
    const grand: [string, number, string, number][] = [
      ['Yelan', 0, 'grandAccordActive', 1],
      ['Yelan', 0, 'breakthroughConsumed', 1],
    ]
    const on = calc(team, grand)
    const off = calc(team, [['Yelan', 0, 'breakthroughConsumed', 1]])
    expect(yDmg_(on, 'charged_barb', 'charged') - yDmg_(off, 'charged_barb', 'charged')).toBeCloseTo(0.6, 6)
    expect(yDmg_(on, 'accord_exquisite_barb', 'burst') - yDmg_(off, 'accord_exquisite_barb', 'burst')).toBeCloseTo(0.6, 6)
    expect(yDmg_(on, 'burst_throw', 'burst') - yDmg_(off, 'burst_throw', 'burst')).toBe(0)
    // Grand Accord does not displace the C6 barb CRIT DMG.
    const c5 = calc([{ key: 'Yelan', constellation: 5 }, { key: 'Ganyu' }, { key: 'Xianyun' }], grand)
    expect(yCritDMG(on, 'charged_barb', 'charged') - yCritDMG(c5, 'charged_barb', 'charged')).toBeCloseTo(1, 6)
    // Accord effects still work while Grand Accord is not active.
    expect(yBase(off, 'accord_exquisite_barb') / yHp(off)).toBeCloseTo(0.08, 6)
    // grandAccordBase is accordActive plus at least two Enlightened
    // members, and Yelan needs a Yang teammate for Accord, so a team
    // with Accord always satisfies the base; the missing-base case is
    // a team with no Yang teammate at all.
    const missing = [{ key: 'Yelan' }, { key: 'Amber' }]
    const missingOn = calc(missing, [['Yelan', 0, 'grandAccordActive', 1]])
    expect(yDmg_(missingOn, 'charged_barb', 'charged') - yDmg_(calc(missing), 'charged_barb', 'charged')).toBe(0)
  })
})

const kTagged = (c: Calc, name: string, move: 'normal' | 'charged' | 'plunging' | 'skill' | 'burst', ele = 'electro') =>
  c.withTag({ src: '0', dst: '0', name, move, ele, sheet: 'Keqing' })
const kBase = (c: Calc, name: string, move: 'normal' | 'charged' | 'plunging' | 'skill' | 'burst', ele = 'electro') =>
  kTagged(c, name, move, ele).compute(own.formula.base[ele as 'electro']).val
const moveDmg_ = (c: Calc, m: '0' | '1' | '2' | '3', move: 'normal' | 'charged' | 'skill' | 'burst') =>
  c.withTag({ src: m, dst: m, move }).compute(own.premod.dmg_).val

describe('Keqing 7.3.50 Accord', () => {
  const allK: [string, number, string, number][] = [
    ['Keqing', 0, 'thunderbranded', 1],
    ['Keqing', 0, 'c4MarkedHit', 1],
    ['Keqing', 0, 'grandAccordActive', 1],
  ]
  it('turns every Accord and Grand Accord effect off without a Yin teammate', () => {
    const solo = [{ key: 'Keqing', constellation: 6 }]
    const on = calc(solo, allK)
    const off = calc(solo)
    expect(kBase(on, 'accord_sublime_starslash', 'skill')).toBe(0)
    expect(moveDmg_(on, '0', 'skill') - moveDmg_(off, '0', 'skill')).toBe(0)
    expect(kBase(on, 'normal_0', 'normal', 'physical')).toBeCloseTo(kBase(off, 'normal_0', 'normal', 'physical'), 6)
    expect(kBase(on, 'skill_slash', 'skill')).toBeCloseTo(kBase(off, 'skill_slash', 'skill'), 6)
    expect(kBase(on, 'burst_final', 'burst')).toBeCloseTo(kBase(off, 'burst_final', 'burst'), 6)
  })

  it('fires the P4 Sublime Starslash at 280% ATK as Skill DMG only with Accord and Thunderbrand', () => {
    // Keqing (yang) + Yelan (yin) turns Accord on.
    const team = [{ key: 'Keqing', constellation: 1 }, { key: 'Yelan' }]
    const on = calc(team, [['Keqing', 0, 'thunderbranded', 1]])
    const off = calc(team)
    expect(kBase(on, 'accord_sublime_starslash', 'skill') / atk(on)).toBeCloseTo(2.8, 6)
    expect(kBase(off, 'accord_sublime_starslash', 'skill')).toBe(0)
    // The live C1 blink hit is a separate formula and does not move.
    expect(kBase(on, 'c1', 'skill')).toBeCloseTo(kBase(off, 'c1', 'skill'), 6)
    // Skill-scoped buffs reach it: C4 Accord adds 20% in the skill bucket.
    const c4 = calc([{ key: 'Keqing', constellation: 4 }, { key: 'Yelan' }], [
      ['Keqing', 0, 'thunderbranded', 1],
      ['Keqing', 0, 'c4MarkedHit', 1],
    ])
    const c4Off = calc([{ key: 'Keqing', constellation: 4 }, { key: 'Yelan' }], [['Keqing', 0, 'thunderbranded', 1]])
    expect(kTagged(c4, 'accord_sublime_starslash', 'skill').compute(own.premod.dmg_).val -
      kTagged(c4Off, 'accord_sublime_starslash', 'skill').compute(own.premod.dmg_).val).toBeCloseTo(0.2, 6)
  })

  it('gives C4 Accord +20% Skill/Burst DMG to all Enlightened members, plus Keqing-only +20% Normal/Charged', () => {
    const team = [{ key: 'Keqing', constellation: 4 }, { key: 'Yelan' }, { key: 'Amber' }]
    const cond: [string, number, string, number][] = [['Keqing', 0, 'c4MarkedHit', 1]]
    const on = calc(team, cond)
    const off = calc(team)
    for (const m of ['0', '1'] as const) {
      expect(moveDmg_(on, m, 'skill') - moveDmg_(off, m, 'skill')).toBeCloseTo(0.2, 6)
      expect(moveDmg_(on, m, 'burst') - moveDmg_(off, m, 'burst')).toBeCloseTo(0.2, 6)
    }
    // The same marked-hit window also carries the non-Accord C4 base
    // clause (6-2): Keqing's own Normal/Charged +20%, nobody else's.
    // Its no-Accord and beta-off cases are in accordBeta6.spec.ts.
    expect(moveDmg_(on, '0', 'normal') - moveDmg_(off, '0', 'normal')).toBeCloseTo(0.2, 6)
    expect(moveDmg_(on, '0', 'charged') - moveDmg_(off, '0', 'charged')).toBeCloseTo(0.2, 6)
    expect(moveDmg_(on, '1', 'normal') - moveDmg_(off, '1', 'normal')).toBe(0)
    expect(moveDmg_(on, '1', 'charged') - moveDmg_(off, '1', 'charged')).toBe(0)
    expect(moveDmg_(on, '2', 'skill') - moveDmg_(off, '2', 'skill')).toBe(0)
    const c3 = [{ key: 'Keqing', constellation: 3 }, { key: 'Yelan' }]
    expect(moveDmg_(calc(c3, cond), '1', 'skill') - moveDmg_(calc(c3), '1', 'skill')).toBe(0)
  })

  it('multiplies Normal/Charged by 115% and Skill/Burst by 125% under Grand Accord, not Plunging', () => {
    const team = [{ key: 'Keqing' }, { key: 'Yelan' }, { key: 'Xianyun' }]
    const on = calc(team, [
      ['Keqing', 0, 'grandAccordActive', 1],
      ['Keqing', 0, 'thunderbranded', 1],
    ])
    const off = calc(team, [['Keqing', 0, 'thunderbranded', 1]])
    expect(kBase(on, 'normal_0', 'normal', 'physical') / kBase(off, 'normal_0', 'normal', 'physical')).toBeCloseTo(1.15, 6)
    expect(kBase(on, 'charged_1', 'charged', 'physical') / kBase(off, 'charged_1', 'charged', 'physical')).toBeCloseTo(1.15, 6)
    expect(kBase(on, 'skill_slash', 'skill') / kBase(off, 'skill_slash', 'skill')).toBeCloseTo(1.25, 6)
    expect(kBase(on, 'burst_final', 'burst') / kBase(off, 'burst_final', 'burst')).toBeCloseTo(1.25, 6)
    expect(kBase(on, 'accord_sublime_starslash', 'skill') / kBase(off, 'accord_sublime_starslash', 'skill')).toBeCloseTo(1.25, 6)
    expect(kBase(on, 'plunging_dmg', 'plunging', 'physical')).toBeCloseTo(kBase(off, 'plunging_dmg', 'plunging', 'physical'), 6)
    // Accord effects still work while Grand Accord is not active.
    expect(kBase(off, 'accord_sublime_starslash', 'skill') / atk(off)).toBeCloseTo(2.8, 6)
    // grandAccordBase is accordActive plus at least two Enlightened
    // members, and Keqing needs a Yin teammate for Accord, so a team
    // with Accord always satisfies the base; the missing-base case is
    // a team with no Yin teammate at all.
    const missing = [{ key: 'Keqing' }, { key: 'Amber' }]
    const missingOn = calc(missing, [['Keqing', 0, 'grandAccordActive', 1]])
    expect(kBase(missingOn, 'skill_slash', 'skill')).toBeCloseTo(kBase(calc(missing), 'skill_slash', 'skill'), 6)
  })
})

const hTagged = (c: Calc, name: string, move: 'normal' | 'charged' | 'plunging' | 'skill' | 'burst') =>
  c.withTag({ src: '0', dst: '0', name, move, ele: 'pyro', sheet: 'HuTao' })
const hBase = (c: Calc, name: string, move: 'normal' | 'charged' | 'plunging' | 'skill' | 'burst') =>
  hTagged(c, name, move).compute(own.formula.base.pyro).val
const hHp = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.final.hp).val
const hCritRate = (c: Calc) => c.withTag({ src: '0', dst: '0' }).compute(own.premod.critRate_).val
const papilio: [string, number, string, number][] = [['HuTao', 0, 'GuideToAfterlifeVoyage', 1]]

describe('HuTao 7.3.50 Accord', () => {
  const allH: [string, number, string, number][] = [
    ...papilio,
    ['HuTao', 0, 'umbraStacks', 4],
    ['HuTao', 0, 'bloodBlossomHit', 1],
    ['HuTao', 0, 'ButterflysEmbrace', 1],
    ['HuTao', 0, 'grandAccordActive', 1],
  ]
  it('turns every Accord and Grand Accord effect off without a Yin teammate', () => {
    const solo = [{ key: 'HuTao', constellation: 6 }]
    const on = calc(solo, allH)
    const live = calc(solo, [...papilio, ['HuTao', 0, 'ButterflysEmbrace', 1]])
    expect(hBase(on, 'normal_0', 'normal')).toBeCloseTo(hBase(live, 'normal_0', 'normal'), 6)
    expect(hBase(on, 'charged', 'charged')).toBeCloseTo(hBase(live, 'charged', 'charged'), 6)
    expect(moveDmg_(on, '0', 'normal') - moveDmg_(live, '0', 'normal')).toBe(0)
    expect(globalCritDMG(on) - globalCritDMG(live)).toBe(0)
    // Live C6 +100% CRIT Rate still applies on its own.
    expect(hCritRate(on)).toBeGreaterThan(1)
  })

  it('multiplies Normal by 175% and Charged by 110% in Papilio under Accord only', () => {
    // HuTao (yang) + Yelan (yin) turns Accord on; C0 keeps C1/C2 flat out.
    const team = [{ key: 'HuTao' }, { key: 'Yelan' }]
    const on = calc(team, papilio)
    const solo = calc([{ key: 'HuTao' }], papilio)
    expect(hBase(on, 'normal_0', 'normal') / hBase(solo, 'normal_0', 'normal')).toBeCloseTo(1.75, 6)
    expect(hBase(on, 'charged', 'charged') / hBase(solo, 'charged', 'charged')).toBeCloseTo(1.1, 6)
    expect(hBase(on, 'plunging_dmg', 'plunging')).toBeCloseTo(hBase(solo, 'plunging_dmg', 'plunging'), 6)
    expect(hBase(on, 'skill', 'skill')).toBeCloseTo(hBase(solo, 'skill', 'skill'), 6)
    expect(hBase(on, 'burst', 'burst')).toBeCloseTo(hBase(solo, 'burst', 'burst'), 6)
    // No Papilio, no multiplier, even with Accord up.
    const noPapilio = calc(team)
    expect(hBase(noPapilio, 'normal_0', 'normal')).toBeCloseTo(hBase(calc([{ key: 'HuTao' }]), 'normal_0', 'normal'), 6)
  })

  it('applies Grand Accord +40% CRIT DMG globally', () => {
    const team = [{ key: 'HuTao' }, { key: 'Yelan' }, { key: 'Xianyun' }]
    const on = calc(team, [['HuTao', 0, 'grandAccordActive', 1]])
    const off = calc(team)
    expect(globalCritDMG(on) - globalCritDMG(off)).toBeCloseTo(0.4, 6)
    expect(hTagged(on, 'burst', 'burst').compute(own.premod.critDMG_).val -
      hTagged(off, 'burst', 'burst').compute(own.premod.critDMG_).val).toBeCloseTo(0.4, 6)
    // grandAccordBase is accordActive plus at least two Enlightened
    // members, and HuTao needs a Yin teammate for Accord, so a team with
    // Accord always satisfies the base; the missing-base case is a team
    // with no Yin teammate at all.
    const missing = [{ key: 'HuTao' }, { key: 'Amber' }]
    expect(globalCritDMG(calc(missing, [['HuTao', 0, 'grandAccordActive', 1]])) - globalCritDMG(calc(missing))).toBe(0)
  })

  it('gives C1 Accord +33% Normal/Charged DMG Bonus and Umbra flat DMG, 500% ATK at 4 stacks', () => {
    const team = [{ key: 'HuTao', constellation: 1 }, { key: 'Yelan' }]
    const on = calc(team, papilio)
    const off = calc(team)
    expect(moveDmg_(on, '0', 'normal') - moveDmg_(off, '0', 'normal')).toBeCloseTo(0.33, 6)
    expect(moveDmg_(on, '0', 'charged') - moveDmg_(off, '0', 'charged')).toBeCloseTo(0.33, 6)
    expect(moveDmg_(on, '0', 'skill') - moveDmg_(off, '0', 'skill')).toBe(0)
    const c0 = [{ key: 'HuTao' }, { key: 'Yelan' }]
    expect(moveDmg_(calc(c0, papilio), '0', 'normal') - moveDmg_(calc(c0), '0', 'normal')).toBe(0)
    const solo = [{ key: 'HuTao', constellation: 1 }]
    expect(moveDmg_(calc(solo, papilio), '0', 'normal') - moveDmg_(calc(solo), '0', 'normal')).toBe(0)
    const stacks = (n: number) => calc(team, [...papilio, ['HuTao', 0, 'umbraStacks', n]])
    // 30% ATK per stack; at least 4 stacks further adds 380% ATK, so
    // 4 stacks total 120% + 380% = 500% ATK, not a 380% replacement.
    expect((hBase(stacks(2), 'charged', 'charged') - hBase(stacks(0), 'charged', 'charged')) / atk(on)).toBeCloseTo(0.6, 6)
    expect((hBase(stacks(4), 'charged', 'charged') - hBase(stacks(0), 'charged', 'charged')) / atk(on)).toBeCloseTo(5, 6)
    expect(hBase(calc(solo, [...papilio, ['HuTao', 0, 'umbraStacks', 4]]), 'charged', 'charged'))
      .toBeCloseTo(hBase(calc(solo, papilio), 'charged', 'charged'), 6)
  })

  it('adds C2 Accord flat DMG at 3% / 3.33% Max HP without doubling live Blood Blossom', () => {
    const team = [{ key: 'HuTao', constellation: 2 }, { key: 'Yelan' }]
    const cond: [string, number, string, number][] = [['HuTao', 0, 'bloodBlossomHit', 1]]
    const on = calc(team, cond)
    const off = calc(team)
    expect((hBase(on, 'normal_0', 'normal') - hBase(off, 'normal_0', 'normal')) / hHp(on)).toBeCloseTo(0.03, 6)
    expect((hBase(on, 'charged', 'charged') - hBase(off, 'charged', 'charged')) / hHp(on)).toBeCloseTo(0.0333, 6)
    // The live C2 Blood Blossom skill dmgInc is a separate node.
    expect(hBase(on, 'skill', 'skill')).toBeCloseTo(hBase(off, 'skill', 'skill'), 6)
    const c1 = [{ key: 'HuTao', constellation: 1 }, { key: 'Yelan' }]
    expect(hBase(calc(c1, cond), 'normal_0', 'normal')).toBeCloseTo(hBase(calc(c1), 'normal_0', 'normal'), 6)
    const solo = [{ key: 'HuTao', constellation: 2 }]
    expect(hBase(calc(solo, cond), 'normal_0', 'normal')).toBeCloseTo(hBase(calc(solo), 'normal_0', 'normal'), 6)
  })

  it('converts C6 Accord CRIT Rate over 100% at 1.5% per 1%, clamped at 150%', () => {
    const cond: [string, number, string, number][] = [['HuTao', 0, 'ButterflysEmbrace', 1]]
    const team = [{ key: 'HuTao', constellation: 6 }, { key: 'Yelan' }]
    const withCrit = (chars: typeof team, bonus: number) =>
      calc(chars, cond, 0, [...withMember('0', ownBuff.premod.critRate_.add(percent(bonus)))])
    const plain = calc(team, cond)
    // Base 5% + live C6 100% = 105%, so the injected bonuses below land
    // on 100% / 150% / 200% / 250% total CRIT Rate.
    expect(hCritRate(plain)).toBeCloseTo(1.05, 6)
    const noOverflow = withCrit(team, -0.05)
    expect(hCritRate(noOverflow)).toBeCloseTo(1, 6)
    const mid = withCrit(team, 0.45)
    const cap = withCrit(team, 0.95)
    const over = withCrit(team, 1.45)
    expect(globalCritDMG(mid) - globalCritDMG(noOverflow)).toBeCloseTo(0.75, 6)
    expect(globalCritDMG(cap) - globalCritDMG(noOverflow)).toBeCloseTo(1.5, 6)
    expect(globalCritDMG(over) - globalCritDMG(noOverflow)).toBeCloseTo(1.5, 6)
    const c5 = [{ key: 'HuTao', constellation: 5 }, { key: 'Yelan' }]
    expect(globalCritDMG(withCrit(c5, 1.45)) - globalCritDMG(calc(c5, cond))).toBe(0)
    const solo = [{ key: 'HuTao', constellation: 6 }]
    expect(globalCritDMG(withCrit(solo as typeof team, 0.95)) - globalCritDMG(calc(solo, cond))).toBe(0)
  })
})

