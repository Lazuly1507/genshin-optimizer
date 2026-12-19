import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { conditionalEntries, enemy, own, ownBuff, team } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import { beta7350Entry } from './data/common/conds'
import {
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

const char = (key: string, constellation = 0) =>
  ({
    key,
    level: 90,
    talent: { auto: 10, skill: 10, burst: 10 },
    ascension: 6,
    constellation,
  }) as ICharacter

const weapon = (key = 'FavoniusWarbow') =>
  ({ key, level: 90, ascension: 6, refinement: 1, location: '', lock: false }) as IWeapon

function calc(
  chars: { key: string; constellation?: number }[],
  conds: [string, number, string, number | string][] = [],
  hp?: number
) {
  const members = chars.map((_, i) => `${i}` as '0' | '1' | '2' | '3')
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({ memberKeys: members, activeMember: members[0] }),
    ...chars.flatMap(({ key, constellation = 0 }, i) =>
      withMember(
        `${i}` as '0' | '1' | '2' | '3',
        ...charData(char(key, constellation)),
        ...weaponData(weapon(key === 'Zhongli' ? 'BlackTassel' : undefined)),
        ...(hp !== undefined && i === 0 ? [own.premod.hp.add(hp)] : [])
      )
    ),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(), // beta 7.3.50 gate on; engine default 0 = official
    ...conds.map(([sheet, i, key, value]) =>
      conditionalEntries(sheet as never, `${i}` as '0' | '1' | '2' | '3', null)(key, value)
    ),
  ])
}

const formula = (
  c: ReturnType<typeof calc>,
  member: '0' | '1' | '2' | '3',
  key: 'accord_empyrean_resonance' | 'accord_c6_splendorous_spear' | 'accord_coordinated_blade'
) => {
  const isZhongli = key !== 'accord_coordinated_blade'
  const ele = isZhongli ? 'geo' : 'cryo'
  return c
    .withTag({
      src: member,
      dst: member,
      name: key,
      // Coordinated blade is Skill DMG; Zhongli's two stay elemental.
      move: isZhongli ? 'elemental' : 'skill',
      ele,
      sheet: isZhongli ? 'Zhongli' : 'Chongyun',
    })
    .compute(own.formula.base[ele]).val
}
const premod = (
  c: ReturnType<typeof calc>,
  member: '0' | '1' | '2' | '3',
  key: 'shield_' | 'dmg_' | 'critDMG_' | 'atk_' | 'dmg_normal' | 'dmg_charged' | 'dmg_plunging' | 'dmg_skill' | 'dmg_burst'
) =>
  c.withTag({ src: member }).compute(
    key.startsWith('dmg_') && key !== 'dmg_'
      ? own.premod.dmg_[key.slice(4) as 'normal' | 'charged' | 'plunging' | 'skill' | 'burst']
      : own.premod[key as 'shield_' | 'dmg_' | 'critDMG_' | 'atk_']
  ).val

describe('Accord beta numeric behavior', () => {
  it('activates Accord only with both Yang and Yin, and Grand Accord with two enlightened members', () => {
    for (const [chars, active, grand] of [
      [[{ key: 'Chongyun' }], 0, 0],
      [[{ key: 'Chongyun' }, { key: 'Xiao' }], 0, 0],
      [[{ key: 'Shenhe' }, { key: 'Xianyun' }], 0, 0],
      [[{ key: 'Chongyun' }, { key: 'Shenhe' }], 1, 1],
      [[{ key: 'Zhongli' }], 1, 0],
      [[{ key: 'Zhongli' }, { key: 'Chongyun' }], 1, 1],
    ] as const) {
      const c = calc(chars as unknown as { key: string }[])
      expect(c.compute(team.common.enlightenedYang.sum).val > 0 && c.compute(team.common.enlightenedYin.sum).val > 0 ? 1 : 0).toBe(active)
      expect(
        c.compute(team.common.enlightenedYang.sum).val > 0 &&
          c.compute(team.common.enlightenedYin.sum).val > 0 &&
          c.compute(team.common.enlightened.sum).val >= 2
          ? 1
          : 0
      ).toBe(grand)
    }
  })

  it('gates Zhongli Accord effects and C6 spear', () => {
    const solo = calc([{ key: 'Zhongli' }], [['Zhongli', 0, 'skill', 1]])
    const duo = calc([{ key: 'Zhongli' }, { key: 'Chongyun' }], [
      ['Zhongli', 0, 'lithicUnity', 1], ['Zhongli', 0, 'jade_shielded', 1],
      ['Zhongli', 0, 'splendorous_heavens', 1], ['Zhongli', 0, 'grandAccordActive', 1],
    ])
    expect(premod(solo, '0', 'shield_')).toBe(0)
    expect(premod(duo, '0', 'shield_')).toBeCloseTo(0.25) // Zhongli is on field
    expect(premod(duo, '1', 'shield_')).toBe(0) // Lithic Unity is on-field only
    // Grand Accord is a triggered 30s window (8s trigger, 18s ICD), not a
    // party-composition passive: base satisfied + Lithic Unity up, but the
    // trigger tick off, still grants no shield strength.
    const untriggered = calc([{ key: 'Zhongli' }, { key: 'Chongyun' }], [
      ['Zhongli', 0, 'lithicUnity', 1],
    ])
    expect(premod(untriggered, '0', 'shield_')).toBe(0)
    expect(premod(calc([{ key: 'Zhongli', constellation: 1 }, { key: 'Chongyun' }], [['Zhongli', 0, 'jade_shielded', 1]]), '1', 'dmg_')).toBe(0)
    // The Jade Shield only protects the on-field character (member 0
    // here): +50% there, nothing for the off-field teammate.
    const jade = calc([{ key: 'Zhongli', constellation: 2 }, { key: 'Chongyun' }], [['Zhongli', 0, 'jade_shielded', 1]])
    expect(premod(jade, '0', 'dmg_')).toBeCloseTo(0.5)
    expect(premod(jade, '1', 'dmg_')).toBe(0)
    expect(formula(duo, '0', 'accord_c6_splendorous_spear')).toBe(0)
    expect(formula(calc([{ key: 'Zhongli', constellation: 6 }, { key: 'Chongyun' }], [['Zhongli', 0, 'splendorous_heavens', 1]]), '0', 'accord_c6_splendorous_spear')).toBeGreaterThan(0)
  })

  it('gates Chongyun coordinated blade and Accord buffs', () => {
    const off = calc([{ key: 'Chongyun' }], [['Chongyun', 0, 'accordC6', 1], ['Chongyun', 0, 'grandAccord', 1]])
    const on = calc([{ key: 'Chongyun', constellation: 6 }, { key: 'Shenhe' }], [
      ['Chongyun', 0, 'skill', 1], ['Chongyun', 0, 'accordC6', 1], ['Chongyun', 0, 'grandAccord', 1],
    ])
    expect(formula(off, '0', 'accord_coordinated_blade')).toBe(0)
    expect(premod(off, '0', 'dmg_skill')).toBe(0)
    expect(premod(off, '0', 'critDMG_')).toBeCloseTo(0.5)
    const expectedHit = 0.4 * 3.65585 * on.withTag({ src: '0' }).compute(own.final.atk).val
    expect(formula(on, '0', 'accord_coordinated_blade')).toBeCloseTo(expectedHit, 6)
    expect(premod(on, '0', 'dmg_skill')).toBeCloseTo(1)
    expect(premod(on, '0', 'critDMG_')).toBeCloseTo(1.1)
  })

  it('keeps Shenhe quill live while gating Accord buffs', () => {
    const solo = calc([{ key: 'Shenhe' }], [['Shenhe', 0, 'quill', 1], ['Shenhe', 0, 'grand_accord_active', 1]])
    const duo = calc([{ key: 'Shenhe', constellation: 6 }, { key: 'Chongyun' }], [
      ['Shenhe', 0, 'quill', 1],
      ['Shenhe', 0, 'grand_accord_active', 1], ['Shenhe', 0, 'c6_quill_triggered', 1],
    ])
    expect(premod(solo, '0', 'atk_')).toBeCloseTo(0.288)
    // C6 +70% is only the quill-triggering attack: bare critDMG_ stays
    // 0.5, a Cryo Skill hit reads 1.2, Physical never does.
    expect(premod(duo, '1', 'critDMG_')).toBeCloseTo(0.5)
    expect(duo.withTag({ src: '1', ele: 'cryo', move: 'skill' }).compute(own.premod.critDMG_).val).toBeCloseTo(1.2)
    expect(duo.withTag({ src: '1', ele: 'physical', move: 'skill' }).compute(own.premod.critDMG_).val).toBeCloseTo(0.5)
    expect(duo.withTag({ src: '1', ele: 'cryo', move: 'elemental' }).compute(own.premod.critDMG_).val).toBeCloseTo(0.5)
    expect(premod(duo, '0', 'atk_')).toBeCloseTo(0.588)
  })

  it('applies Zhongli Jade Shield and Accord preRes shred across all 8 elements up to -0.30 cap', () => {
    const baseHp = calc([{ key: 'Zhongli' }, { key: 'Chongyun' }])
      .withTag({ src: '0' })
      .compute(own.final.hp).val
    const shieldOnly = calc([{ key: 'Zhongli' }, { key: 'Chongyun' }], [['Zhongli', 0, 'skill', 1]])
    const underCap = calc(
      [{ key: 'Zhongli' }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'skill', 1],
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
      ],
      20000 - baseHp
    )
    const atCap = calc(
      [{ key: 'Zhongli' }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'skill', 1],
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
      ],
      40000 - baseHp
    )
    const overCap = calc(
      [{ key: 'Zhongli' }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'skill', 1],
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
      ],
      60000 - baseHp
    )

    expect(underCap.withTag({ src: '0' }).compute(own.final.hp).val).toBeCloseTo(20000, 6)
    expect(atCap.withTag({ src: '0' }).compute(own.final.hp).val).toBeCloseTo(40000, 6)
    expect(overCap.withTag({ src: '0' }).compute(own.final.hp).val).toBeCloseTo(60000, 6)

    for (const ele of allElementWithPhyKeys) {
      expect(shieldOnly.compute(enemy.common.preRes[ele]).val).toBeCloseTo(-0.2, 6)
      expect(underCap.compute(enemy.common.preRes[ele]).val).toBeCloseTo(-0.25, 6)
      expect(atCap.compute(enemy.common.preRes[ele]).val).toBeCloseTo(-0.3, 6)
      expect(overCap.compute(enemy.common.preRes[ele]).val).toBeCloseTo(-0.3, 6)
    }
  })

  it('scales Zhongli Accord resonance hit by exact 1.3x at C1 with two steles', () => {
    const c0 = calc(
      [{ key: 'Zhongli', constellation: 0 }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
        ['Zhongli', 0, 'c1_two_steles', 1],
      ]
    )
    const c1OneStele = calc(
      [{ key: 'Zhongli', constellation: 1 }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
      ]
    )
    const c1TwoSteles = calc(
      [{ key: 'Zhongli', constellation: 1 }, { key: 'Chongyun' }],
      [
        ['Zhongli', 0, 'lithicUnity', 1],
        ['Zhongli', 0, 'empyrean_resonance_icd', 1],
        ['Zhongli', 0, 'c1_two_steles', 1],
      ]
    )

    const c0Val = formula(c0, '0', 'accord_empyrean_resonance')
    const c1OneVal = formula(c1OneStele, '0', 'accord_empyrean_resonance')
    const c1Val = formula(c1TwoSteles, '0', 'accord_empyrean_resonance')

    expect(c0Val).toBeGreaterThan(0)
    expect(c1OneVal).toBeCloseTo(c0Val, 6)
    expect(c1Val / c0Val).toBeCloseTo(1.3, 6)
  })

  it('Shenhe C2 Accord strengthens A4 to 0.60 instead of 0.15, never 0.75', () => {
    // Raw CHS C2: 小合仪：突破天赋「缚灵通真法印」获得强化：…造成的伤害提升60%，
    // 依据点按、长按，该效果分别持续10/15秒。 A rewrite of the A4 passive
    // (same trigger, five moves, durations), gated by C2 AND Accord, and
    // driven by the existing press/hold ticks. Hand values: C2 + Accord
    // 0.60; C2 without Accord, or C0-C1 with Accord, the plain beta A4
    // 0.15; no tick, 0.
    const buckets = ['dmg_normal', 'dmg_charged', 'dmg_plunging', 'dmg_skill', 'dmg_burst'] as const
    const press = calc(
      [{ key: 'Shenhe', constellation: 2 }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4', 1]]
    )
    const hold = calc(
      [{ key: 'Shenhe', constellation: 2 }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4Hold', 1]]
    )
    const both = calc(
      [{ key: 'Shenhe', constellation: 2 }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4', 1], ['Shenhe', 0, 'asc4Hold', 1]]
    )
    const noTick = calc([{ key: 'Shenhe', constellation: 2 }, { key: 'Chongyun' }])
    const noAccord = calc(
      [{ key: 'Shenhe', constellation: 2 }],
      [['Shenhe', 0, 'asc4', 1]]
    )
    const belowC2 = calc(
      [{ key: 'Shenhe', constellation: 1 }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4', 1]]
    )
    const c0 = calc(
      [{ key: 'Shenhe' }, { key: 'Chongyun' }],
      [['Shenhe', 0, 'asc4Hold', 1]]
    )

    for (const bucket of buckets) {
      expect(premod(press, '0', bucket)).toBeCloseTo(0.6, 6)
      expect(premod(press, '1', bucket)).toBeCloseTo(0.6, 6)
      expect(premod(hold, '0', bucket)).toBeCloseTo(0.6, 6)
      expect(premod(hold, '1', bucket)).toBeCloseTo(0.6, 6)
      expect(premod(both, '1', bucket)).toBeCloseTo(0.6, 6)
      expect(premod(noTick, '1', bucket)).toBe(0)
      expect(premod(noAccord, '0', bucket)).toBeCloseTo(0.15, 6)
      expect(premod(belowC2, '1', bucket)).toBeCloseTo(0.15, 6)
      expect(premod(c0, '1', bucket)).toBeCloseTo(0.15, 6)
    }
  })
  it('grants Shenhe Accord Hydro Quill only to Enlightened teammates while preserving Cryo Quill', () => {
    const accordTeam = calc(
      [{ key: 'Shenhe' }, { key: 'Chongyun' }, { key: 'Amber' }],
      [['Shenhe', 0, 'quill', 1]]
    )
    const chongyunCryo = accordTeam.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val
    const chongyunHydro = accordTeam.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.hydro).val
    const amberCryo = accordTeam.withTag({ src: '2', move: 'skill' }).compute(own.formula.base.cryo).val
    const amberHydro = accordTeam.withTag({ src: '2', move: 'skill' }).compute(own.formula.base.hydro).val

    expect(chongyunCryo).toBeGreaterThan(0)
    expect(chongyunHydro).toBeCloseTo(chongyunCryo, 6)
    expect(amberCryo).toBeCloseTo(chongyunCryo, 6)
    expect(amberHydro).toBe(0)

    const noAccordTeam = calc(
      [{ key: 'Shenhe' }, { key: 'Amber' }],
      [['Shenhe', 0, 'quill', 1]]
    )
    expect(noAccordTeam.withTag({ src: '0', move: 'skill' }).compute(own.formula.base.cryo).val).toBeGreaterThan(0)
    expect(noAccordTeam.withTag({ src: '0', move: 'skill' }).compute(own.formula.base.hydro).val).toBe(0)
    expect(noAccordTeam.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.cryo).val).toBeGreaterThan(0)
    expect(noAccordTeam.withTag({ src: '1', move: 'skill' }).compute(own.formula.base.hydro).val).toBe(0)
  })
})
