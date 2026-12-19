import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { accordActive } from './data/char/util'
import { beta7350Entry } from './data/common/conds'
import {
  conditionalEntries,
  enemy,
  enemyDebuff,
  own,
  ownBuff,
} from './data/util'
import { genshinCalculatorWithEntries } from './index'
import {
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

// Final-audit patch regressions. Beta OFF goes through the real
// beta7350Entry(false) path (not just the engine default). Entry `cond`
// removes a beta formula from the live listing (the UI/optimizer path);
// it does not zero a direct/stale-target read, so these tests assert
// listing absence, never a fictional 0. Empyrean OFF 0 / ON +30% / live
// +25% is covered in empyreanSojournBeta.spec.ts.

type Member = '0' | '1' | '2' | '3'
type CharSpec = { key: string; constellation?: number; ascension?: number }
type Cond = [string, number, string, number]

const char = ({ key, constellation = 0, ascension = 6 }: CharSpec) =>
  ({
    key,
    level: 90,
    talent: { auto: 10, skill: 10, burst: 10 },
    ascension,
    constellation,
  }) as ICharacter
const weapon = () =>
  ({
    key: 'FavoniusWarbow',
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  }) as IWeapon

function calc(
  beta: boolean,
  chars: CharSpec[],
  conds: Cond[] = [],
  activeMemberIndex = 0,
  atkFlat0 = 0
) {
  const members = chars.map((_, i) => `${i}` as Member)
  return genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({
      memberKeys: members,
      activeMember: members[activeMemberIndex],
    }),
    ...chars.flatMap((c, i) =>
      withMember(
        `${i}` as Member,
        ...charData(char(c)),
        ...weaponData(weapon()),
        ...(i === 0 && atkFlat0 ? [own.premod.atk.add(atkFlat0)] : [])
      )
    ),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(beta),
    ...conds.map(([sheet, i, key, value]) =>
      conditionalEntries(sheet as never, `${i}` as Member, null)(key, value)
    ),
  ])
}
type Calc = ReturnType<typeof calc>

const listing = (c: Calc, m: Member = '0') =>
  c
    .withTag({ src: m, dst: m })
    .listFormulas(own.listing.formulas)
    .map((x) => `${x.tag.sheet}:${x.tag.name}`)
const has = (c: Calc, sheet: string, name: string, m: Member = '0') =>
  listing(c, m).includes(`${sheet}:${name}`)
const tagged = (
  c: Calc,
  m: Member,
  name: string,
  move: string,
  ele: string,
  sheet: string,
  read: never
) =>
  c.withTag({ src: m, dst: m, name, move, ele, sheet } as never).compute(read)
    .val as number
const atk = (c: Calc, m: Member = '0') =>
  c.withTag({ src: m, dst: m }).compute(own.final.atk).val as number

describe('beta7350 entry cond: beta formulas leave the live listing', () => {
  it('Keqing Starslash, Yelan barb, Xiao x2, Chongyun blade, Zhongli x2', () => {
    const keqing: Cond[] = [['Keqing', 0, 'thunderbranded', 1]]
    expect(
      has(
        calc(false, [{ key: 'Keqing' }, { key: 'Yelan' }], keqing),
        'Keqing',
        'accord_sublime_starslash'
      )
    ).toBe(false)
    expect(
      has(
        calc(true, [{ key: 'Keqing' }, { key: 'Yelan' }], keqing),
        'Keqing',
        'accord_sublime_starslash'
      )
    ).toBe(true)
    // Tick off under beta: also absent (cond = the base gate, not just beta).
    expect(
      has(
        calc(true, [{ key: 'Keqing' }, { key: 'Yelan' }]),
        'Keqing',
        'accord_sublime_starslash'
      )
    ).toBe(false)

    const yelan: Cond[] = [['Yelan', 0, 'breakthroughConsumed', 1]]
    expect(
      has(
        calc(false, [{ key: 'Yelan' }, { key: 'Keqing' }], yelan),
        'Yelan',
        'accord_exquisite_barb'
      )
    ).toBe(false)
    expect(
      has(
        calc(true, [{ key: 'Yelan' }, { key: 'Keqing' }], yelan),
        'Yelan',
        'accord_exquisite_barb'
      )
    ).toBe(true)

    const feather: Cond[] = [['Xiao', 0, 'accordFeatheredFight', 3]]
    for (const [constellation, name] of [
      [0, 'accord_feathered_fight'],
      [6, 'accord_c6_feathered_fight'],
    ] as const) {
      const team = [{ key: 'Xiao', constellation }, { key: 'Xianyun' }]
      expect(has(calc(false, team, feather), 'Xiao', name)).toBe(false)
      expect(has(calc(true, team, feather), 'Xiao', name)).toBe(true)
    }

    const blade: Cond[] = [['Chongyun', 0, 'skill', 1]]
    expect(
      has(
        calc(false, [{ key: 'Chongyun' }, { key: 'Shenhe' }], blade),
        'Chongyun',
        'accord_coordinated_blade'
      )
    ).toBe(false)
    expect(
      has(
        calc(true, [{ key: 'Chongyun' }, { key: 'Shenhe' }], blade),
        'Chongyun',
        'accord_coordinated_blade'
      )
    ).toBe(true)

    const zhongli: Cond[] = [
      ['Zhongli', 0, 'lithicUnity', 1],
      ['Zhongli', 0, 'empyrean_resonance_icd', 1],
      ['Zhongli', 0, 'splendorous_heavens', 1],
    ]
    const zTeam = [{ key: 'Zhongli', constellation: 6 }, { key: 'Chongyun' }]
    for (const name of [
      'accord_empyrean_resonance',
      'accord_c6_splendorous_spear',
    ]) {
      expect(has(calc(false, zTeam, zhongli), 'Zhongli', name)).toBe(false)
      expect(has(calc(true, zTeam, zhongli), 'Zhongli', name)).toBe(true)
    }
    // Enemy debuff: resonance RES shred is 0 in official (harness 0.1 only).
    expect(
      calc(false, zTeam, zhongli).compute(enemy.common.preRes.geo).val
    ).toBeCloseTo(0.1, 9)
    expect(
      calc(true, zTeam, zhongli).compute(enemy.common.preRes.geo).val
    ).toBeLessThan(0.1)
  })

  it('Ganyu x3 absent in official even with Shenhe quill flat in the team', () => {
    const conds: Cond[] = [
      ['Shenhe', 1, 'quill', 1],
      ['Ganyu', 0, 'iceLotusNearby', 1],
      ['Ganyu', 0, 'codexConsumed', 1],
    ]
    const c = calc(
      false,
      [{ key: 'Ganyu' }, { key: 'Shenhe' }, { key: 'Xianyun' }],
      conds
    )
    for (const name of [
      'accord_bloom_single_cryo',
      'accord_bloom_codex',
      'burst_giant_icicle',
    ])
      expect(has(c, 'Ganyu', name)).toBe(false)
    expect(has(c, 'Ganyu', 'burst')).toBe(true)
    expect(has(c, 'Ganyu', 'charged_frostflakeBloom')).toBe(true)
  })

  it('Pingmo/Qingping kits stay listed at beta=0 with Accord off', () => {
    for (const key of ['Pingmo', 'Qingping']) {
      const c = calc(false, [{ key }])
      expect(c.compute(accordActive).val).toBe(0)
      expect(has(c, key, 'normal_0')).toBe(true)
      expect(has(c, key, 'skill')).toBe(true)
    }
  })

  it('Keqing charged stamina is 20 beta, 25 official', () => {
    const stam = (beta: boolean) =>
      calc(beta, [{ key: 'Keqing' }])
        .withTag({
          src: '0',
          dst: '0',
          name: 'charged_stamina',
          sheet: 'Keqing',
        } as never)
        .compute(own.formula.base).val
    expect(stam(true)).toBe(20)
    expect(stam(false)).toBe(25)
  })
})

describe('Ganyu replacement exclusion', () => {
  const solo = [{ key: 'Ganyu' }, { key: 'Xianyun' }] // sole Cryo + Accord
  it('beta solo Cryo: giant instead of icicle; 300% instead of Bloom only with Ice Lotus', () => {
    const lotus = calc(true, solo, [['Ganyu', 0, 'iceLotusNearby', 1]])
    expect(has(lotus, 'Ganyu', 'burst_giant_icicle')).toBe(true)
    expect(has(lotus, 'Ganyu', 'burst')).toBe(false)
    expect(has(lotus, 'Ganyu', 'accord_bloom_single_cryo')).toBe(true)
    expect(has(lotus, 'Ganyu', 'charged_frostflakeBloom')).toBe(false)

    const noLotus = calc(true, solo)
    expect(has(noLotus, 'Ganyu', 'burst_giant_icicle')).toBe(true)
    expect(has(noLotus, 'Ganyu', 'burst')).toBe(false)
    expect(has(noLotus, 'Ganyu', 'accord_bloom_single_cryo')).toBe(false)
    expect(has(noLotus, 'Ganyu', 'charged_frostflakeBloom')).toBe(true)
  })

  it('official keeps both ordinary lines; Codex extra hit never excludes the Bloom', () => {
    const official = calc(false, solo, [['Ganyu', 0, 'iceLotusNearby', 1]])
    expect(has(official, 'Ganyu', 'burst')).toBe(true)
    expect(has(official, 'Ganyu', 'charged_frostflakeBloom')).toBe(true)
    expect(has(official, 'Ganyu', 'burst_giant_icicle')).toBe(false)
    expect(has(official, 'Ganyu', 'accord_bloom_single_cryo')).toBe(false)

    const codex = calc(
      true,
      [{ key: 'Ganyu' }, { key: 'Shenhe' }],
      [['Ganyu', 0, 'codexConsumed', 1]]
    )
    expect(has(codex, 'Ganyu', 'accord_bloom_codex')).toBe(true)
    expect(has(codex, 'Ganyu', 'charged_frostflakeBloom')).toBe(true)
    expect(has(codex, 'Ganyu', 'burst')).toBe(true)
    expect(has(codex, 'Ganyu', 'burst_giant_icicle')).toBe(false)
  })
})

describe('damage-scope fixes', () => {
  it('Qingping C2 3 stacks is +75% on NA, Skill and Burst', () => {
    const team = [{ key: 'Qingping', constellation: 2 }]
    const off = calc(true, team)
    const on = calc(true, team, [['Qingping', 0, 'c2Stacks', 3]])
    for (const [name, move] of [
      ['normal_0', 'normal'],
      ['skill', 'skill'],
      ['burst', 'burst'],
    ] as const) {
      const d = (c: Calc) =>
        tagged(c, '0', name, move, 'cryo', 'Qingping', own.premod.dmg_ as never)
      expect(d(on) - d(off)).toBeCloseTo(0.75, 9)
    }
  })

  it('Chongyun blade is Skill DMG: Grand Accord +100% and Icy Quill reach it', () => {
    const team = [{ key: 'Chongyun' }, { key: 'Shenhe' }]
    const base: Cond[] = [['Chongyun', 0, 'skill', 1]]
    const dmg_ = (c: Calc) =>
      tagged(
        c,
        '0',
        'accord_coordinated_blade',
        'skill',
        'cryo',
        'Chongyun',
        own.premod.dmg_ as never
      )
    expect(
      dmg_(calc(true, team, [...base, ['Chongyun', 0, 'grandAccord', 1]])) -
        dmg_(calc(true, team, base))
    ).toBeCloseTo(1, 9)
    const hitBase = (c: Calc) =>
      tagged(
        c,
        '0',
        'accord_coordinated_blade',
        'skill',
        'cryo',
        'Chongyun',
        own.formula.base.cryo as never
      )
    expect(
      hitBase(calc(true, team, [...base, ['Shenhe', 1, 'quill', 1]])) -
        hitBase(calc(true, team, base))
    ).toBeGreaterThan(0)
    // Quill never reaches elemental-move hits.
    const quill = calc(true, team, [...base, ['Shenhe', 1, 'quill', 1]])
    expect(
      quill
        .withTag({ src: '0', move: 'elemental' })
        .compute(own.formula.base.cryo).val
    ).toBe(0)
  })

  it('Shenhe C4 is 5% per stack on the Skill hit, never 10%', () => {
    const team = [{ key: 'Shenhe', constellation: 4 }]
    const dmg_ = (stacks: number) =>
      tagged(
        calc(false, team, [['Shenhe', 0, 'c4', stacks]]),
        '0',
        'skill_press',
        'skill',
        'cryo',
        'Shenhe',
        own.premod.dmg_ as never
      )
    for (const stacks of [0, 1, 10, 50])
      expect(dmg_(stacks) - dmg_(0)).toBeCloseTo(0.05 * stacks, 9)
  })

  it('Xianyun A4 flat reaches the on-field teammate once, cap included, off-field 0', () => {
    const team = [{ key: 'Xianyun' }, { key: 'Xiao' }]
    const tick: Cond[] = [['Xianyun', 0, 'a4HasStacks', 1]]
    const flat = (c: Calc, m: Member) =>
      c.withTag({ src: m, move: 'plunging' }).compute(own.formula.base)
        .val as number
    // Xiao on field: 200% of Xianyun ATK; Xianyun off field: 0.
    const xiaoActive = calc(false, team, tick, 1)
    expect(
      flat(xiaoActive, '1') - flat(calc(false, team, [], 1), '1')
    ).toBeCloseTo(2 * atk(xiaoActive, '0'), 6)
    expect(flat(xiaoActive, '0')).toBe(0)
    // Xianyun on field: exactly once (no formula-local copy left).
    const selfActive = calc(false, team, tick, 0)
    expect(
      flat(selfActive, '0') - flat(calc(false, team, [], 0), '0')
    ).toBeCloseTo(2 * atk(selfActive, '0'), 6)
    expect(flat(selfActive, '1')).toBe(0)
    // Cap: huge ATK still 9,000 (C0).
    const capped = calc(false, team, tick, 1, 20000)
    expect(
      flat(capped, '1') - flat(calc(false, team, [], 1, 20000), '1')
    ).toBeCloseTo(9000, 6)
  })
})
