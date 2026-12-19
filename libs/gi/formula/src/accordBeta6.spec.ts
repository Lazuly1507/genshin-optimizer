import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { accordActive, grandAccordBase } from './data/char/util'
import { beta7350, beta7350Entry } from './data/common/conds'
import { conditionalEntries, enemyDebuff, own, ownBuff } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { artifactsData, charData, pandoContextEntries, teamData, weaponData, withMember } from './util'

// Phase 6-1 oracle: the global static.beta7350 gate plus the wrong-node
// fixes for Xiao, Yanfei, Shenhe, Ganyu, Yelan and HuTao. beta = 0 (the
// engine default, no entry injected) must restore official 7.3.0 exactly;
// beta = 1 must give the raw CHS 7.3.50 numbers. Every expected value is
// computed by hand from the raw text, not copied from the code output.
// baseMulti convention (data/char/util.ts dmg()): prod(final stat, talent
// multiplier, baseMulti) - a direct multiplier on the talent base, absent
// = 1, percent(x) only tags. So 原本150%/120%/240% are 1.5/1.2/2.4, never
// 1 + that.

type Member = '0' | '1' | '2' | '3'
type CharSpec = { key: string; constellation?: number; ascension?: number }
type Cond = [string, number, string, number]

const char = ({ key, constellation = 0, ascension = 6 }: CharSpec) =>
  ({ key, level: 90, talent: { auto: 10, skill: 10, burst: 10 }, ascension, constellation }) as ICharacter
const weapon = () =>
  ({ key: 'FavoniusWarbow', level: 90, ascension: 6, refinement: 1, location: '', lock: false }) as IWeapon

function calc(beta: boolean, chars: CharSpec[], conds: Cond[] = [], activeMemberIndex = 0) {
  const members = chars.map((_, i) => `${i}` as Member)
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({ memberKeys: members, activeMember: members[activeMemberIndex] }),
    ...chars.flatMap((c, i) =>
      withMember(`${i}` as Member, ...charData(char(c)), ...weaponData(weapon()))
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    // Official runs inject nothing at all: the engine default must be 0.
    ...(beta ? [beta7350Entry()] : []),
    ...conds.map(([sheet, i, key, value]) =>
      conditionalEntries(sheet as never, `${i}` as Member, null)(key, value)
    ),
  ])
}
type Calc = ReturnType<typeof calc>

const tagged = (c: Calc, m: Member = '0') => c.withTag({ src: m, dst: m })
const base = (c: Calc, m: Member, name: string, move: string, ele: string, sheet: string) =>
  c.withTag({ src: m, dst: m, name, move, ele, sheet } as never)
    .compute(own.formula.base[ele as 'anemo']).val as number
// Final damage through the listing read, the same path the UI/optimizer
// use; genshinCalculatorWithEntries itself runs compileTagMapValues
// (the const-fold compile), so every calc here also proves the static
// src:null/dst:null entry survives compilation.
const finalDmg = (c: Calc, m: Member, name: string, sheet: string) => {
  const t = tagged(c, m)
  const read = t.listFormulas(own.listing.formulas)
    .find((x) => x.tag.name === name && x.tag.sheet === sheet)!
  return t.compute(read).val as number
}
const atk = (c: Calc, m: Member = '0') => tagged(c, m).compute(own.final.atk).val as number
const premod = (c: Calc, m: Member, read: never) => tagged(c, m).compute(read).val as number

describe('static.beta7350 gate', () => {
  it('defaults to official, reads through the static null tag, and gates Accord/Grand', () => {
    const team = [{ key: 'Xiao' }, { key: 'Xianyun' }] // Yang + Yin
    const off = calc(false, team)
    const on = calc(true, team)
    expect(off.compute(beta7350.ifOn(1, 0)).val).toBe(0)
    expect(on.compute(beta7350.ifOn(1, 0)).val).toBe(1)
    // Both factions present, every tick could be on: beta off is official.
    expect(off.compute(accordActive).val).toBe(0)
    expect(off.compute(grandAccordBase).val).toBe(0)
    expect(on.compute(accordActive).val).toBe(1)
    expect(on.compute(grandAccordBase).val).toBe(1)
  })
})

describe('Xiao 6-1 fixes', () => {
  it('A4 skill is exactly 1.5x base and final damage, no Accord needed, asc4 gated', () => {
    // Solo Xiao: Accord cannot be on, proving the Accord gate is gone.
    const off = calc(false, [{ key: 'Xiao' }])
    const on = calc(true, [{ key: 'Xiao' }])
    const b = (c: Calc) => base(c, '0', 'skill', 'skill', 'anemo', 'Xiao')
    // Skill Lv10 = 455.04% ATK official, 682.56% beta.
    expect(b(off) / atk(off)).toBeCloseTo(4.5504, 6)
    expect(b(on) / atk(on)).toBeCloseTo(6.8256, 6)
    expect(b(on) / b(off)).toBeCloseTo(1.5, 9)
    expect(finalDmg(on, '0', 'skill', 'Xiao') / finalDmg(off, '0', 'skill', 'Xiao')).toBeCloseTo(1.5, 9)
    const asc3On = calc(true, [{ key: 'Xiao', ascension: 3 }])
    const asc3Off = calc(false, [{ key: 'Xiao', ascension: 3 }])
    expect(b(asc3On) / b(asc3Off)).toBeCloseTo(1, 9)
  })

  it('Accord ground impact is exactly 1.2x for Xiao only, mid-air untouched', () => {
    const team = [{ key: 'Xiao' }, { key: 'Xianyun' }]
    const conds: Cond[] = [['Xiao', 0, 'inBurst', 1]]
    const off = calc(false, team, conds)
    const on = calc(true, team, conds)
    for (const name of ['plunging_low_anemo', 'plunging_high_anemo']) {
      const b = (c: Calc) => base(c, '0', name, 'plunging', 'anemo', 'Xiao')
      expect(b(on) / b(off)).toBeCloseTo(1.2, 9)
      expect(finalDmg(on, '0', name, 'Xiao') / finalDmg(off, '0', name, 'Xiao')).toBeCloseTo(1.2, 9)
    }
    // Lv10 low impact 323.4591% -> 388.15092% ATK.
    expect(base(on, '0', 'plunging_low_anemo', 'plunging', 'anemo', 'Xiao') / atk(on)).toBeCloseTo(3.8815092, 6)
    const mid = (c: Calc) => base(c, '0', 'plunging_dmg_anemo', 'plunging', 'anemo', 'Xiao')
    expect(mid(on) / mid(off)).toBeCloseTo(1, 9)
    // No teamBuff leak: Xianyun's own plunge is unchanged.
    const hers = (c: Calc) => finalDmg(c, '1', 'plunging_low', 'Xianyun')
    expect(hers(on) / hers(off)).toBeCloseTo(1, 9)
    // Accord is still required.
    const solo = calc(true, [{ key: 'Xiao' }], conds)
    const soloOff = calc(false, [{ key: 'Xiao' }], conds)
    const b = (c: Calc) => base(c, '0', 'plunging_low_anemo', 'plunging', 'anemo', 'Xiao')
    expect(b(solo) / b(soloOff)).toBeCloseTo(1, 9)
  })

  it('Feathered Fight consumes 1 stack below C6 and is replaced by n x 180% at C6', () => {
    const feather = (beta: boolean, constellation: number, n: number) =>
      calc(beta, [{ key: 'Xiao', constellation }, { key: 'Xianyun' }], [['Xiao', 0, 'accordFeatheredFight', n]])
    const f = (c: Calc, name: string) => base(c, '0', name, 'plunging', 'anemo', 'Xiao') / atk(c)
    for (const n of [1, 2, 3]) {
      expect(f(feather(true, 0, n), 'accord_feathered_fight')).toBeCloseTo(4.5, 9)
      expect(f(feather(true, 0, n), 'accord_c6_feathered_fight')).toBe(0)
    }
    expect(f(feather(true, 0, 0), 'accord_feathered_fight')).toBe(0)
    // C6 n=3: 540% total, and the 450% formula is off - never 450+540.
    expect(f(feather(true, 6, 3), 'accord_feathered_fight')).toBe(0)
    expect(f(feather(true, 6, 3), 'accord_c6_feathered_fight')).toBeCloseTo(5.4, 9)
    expect(f(feather(true, 6, 1), 'accord_c6_feathered_fight')).toBeCloseTo(1.8, 9)
    expect(f(feather(false, 6, 3), 'accord_c6_feathered_fight')).toBe(0)
    expect(f(feather(false, 0, 3), 'accord_feathered_fight')).toBe(0)
  })

  it('C2 CRIT DMG is a beta delta and does not leak into official', () => {
    const crit = (c: Calc) => premod(c, '0', own.premod.critDMG_ as never)
    const conds: Cond[] = [['Xiao', 0, 'c2DamageTaken', 3]]
    expect(crit(calc(true, [{ key: 'Xiao', constellation: 2 }], conds)) -
      crit(calc(false, [{ key: 'Xiao', constellation: 2 }], conds))).toBeCloseTo(0.75, 9)
    expect(crit(calc(true, [{ key: 'Xiao', constellation: 1 }], conds)) -
      crit(calc(false, [{ key: 'Xiao', constellation: 1 }], conds))).toBe(0)
  })
})

describe('Yanfei 6-1 fixes', () => {
  it('Accord charged is exactly 2.4x base and final damage; the A4 extra hit is not', () => {
    const team = [{ key: 'Yanfei' }, { key: 'Xianyun' }]
    const off = calc(false, team)
    const on = calc(true, team)
    const b = (c: Calc, name: string) => base(c, '0', name, 'charged', 'pyro', 'Yanfei')
    // charged_3 Lv10 244.6912% -> 587.2589% ATK.
    expect(b(off, 'charged_3') / atk(off)).toBeCloseTo(2.446912, 6)
    expect(b(on, 'charged_3') / atk(on)).toBeCloseTo(5.872589, 5)
    expect(b(on, 'charged_3') / b(off, 'charged_3')).toBeCloseTo(2.4, 9)
    expect(finalDmg(on, '0', 'charged_3', 'Yanfei') / finalDmg(off, '0', 'charged_3', 'Yanfei')).toBeCloseTo(2.4, 9)
    expect(b(on, 'a4') / b(off, 'a4')).toBeCloseTo(1, 9)
    const solo = calc(true, [{ key: 'Yanfei' }])
    const soloOff = calc(false, [{ key: 'Yanfei' }])
    expect(b(solo, 'charged_3') / b(soloOff, 'charged_3')).toBeCloseTo(1, 9)
  })

  it('C6 seal CRIT Rate works solo under beta and is 0 in official', () => {
    const cr = (c: Calc) => premod(c, '0', own.premod.critRate_.charged as never)
    const conds: Cond[] = [['Yanfei', 0, 'accordSealsConsumed', 4]]
    const c6 = [{ key: 'Yanfei', constellation: 6 }]
    expect(cr(calc(true, c6, conds)) - cr(calc(true, c6))).toBeCloseTo(0.2, 9)
    expect(cr(calc(false, c6, conds)) - cr(calc(false, c6))).toBe(0)
  })
})

describe('Shenhe A4 6-1', () => {
  const moves = ['normal', 'charged', 'plunging', 'skill', 'burst'] as const
  const team = [{ key: 'Shenhe' }, { key: 'Amber' }]
  const delta = (beta: boolean, conds: Cond[], m: Member = '1') => {
    const on = calc(beta, team, conds)
    const off = calc(beta, team)
    return moves.map((move) =>
      premod(on, m, own.premod.dmg_[move] as never) - premod(off, m, own.premod.dmg_[move] as never))
  }
  it('official splits press/hold; beta gives all five moves either way', () => {
    const press: Cond[] = [['Shenhe', 0, 'asc4', 1]]
    const hold: Cond[] = [['Shenhe', 0, 'asc4Hold', 1]]
    const close = (got: number[], want: number[]) =>
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9))
    close(delta(false, press), [0, 0, 0, 0.15, 0.15])
    close(delta(false, hold), [0.15, 0.15, 0.15, 0, 0])
    close(delta(true, press), [0.15, 0.15, 0.15, 0.15, 0.15])
    close(delta(true, hold), [0.15, 0.15, 0.15, 0.15, 0.15])
    // BETA ASSUMPTION in Shenhe.ts: both ticks on is still 15%, never 30%.
    close(delta(true, [...press, ...hold]), [0.15, 0.15, 0.15, 0.15, 0.15])
    close(delta(true, press, '0'), [0.15, 0.15, 0.15, 0.15, 0.15])
  })
})

describe('Ganyu A4/C4 6-1', () => {
  // Amber active, Ganyu off-field, Barbara off-field non-Enlightened,
  // Shenhe off-field Enlightened. No dmg_ ascension bonus in this team.
  const team = [{ key: 'Amber' }, { key: 'Ganyu' }, { key: 'Barbara' }, { key: 'Shenhe' }]
  const cryo = (c: Calc, m: Member) => premod(c, m, own.premod.dmg_.cryo as never)
  it('beta field Cryo reaches off-field members; official only the active one', () => {
    const conds: Cond[] = [['Ganyu', 1, 'A4', 1]]
    const on = calc(true, team, conds)
    const off = calc(false, team, conds)
    expect(cryo(on, '0')).toBeCloseTo(0.2, 9)
    expect(cryo(on, '2')).toBeCloseTo(0.2, 9) // off-field, not Enlightened
    expect(cryo(on, '1')).toBeCloseTo(0.4, 9) // field + permanent Enlightened
    expect(cryo(on, '3')).toBeCloseTo(0.4, 9)
    expect(cryo(off, '0')).toBeCloseTo(0.2, 9)
    expect(cryo(off, '1')).toBe(0)
    expect(cryo(off, '2')).toBe(0)
    expect(cryo(off, '3')).toBe(0)
  })
  it('beta permanent +20% Elemental DMG for Enlightened only, no field, no Physical', () => {
    const on = calc(true, team)
    const off = calc(false, team)
    const eles = ['anemo', 'geo', 'electro', 'hydro', 'pyro', 'cryo', 'dendro'] as const
    for (const ele of eles) {
      expect(premod(on, '1', own.premod.dmg_[ele] as never)).toBeCloseTo(0.2, 9)
      expect(premod(on, '3', own.premod.dmg_[ele] as never)).toBeCloseTo(0.2, 9)
      expect(premod(on, '0', own.premod.dmg_[ele] as never)).toBe(0)
      expect(premod(on, '2', own.premod.dmg_[ele] as never)).toBe(0)
      expect(premod(off, '1', own.premod.dmg_[ele] as never)).toBe(0)
    }
    expect(premod(on, '1', own.premod.dmg_.physical as never)).toBe(0)
    // Solo Ganyu still receives it: no Accord, no tick.
    expect(premod(calc(true, [{ key: 'Ganyu' }]), '0', own.premod.dmg_.pyro as never)).toBeCloseTo(0.2, 9)
  })
  it('C4 ramp is 5/20/35/50/50 beta, 5% per stack official', () => {
    const dmg = (beta: boolean, stacks: number, constellation = 4) => {
      const chars = [{ key: 'Ganyu', constellation }, { key: 'Amber' }]
      const c = calc(beta, chars, [['Ganyu', 0, 'C4', stacks]])
      const zero = calc(beta, chars)
      return premod(c, '1', own.premod.dmg_ as never) - premod(zero, '1', own.premod.dmg_ as never)
    }
    ;[0, 0.05, 0.2, 0.35, 0.5, 0.5].forEach((want, n) => expect(dmg(true, n)).toBeCloseTo(want, 9))
    ;[0, 0.05, 0.1, 0.15, 0.2, 0.25].forEach((want, n) => expect(dmg(false, n)).toBeCloseTo(want, 9))
    expect(dmg(true, 5, 3)).toBe(0)
    expect(dmg(false, 5, 3)).toBe(0)
  })
})

describe('Yelan C4 / HuTao A4 6-1', () => {
  it('Yelan C4 is 15% per mark capped 60% beta, 10%/40% official, whole team', () => {
    const hp = (beta: boolean, stacks: number, m: Member, constellation = 4) => {
      const chars = [{ key: 'Yelan', constellation }, { key: 'Amber' }]
      const c = calc(beta, chars, [['Yelan', 0, 'c4Stacks', stacks]])
      const zero = calc(beta, chars)
      return premod(c, m, own.premod.hp_ as never) - premod(zero, m, own.premod.hp_ as never)
    }
    expect(hp(true, 1, '0')).toBeCloseTo(0.15, 9)
    expect(hp(true, 4, '0')).toBeCloseTo(0.6, 9)
    expect(hp(true, 4, '1')).toBeCloseTo(0.6, 9)
    expect(hp(false, 1, '0')).toBeCloseTo(0.1, 9)
    expect(hp(false, 4, '0')).toBeCloseTo(0.4, 9)
    expect(hp(false, 4, '1')).toBeCloseTo(0.4, 9)
    expect(hp(true, 4, '0', 3)).toBe(0)
    expect(hp(false, 4, '0', 3)).toBe(0)
  })
  it('HuTao SanguineRouge list keeps 1 = low: 44/33 beta, 33/0 official', () => {
    const pyro = (beta: boolean, value: number, ascension = 6) => {
      const chars = [{ key: 'HuTao', ascension }]
      const c = calc(beta, chars, [['HuTao', 0, 'SanguineRouge', value]])
      const zero = calc(beta, chars)
      return premod(c, '0', own.premod.dmg_.pyro as never) - premod(zero, '0', own.premod.dmg_.pyro as never)
    }
    expect(pyro(true, 1)).toBeCloseTo(0.44, 9) // old bool save value 1
    expect(pyro(true, 2)).toBeCloseTo(0.33, 9)
    expect(pyro(true, 0)).toBe(0)
    expect(pyro(false, 1)).toBeCloseTo(0.33, 9)
    expect(pyro(false, 2)).toBe(0) // mid does not exist in official
    expect(pyro(true, 1, 3)).toBe(0)
  })
})

// ---------------------------------------------------------------------
// Phase 6-2 oracle: the missing non-Accord 7.3.50 nodes for Ganyu,
// Yelan, Keqing, HuTao, Shenhe, Zhongli and Xianyun, plus the two beta
// polearms on Pando. Same rules as 6-1 above: every expected value is
// computed by hand from the raw CHS text/tables, beta = 0 (nothing
// injected) must restore official exactly for every character node,
// and DMG Bonus deltas are tick-on minus tick-off within the same beta
// state (Ganyu's beta A4 permanent +20% Elemental DMG would otherwise
// pollute a beta-on minus beta-off diff). The polearms are pure-beta
// entities, so they are deliberately run with the gate OFF.

type Move = 'normal' | 'charged' | 'plunging' | 'skill' | 'burst'
// Move-tagged read, so the bare bucket aggregates the move-scoped nodes
// (the moveDmg_ precedent in accordBeta4C.spec.ts).
const moveRead = (c: Calc, m: Member, move: Move, read: never) =>
  c.withTag({ src: m, dst: m, move }).compute(read).val as number
const moveDmg_ = (c: Calc, m: Member, move: Move) =>
  moveRead(c, m, move, own.premod.dmg_ as never)
// Formula-local DMG Bonus: the name tag picks up the ownBuff nodes
// registered inside that dmg() call and no other formula's.
const formulaDmg_ = (c: Calc, m: Member, name: string, move: string, ele: string, sheet: string) =>
  c.withTag({ src: m, dst: m, name, move, ele, sheet } as never)
    .compute(own.premod.dmg_).val as number
const eleMas = (c: Calc, m: Member = '0') => premod(c, m, own.premod.eleMas as never)
const critRate = (c: Calc, m: Member = '0') => premod(c, m, own.premod.critRate_ as never)
const finalHp = (c: Calc, m: Member = '0') => tagged(c, m).compute(own.final.hp).val as number

// calc() above with the knobs 6-2 needs: talent level (Ganyu giant
// icicle table ends), equipped weapon/refinement, empty artifacts and
// a flat premod HP injection (Jiegui at an exact Max HP). Everything
// else - team/context entries, enemy, crit mode, beta entry only when
// on - is identical to calc().
type ExSpec = CharSpec & { talent?: number; weaponKey?: string; refinement?: number; hpAdd?: number }
function calcEx(beta: boolean, chars: ExSpec[], conds: Cond[] = [], activeMemberIndex = 0) {
  const members = chars.map((_, i) => `${i}` as Member)
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({ memberKeys: members, activeMember: members[activeMemberIndex] }),
    ...chars.flatMap((c, i) =>
      withMember(
        `${i}` as Member,
        ...charData({
          key: c.key, level: 90, ascension: c.ascension ?? 6,
          constellation: c.constellation ?? 0,
          talent: { auto: c.talent ?? 10, skill: c.talent ?? 10, burst: c.talent ?? 10 },
        } as ICharacter),
        ...weaponData({
          key: c.weaponKey ?? 'FavoniusWarbow', level: 90, ascension: 6,
          refinement: c.refinement ?? 1, location: '', lock: false,
        } as IWeapon),
        ...artifactsData([]),
        ...(c.hpAdd === undefined ? [] : [ownBuff.premod.hp.add(c.hpAdd)])
      )
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    ...(beta ? [beta7350Entry()] : []),
    ...conds.map(([sheet, i, key, value]) =>
      conditionalEntries(sheet as never, `${i}` as Member, null)(key, value)
    ),
  ])
}

describe('Ganyu 6-2 burst/C1', () => {
  const giant = (c: Calc) => base(c, '0', 'burst_giant_icicle', 'burst', 'cryo', 'Ganyu')
  it('giant icicle replaces the icicle only as the sole Cryo, CHS table verbatim', () => {
    // 巨大冰棱伤害: Lv1 421.6%, Lv10 758.88%, Lv13 895.9%, Lv15 1001.3% ATK.
    const soloCryo = calc(true, [{ key: 'Ganyu' }, { key: 'Amber' }])
    expect(giant(soloCryo) / atk(soloCryo)).toBeCloseTo(7.5888, 9)
    expect(giant(calc(false, [{ key: 'Ganyu' }, { key: 'Amber' }]))).toBe(0)
    // Two Cryo: the ordinary icicle branch, never the giant one.
    expect(giant(calc(true, [{ key: 'Ganyu' }, { key: 'Kaeya' }]))).toBe(0)
    // C3 raises Burst 10 -> 13.
    const c3 = calc(true, [{ key: 'Ganyu', constellation: 3 }, { key: 'Amber' }])
    expect(giant(c3) / atk(c3)).toBeCloseTo(8.959, 9)
    for (const [talent, want] of [[1, 4.216], [15, 10.013]] as const) {
      const c = calcEx(true, [{ key: 'Ganyu', talent }, { key: 'Amber' }])
      expect(giant(c) / atk(c)).toBeCloseTo(want, 9)
      expect(giant(calcEx(false, [{ key: 'Ganyu', talent }, { key: 'Amber' }]))).toBe(0)
    }
  })

  it('two-Cryo burst ramp is stacks x table DMG Bonus on the icicle only', () => {
    // 冰棱提升伤害 Lv10 = 10% per 3s tick; 1/3/5 stacks = 10/30/50%.
    const team = [{ key: 'Ganyu' }, { key: 'Kaeya' }]
    const dmg = (beta: boolean, chars: CharSpec[], stacks: number) => {
      const c = calc(beta, chars, [['Ganyu', 0, 'burstRampStacks', stacks]])
      const zero = calc(beta, chars)
      return formulaDmg_(c, '0', 'burst', 'burst', 'cryo', 'Ganyu') -
        formulaDmg_(zero, '0', 'burst', 'burst', 'cryo', 'Ganyu')
    }
    expect(dmg(true, team, 1)).toBeCloseTo(0.1, 9)
    expect(dmg(true, team, 3)).toBeCloseTo(0.3, 9)
    expect(dmg(true, team, 5)).toBeCloseTo(0.5, 9)
    expect(dmg(false, team, 5)).toBe(0)
    // Sole Cryo takes the giant-icicle branch; the ramp never applies.
    expect(dmg(true, [{ key: 'Ganyu' }, { key: 'Amber' }], 5)).toBe(0)
    expect(dmg(true, [{ key: 'Ganyu' }], 5)).toBe(0)
  })

  it('C1 enemy-in-field is +60% DMG Bonus on the Bloom, not the arrow', () => {
    const cond: Cond[] = [['Ganyu', 0, 'c1EnemyInBurstField', 1]]
    const dmg = (beta: boolean, constellation: number, name: string) => {
      const chars = [{ key: 'Ganyu', constellation }, { key: 'Amber' }]
      return formulaDmg_(calc(beta, chars, cond), '0', name, 'charged', 'cryo', 'Ganyu') -
        formulaDmg_(calc(beta, chars), '0', name, 'charged', 'cryo', 'Ganyu')
    }
    expect(dmg(true, 1, 'charged_frostflakeBloom')).toBeCloseTo(0.6, 9)
    expect(dmg(true, 1, 'charged_frostflake')).toBe(0)
    expect(dmg(false, 1, 'charged_frostflakeBloom')).toBe(0)
    expect(dmg(true, 0, 'charged_frostflakeBloom')).toBe(0)
  })
})

describe('Yelan C1 / Keqing 6-2', () => {
  it('Yelan C1 skill hit is flat +80 EM for the whole party', () => {
    const cond: Cond[] = [['Yelan', 0, 'c1AfterSkillHit', 1]]
    const delta = (beta: boolean, constellation: number, m: Member) => {
      const chars = [{ key: 'Yelan', constellation }, { key: 'Amber' }]
      return eleMas(calc(beta, chars, cond), m) - eleMas(calc(beta, chars), m)
    }
    expect(delta(true, 1, '0')).toBeCloseTo(80, 9)
    expect(delta(true, 1, '1')).toBeCloseTo(80, 9)
    expect(delta(false, 1, '0')).toBe(0)
    expect(delta(false, 1, '1')).toBe(0)
    expect(delta(true, 0, '0')).toBe(0)
    expect(delta(true, 0, '1')).toBe(0)
  })

  it('Keqing A4 +80 EM rides the afterBurst tick, Keqing only; C1 +15% Electro solo', () => {
    const team = [{ key: 'Keqing' }, { key: 'Amber' }]
    const cond: Cond[] = [['Keqing', 0, 'afterBurst', 1]]
    const em = (beta: boolean, m: Member) =>
      eleMas(calc(beta, team, cond), m) - eleMas(calc(beta, team), m)
    expect(em(true, '0')).toBeCloseTo(80, 9)
    expect(em(true, '1')).toBe(0)
    expect(em(false, '0')).toBe(0)
    // Official half of the same sentence still runs either way: +15% CR.
    for (const beta of [true, false])
      expect(critRate(calc(beta, team, cond)) - critRate(calc(beta, team))).toBeCloseTo(0.15, 9)
    // C1 Thunderbrand buff needs no Accord: solo Keqing, Electro only.
    const tick: Cond[] = [['Keqing', 0, 'c1ThunderbrandBuff', 1]]
    const ele = (beta: boolean, constellation: number, e: 'electro' | 'physical') => {
      const chars = [{ key: 'Keqing', constellation }]
      return premod(calc(beta, chars, tick), '0', own.premod.dmg_[e] as never) -
        premod(calc(beta, chars), '0', own.premod.dmg_[e] as never)
    }
    expect(ele(true, 1, 'electro')).toBeCloseTo(0.15, 9)
    expect(ele(true, 1, 'physical')).toBe(0)
    expect(ele(false, 1, 'electro')).toBe(0)
    expect(ele(true, 0, 'electro')).toBe(0)
  })

  it('Keqing C4 base clause is Keqing-only +20% Normal/Charged, no Accord needed', () => {
    // Amber is not Enlightened, so Accord is off and the Accord
    // Skill/Burst half (accordBeta4C) must stay 0 here.
    const team = [{ key: 'Keqing', constellation: 4 }, { key: 'Amber' }]
    const cond: Cond[] = [['Keqing', 0, 'c4MarkedHit', 1]]
    const delta = (beta: boolean, m: Member, move: Move) =>
      moveDmg_(calc(beta, team, cond), m, move) - moveDmg_(calc(beta, team), m, move)
    expect(delta(true, '0', 'normal')).toBeCloseTo(0.2, 9)
    expect(delta(true, '0', 'charged')).toBeCloseTo(0.2, 9)
    expect(delta(true, '0', 'skill')).toBe(0)
    expect(delta(true, '0', 'burst')).toBe(0)
    for (const move of ['normal', 'charged', 'skill', 'burst'] as const) {
      expect(delta(true, '1', move)).toBe(0)
      expect(delta(false, '0', move)).toBe(0)
    }
    const c3 = [{ key: 'Keqing', constellation: 3 }, { key: 'Amber' }]
    expect(moveDmg_(calc(true, c3, cond), '0', 'normal') - moveDmg_(calc(true, c3), '0', 'normal')).toBe(0)
  })

  it('Keqing C6 adds +6% CRIT DMG per existing stack; official Electro half untouched', () => {
    const chars = [{ key: 'Keqing', constellation: 6 }]
    const read = (beta: boolean, stacks: number, node: never) =>
      premod(calc(beta, chars, [['Keqing', 0, 'c6Stack', stacks]]), '0', node) -
      premod(calc(beta, chars), '0', node)
    const cd = own.premod.critDMG_ as never
    expect(read(true, 1, cd)).toBeCloseTo(0.06, 9)
    expect(read(true, 3, cd)).toBeCloseTo(0.18, 9)
    expect(read(true, 4, cd)).toBeCloseTo(0.24, 9)
    expect(read(false, 4, cd)).toBe(0)
    // The live 6%-per-stack Electro DMG Bonus is the same in both.
    expect(read(false, 4, own.premod.dmg_.electro as never)).toBeCloseTo(0.24, 9)
    expect(read(true, 4, own.premod.dmg_.electro as never)).toBeCloseTo(0.24, 9)
  })
})

describe('HuTao 6-2', () => {
  it('A1 during-Paramita reaches Enlightened incl. HuTao, max() with after-end, C4 stacks', () => {
    // Base CRIT Rate 5% for all three in this setup (no CR ascension,
    // Favonius Warbow). Shenhe is Enlightened, Amber is not.
    const team = [{ key: 'HuTao', constellation: 4 }, { key: 'Shenhe' }, { key: 'Amber' }]
    const papilio: Cond[] = [['HuTao', 0, 'GuideToAfterlifeVoyage', 1]]
    const flutter: Cond[] = [['HuTao', 0, 'FlutterBy', 1]]
    const garden: Cond[] = [['HuTao', 0, 'GardenOfEternalRest', 1]]
    const crs = (c: Calc) => (['0', '1', '2'] as const).map((m) => critRate(c, m))
    const close = (got: number[], want: number[]) =>
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9))
    close(crs(calc(true, team)), [0.05, 0.05, 0.05])
    // During Paramita only: +12% to HuTao and Shenhe, Amber untouched.
    close(crs(calc(true, team, papilio)), [0.17, 0.17, 0.05])
    // Both phases ticked: same effect, Shenhe stays 17% (never 24%+5),
    // Amber picks up the official after-end 12%.
    close(crs(calc(true, team, [...papilio, ...flutter])), [0.17, 0.17, 0.17])
    // C4 is a different +12% and stacks on top for the others only.
    close(crs(calc(true, team, [...papilio, ...flutter, ...garden])), [0.17, 0.29, 0.29])
    // Official: Paramita grants no CRIT Rate at all; after-end and C4
    // behave exactly as live.
    close(crs(calc(false, team, papilio)), [0.05, 0.05, 0.05])
    close(crs(calc(false, team, [...papilio, ...flutter])), [0.05, 0.17, 0.17])
    close(crs(calc(false, team, [...papilio, ...flutter, ...garden])), [0.05, 0.29, 0.29])
  })

  it('C4 Burst flat is exactly 450% ATK on both Burst hits, unconditional', () => {
    // Solo, no tick of any kind: no Accord, no kill/HP condition.
    const q = (beta: boolean, constellation: number, name: string) =>
      base(calc(beta, [{ key: 'HuTao', constellation }]), '0', name, 'burst', 'pyro', 'HuTao')
    for (const name of ['burst', 'burst_lowHp']) {
      const on = calc(true, [{ key: 'HuTao', constellation: 4 }])
      expect((q(true, 4, name) - q(false, 4, name)) / atk(on)).toBeCloseTo(4.5, 9)
      expect(q(true, 3, name) - q(false, 3, name)).toBe(0)
    }
  })

  it('Accord single-target Burst heal is exactly 2x, 1x otherwise', () => {
    const tick: Cond[] = [['HuTao', 0, 'burstSingleTarget', 1]]
    const heal = (beta: boolean, chars: CharSpec[], conds: Cond[] = []) =>
      finalDmg(calc(beta, chars, conds), '0', 'burst_regen', 'HuTao')
    const accord = [{ key: 'HuTao' }, { key: 'Yelan' }] // Yang + Yin
    expect(heal(true, accord)).toBeGreaterThan(0)
    // +100% additional in the CHS table = 200% total, not 100% total.
    expect(heal(true, accord, tick) / heal(true, accord)).toBeCloseTo(2, 9)
    expect(heal(false, accord, tick) / heal(false, accord)).toBeCloseTo(1, 9)
    const noAccord = [{ key: 'HuTao' }, { key: 'Amber' }]
    expect(heal(true, noAccord, tick) / heal(true, noAccord)).toBeCloseTo(1, 9)
  })
})

describe('Shenhe 6-2', () => {
  it('C4 clearing at least 10 stacks is +100% CRIT Rate for that Skill only', () => {
    const chars = [{ key: 'Shenhe', constellation: 4 }]
    const skillCr = (beta: boolean, stacks: number, constellation = 4) =>
      moveRead(
        calc(beta, [{ key: 'Shenhe', constellation }], [['Shenhe', 0, 'c4', stacks]]),
        '0', 'skill', own.premod.critRate_ as never
      )
    expect(skillCr(true, 9)).toBeCloseTo(0.05, 9)
    expect(skillCr(true, 10)).toBeCloseTo(1.05, 9)
    expect(skillCr(true, 50)).toBeCloseTo(1.05, 9)
    expect(skillCr(false, 50)).toBeCloseTo(0.05, 9)
    expect(skillCr(true, 50, 3)).toBeCloseTo(0.05, 9)
    // This Skill cast only: the global CRIT Rate never moves.
    expect(critRate(calc(true, chars, [['Shenhe', 0, 'c4', 50]]))).toBeCloseTo(0.05, 9)
  })

  it('C6 window triggers the quill flat on NA without holding it, never double', () => {
    // Charlotte's Normal Attack is Cryo. Shenhe C6 has C3, so Skill is
    // Lv13 and the Icy Quill flat is 97.019% of Shenhe's ATK (live
    // skillParam table), the one numbered amount in the C6 rewrite.
    const team = [{ key: 'Shenhe', constellation: 6 }, { key: 'Charlotte' }]
    const window: Cond[] = [['Shenhe', 0, 'c6_quill_window', 1]]
    const quill: Cond[] = [['Shenhe', 0, 'quill', 1]]
    const na = (c: Calc) => base(c, '1', 'normal_0', 'normal', 'cryo', 'Charlotte')
    const skill = (c: Calc) => base(c, '1', 'photoPressDmg', 'skill', 'cryo', 'Charlotte')
    const off = calc(true, team)
    const shenheAtk = atk(off, '0')
    expect((na(calc(true, team, window)) - na(off)) / shenheAtk).toBeCloseTo(0.97019, 9)
    // Holding the quill inside the window is one trigger, not two.
    expect((na(calc(true, team, [...window, ...quill])) - na(off)) / shenheAtk).toBeCloseTo(0.97019, 9)
    expect((na(calc(true, team, quill)) - na(off)) / shenheAtk).toBeCloseTo(0.97019, 9)
    // NA/CA only: the Skill still needs the quill tick itself.
    expect(skill(calc(true, team, window)) - skill(off)).toBe(0)
    // Official C6 is quota only; the window changes nothing there.
    const live = calc(false, team)
    expect(na(calc(false, team, window)) - na(live)).toBe(0)
    expect(skill(calc(false, team, window)) - skill(live)).toBe(0)
    const c5 = [{ key: 'Shenhe', constellation: 5 }, { key: 'Charlotte' }]
    expect(na(calc(true, c5, window)) - na(calc(true, c5))).toBe(0)
  })

  it('Accord Hydro quill inherits the beta gate through accordActive', () => {
    // Shenhe + Chongyun satisfy Accord; the Hydro half is
    // prod(quillDmgInc, accordActive, ...), so beta off it is exactly 0
    // while the official Cryo quill keeps working.
    const team = [{ key: 'Shenhe' }, { key: 'Chongyun' }]
    const quill: Cond[] = [['Shenhe', 0, 'quill', 1]]
    const flat = (c: Calc, ele: 'cryo' | 'hydro') =>
      c.withTag({ src: '1', move: 'skill' }).compute(own.formula.base[ele]).val as number
    expect(flat(calc(true, team, quill), 'hydro')).toBeGreaterThan(0)
    expect(flat(calc(false, team, quill), 'hydro')).toBe(0)
    expect(flat(calc(false, team, quill), 'cryo')).toBeGreaterThan(0)
  })
})

describe('Zhongli C4 / Xianyun A1 6-2', () => {
  it('Zhongli C4 is +200% Burst DMG Bonus unticked, +50% HP after Burst feeding A4', () => {
    const chars = [{ key: 'Zhongli', constellation: 4 }]
    const burst_ = (beta: boolean, constellation = 4) =>
      premod(calc(beta, [{ key: 'Zhongli', constellation }]), '0', own.premod.dmg_.burst as never)
    // DMG Bonus bucket, asserted as a bucket delta - not a final x3.
    expect(burst_(true) - burst_(false)).toBeCloseTo(2, 9)
    expect(burst_(true, 3) - burst_(false, 3)).toBe(0)
    const tick: Cond[] = [['Zhongli', 0, 'c4AfterBurst', 1]]
    const off = calc(true, chars)
    const on = calc(true, chars, tick)
    const baseHp = tagged(off).compute(own.base.hp).val as number
    expect(baseHp).toBeGreaterThan(0)
    // hp_ is percent of base HP, so Max HP rises by half the base.
    expect((finalHp(on) - finalHp(off)) / baseHp).toBeCloseTo(0.5, 9)
    // A4 Burst flat is 33% of Max HP, so it picks the buff up on its
    // own: 33% x 50% of base HP = 16.5% of base HP on the Burst base.
    const q = (c: Calc) => base(c, '0', 'burst', 'burst', 'geo', 'Zhongli')
    expect((q(on) - q(off)) / baseHp).toBeCloseTo(0.165, 9)
    // Official C4 is AoE/petrification utility: tick on changes nothing.
    expect(finalHp(calc(false, chars, tick)) - finalHp(calc(false, chars))).toBe(0)
    expect(q(calc(false, chars, tick)) - q(calc(false, chars))).toBe(0)
  })

  it('Xianyun A1 CRIT DMG rides a1Stacks: 0/28/32/36/40% plunging, whole party', () => {
    const team = [{ key: 'Xianyun' }, { key: 'Amber' }]
    const delta = (beta: boolean, stacks: number, m: Member, node: never) =>
      moveRead(calc(beta, team, [['Xianyun', 0, 'a1Stacks', stacks]]), m, 'plunging', node) -
      moveRead(calc(beta, team), m, 'plunging', node)
    const cd = own.premod.critDMG_ as never
    ;[0, 0.28, 0.32, 0.36, 0.4].forEach((want, n) => {
      expect(delta(true, n, '0', cd)).toBeCloseTo(want, 9)
      expect(delta(true, n, '1', cd)).toBeCloseTo(want, 9)
      expect(delta(false, n, '0', cd)).toBe(0)
      expect(delta(false, n, '1', cd)).toBe(0)
    })
    // Official CRIT Rate half (4/6/8/10%) still runs in both states.
    const cr = own.premod.critRate_ as never
    for (const beta of [true, false]) {
      expect(delta(beta, 1, '1', cr)).toBeCloseTo(0.04, 9)
      expect(delta(beta, 4, '1', cr)).toBeCloseTo(0.1, 9)
    }
  })
})

describe('beta polearms 6-2 (pure-beta entities, gate off)', () => {
  // Amber + Lisa beside the wielder: no resonance noise for either a
  // Geo or a Cryo wielder, no unticked team buffs.
  const party = (wielder: ExSpec): ExSpec[] => [wielder, { key: 'Amber' }, { key: 'Lisa' }]
  const eles = ['anemo', 'geo', 'electro', 'hydro', 'pyro', 'cryo', 'dendro'] as const

  it('Carpio: wielder always, party only for a Liyue wielder (region counter)', () => {
    const ticks: Cond[] = [
      ['BetaPoleCarpio', 0, 'adeptalMelody', 1],
      ['BetaPoleCarpio', 0, 'adeptalCadence', 1],
    ]
    const run = (key: string, refinement: number, conds: Cond[] = ticks) =>
      calcEx(false, party({ key, weaponKey: 'BetaPoleCarpio', refinement }), conds)
    const delta = (key: string, refinement: number, m: Member, node: never) =>
      premod(run(key, refinement), m, node) - premod(run(key, refinement, []), m, node)
    // The runtime region counter the weapon reads, not a manual tick.
    expect(tagged(run('Zhongli', 1)).compute(own.common.count.liyue).val).toBe(1)
    expect(tagged(run('Rosaria', 1)).compute(own.common.count.liyue).val).toBe(0)
    // R1 Zhongli: +20% ATK and +20% in every element, Physical excluded,
    // and nearby party members receive 100% of both.
    expect(delta('Zhongli', 1, '0', own.premod.atk_ as never)).toBeCloseTo(0.2, 9)
    for (const ele of eles)
      expect(delta('Zhongli', 1, '0', own.premod.dmg_[ele] as never)).toBeCloseTo(0.2, 9)
    expect(delta('Zhongli', 1, '0', own.premod.dmg_.physical as never)).toBe(0)
    for (const m of ['1', '2'] as const) {
      expect(delta('Zhongli', 1, m, own.premod.atk_ as never)).toBeCloseTo(0.2, 9)
      expect(delta('Zhongli', 1, m, own.premod.dmg_.pyro as never)).toBeCloseTo(0.2, 9)
    }
    // R5: 40% ATK / 48% Elemental DMG, whole party for Zhongli.
    for (const m of ['0', '1', '2'] as const) {
      expect(delta('Zhongli', 5, m, own.premod.atk_ as never)).toBeCloseTo(0.4, 9)
      expect(delta('Zhongli', 5, m, own.premod.dmg_.geo as never)).toBeCloseTo(0.48, 9)
    }
    // Rosaria is not from Liyue: full self buff, party gets nothing.
    expect(delta('Rosaria', 5, '0', own.premod.atk_ as never)).toBeCloseTo(0.4, 9)
    for (const ele of eles)
      expect(delta('Rosaria', 5, '0', own.premod.dmg_[ele] as never)).toBeCloseTo(0.48, 9)
    for (const m of ['1', '2'] as const) {
      expect(delta('Rosaria', 5, m, own.premod.atk_ as never)).toBe(0)
      expect(delta('Rosaria', 5, m, own.premod.dmg_.pyro as never)).toBe(0)
    }
  })

  // Wielder at an exact Max HP: read the unmodified HP first (weapon
  // HP% already included), then inject the flat difference.
  const jiegui = (key: string, refinement: number, hp: number, tickOn = true, active = 1) => {
    const spec: ExSpec = { key, weaponKey: 'BetaPoleJiegui', refinement }
    const hp0 = finalHp(calcEx(false, party(spec), [], active))
    return calcEx(
      false,
      party({ ...spec, hpAdd: hp - hp0 }),
      tickOn ? [['BetaPoleJiegui', 0, 'geoContract', 1]] : [],
      active
    )
  }
  const contract = (key: string, refinement: number, hp: number, m: Member, active = 1) =>
    premod(jiegui(key, refinement, hp, true, active), m, own.premod.dmg_ as never) -
    premod(jiegui(key, refinement, hp, false, active), m, own.premod.dmg_ as never)

  it('Jiegui: HP% loaded once, per-1000-HP DMG Bonus, Liyue x1.5, on-field share', () => {
    // Auto-loaded refinement HP% only: 16% R1 / 32% R5, never doubled.
    for (const [refinement, want] of [[1, 0.16], [5, 0.32]] as const) {
      const c = calcEx(false, party({ key: 'Zhongli', weaponKey: 'BetaPoleJiegui', refinement }))
      expect(premod(c, '0', own.premod.hp_ as never)).toBeCloseTo(want, 9)
    }
    expect(finalHp(jiegui('Zhongli', 1, 20000))).toBeCloseTo(20000, 6)
    // Exactly 20,000 Max HP = 20 x 0.7% = 14% R1, 20 x 1.4% = 28% R5;
    // a Liyue wielder further increases it by 50%: 21% / 42%.
    expect(contract('Rosaria', 1, 20000, '0')).toBeCloseTo(0.14, 9)
    expect(contract('Zhongli', 1, 20000, '0')).toBeCloseTo(0.21, 9)
    expect(contract('Rosaria', 5, 20000, '0')).toBeCloseTo(0.28, 9)
    expect(contract('Zhongli', 5, 20000, '0')).toBeCloseTo(0.42, 9)
    // Amber (member 1) is the current on-field character and receives
    // the same amount; Lisa off-field receives nothing.
    expect(contract('Zhongli', 5, 20000, '1')).toBeCloseTo(0.42, 9)
    expect(contract('Zhongli', 5, 20000, '2')).toBe(0)
    expect(contract('Rosaria', 1, 20000, '1')).toBeCloseTo(0.14, 9)
    expect(contract('Rosaria', 1, 20000, '2')).toBe(0)
  })

  it('Jiegui: cap at 40,000 HP, x1.5 after the cap, on-field wielder once', () => {
    // 50,000 HP is past the cap at every refinement: R5 cap 56%, and
    // Zhongli 56% x 1.5 = 84% - the x1.5 lands after the cap, and with
    // the wielder himself on-field it is granted once, never twice.
    expect(contract('Rosaria', 5, 50000, '0', 0)).toBeCloseTo(0.56, 9)
    expect(contract('Zhongli', 5, 50000, '0', 0)).toBeCloseTo(0.84, 9)
    expect(contract('Zhongli', 5, 40000, '0', 0)).toBeCloseTo(0.84, 9)
    // Nobody else is on-field, so nobody else receives the share.
    expect(contract('Zhongli', 5, 50000, '1', 0)).toBe(0)
    expect(contract('Zhongli', 5, 50000, '2', 0)).toBe(0)
  })
})

// ---------------------------------------------------------------------
// Chặng 7-patch oracle: three recipient/window fixes found in 7-final.
// Every expected value is hand-computed from raw CHS 7.3.50:
// - Shenhe C2 小合仪：突破天赋「缚灵通真法印」获得强化：…造成的伤害提升60%，
//   依据点按、长按，该效果分别持续10/15秒。 (rewrite of A4, C2 + Accord)
// - Xianyun C2 …攻击力提升20%，持续15秒；小合仪：持续期间，队伍中其他启玄
//   角色的攻击力提升50%。 (same 15s window, base tick only)
// - Zhongli 处于岩脊附近的当前场上角色会获得千岩同心效果 / 大合仪：处于千岩
//   同心效果影响下的角色，护盾强效提升25%。 / C2 小合仪：处于玉璋护盾庇护下的
//   角色，对敌人造成的伤害提升50%。 (on-field recipient only, both)
describe('Chặng 7-patch Shenhe / Xianyun / Zhongli', () => {
  const moves = ['normal', 'charged', 'plunging', 'skill', 'burst'] as const

  it('Shenhe beta off at C2 is the official split, Accord team or not', () => {
    const team = [{ key: 'Shenhe', constellation: 2 }, { key: 'Chongyun' }]
    const delta = (conds: Cond[]) => {
      const on = calc(false, team, conds)
      const off = calc(false, team)
      return moves.map(
        (move) =>
          premod(on, '1', own.premod.dmg_[move] as never) -
          premod(off, '1', own.premod.dmg_[move] as never)
      )
    }
    const close = (got: number[], want: number[]) =>
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9))
    // Official: press Skill/Burst 15%, hold Normal/Charged/Plunging 15%.
    close(delta([['Shenhe', 0, 'asc4', 1]]), [0, 0, 0, 0.15, 0.15])
    close(delta([['Shenhe', 0, 'asc4Hold', 1]]), [0.15, 0.15, 0.15, 0, 0])
    // Ascension still gates the strengthened passive in beta.
    const a3 = calc(
      true,
      [{ key: 'Shenhe', constellation: 2, ascension: 3 }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4', 1]]
    )
    const a3Off = calc(true, [
      { key: 'Shenhe', constellation: 2, ascension: 3 },
      { key: 'Chongyun' },
    ])
    for (const move of moves)
      expect(
        premod(a3, '1', own.premod.dmg_[move] as never) -
          premod(a3Off, '1', own.premod.dmg_[move] as never)
      ).toBe(0)
  })

  it('Xianyun C2 tick: beta on +20% self / +50% Enlightened, beta off official', () => {
    const team = [{ key: 'Xianyun', constellation: 2 }, { key: 'Xiao' }, { key: 'Amber' }]
    const tick: Cond[] = [['Xianyun', 0, 'c2AfterSkill', 1]]
    const delta = (beta: boolean, m: Member) =>
      premod(calc(beta, team, tick), m, own.premod.atk_ as never) -
      premod(calc(beta, team), m, own.premod.atk_ as never)
    expect(delta(true, '0')).toBeCloseTo(0.2, 9)
    expect(delta(true, '1')).toBeCloseTo(0.5, 9)
    expect(delta(true, '2')).toBe(0) // Amber is not Enlightened
    expect(delta(false, '0')).toBeCloseTo(0.2, 9) // official C2 survives
    expect(delta(false, '1')).toBe(0)
    expect(delta(false, '2')).toBe(0)
  })

  it('Zhongli Grand shield and C2 DMG reach the on-field character only', () => {
    const team = [{ key: 'Zhongli', constellation: 2 }, { key: 'Chongyun' }, { key: 'Amber' }]
    const all: Cond[] = [
      ['Zhongli', 0, 'lithicUnity', 1],
      ['Zhongli', 0, 'grandAccordActive', 1],
      ['Zhongli', 0, 'jade_shielded', 1],
    ]
    const delta = (
      beta: boolean,
      conds: Cond[],
      active: number,
      m: Member,
      read: never
    ) =>
      premod(calc(beta, team, conds, active), m, read) -
      premod(calc(beta, team, [], active), m, read)
    const shield = own.premod.shield_ as never
    const dmg = own.premod.dmg_ as never
    // Chongyun on field, Zhongli off field: the buffs follow the field,
    // not the source, and the third member gets nothing.
    expect(delta(true, all, 1, '1', shield)).toBeCloseTo(0.25, 9)
    expect(delta(true, all, 1, '1', dmg)).toBeCloseTo(0.5, 9)
    expect(delta(true, all, 1, '0', shield)).toBe(0)
    expect(delta(true, all, 1, '0', dmg)).toBe(0)
    expect(delta(true, all, 1, '2', shield)).toBe(0)
    expect(delta(true, all, 1, '2', dmg)).toBe(0)
    // Zhongli himself on field: same two numbers, once.
    expect(delta(true, all, 0, '0', shield)).toBeCloseTo(0.25, 9)
    expect(delta(true, all, 0, '0', dmg)).toBeCloseTo(0.5, 9)
    expect(delta(true, all, 0, '1', shield)).toBe(0)
    expect(delta(true, all, 0, '1', dmg)).toBe(0)
    // Grand Accord window not triggered: no Shield Strength, while the
    // C2 Accord DMG (a 小合仪 delta, not Grand) still applies on field.
    const noGrand = all.filter(([, , key]) => key !== 'grandAccordActive')
    expect(delta(true, noGrand, 1, '1', shield)).toBe(0)
    expect(delta(true, noGrand, 1, '1', dmg)).toBeCloseTo(0.5, 9)
    // No Lithic Unity: no Grand shield either.
    const noUnity = all.filter(([, , key]) => key !== 'lithicUnity')
    expect(delta(true, noUnity, 1, '1', shield)).toBe(0)
    // Beta off: every tick on, official numbers, both effects 0.
    for (const m of ['0', '1', '2'] as const) {
      expect(delta(false, all, 1, m, shield)).toBe(0)
      expect(delta(false, all, 1, m, dmg)).toBe(0)
    }
  })
})
