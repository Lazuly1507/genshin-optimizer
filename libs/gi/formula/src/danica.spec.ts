import type { CharacterKey, WeaponKey } from '@genshin-optimizer/gi/consts'
import { conditionalEntries, enemyDebuff, own, ownBuff } from './data/util'
import { genshinCalculatorWithEntries } from './index'
import {
  artifactsData,
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

/**
 * Danica (10000147) beta kit, hand-written from the raw Lunaris EN/CHS
 * payload. Pins the 7 spec groups: (1) default/cond-off neutrality,
 * (2) Attendant royalGuard vs cleaner listings, (3) Q flat ATK cap 400
 * + Purge dmg_ isolation, (4) P1/P2/P3 caps, (5) C1/C2 Chorus without
 * 80+500 double-count, (6) C6 specialDmg_/CRIT isolation,
 * (7) bucket/move-tag leak checks. BETA ASSUMPTION buckets are marked
 * in Danica.ts / KNOWN-DIVERGENCES.md.
 */
const weapon: Partial<Record<CharacterKey, WeaponKey>> = {
  Danica: 'FavoniusGreatsword',
  Odette: 'FavoniusSword',
  Nahida: 'FavoniusCodex',
}
type Member = {
  key: CharacterKey
  c?: number
  conds?: Record<string, number>
  atk?: number
}
function build(members: Member[], crit: 'crit' | 'nonCrit' = 'nonCrit') {
  const keys = members.map((_, i) => String(i))
  return genshinCalculatorWithEntries([
    ...teamData(keys as never),
    ...members.flatMap((m, i) =>
      withMember(
        String(i) as never,
        ...charData({
          key: m.key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: m.c ?? 0,
        }),
        ...weaponData({
          key: weapon[m.key]!,
          level: 90,
          ascension: 6,
          refinement: 1,
          location: m.key,
          lock: false,
        }),
        ...artifactsData([]),
        ...(m.atk ? [ownBuff.premod.atk.add(m.atk)] : [])
      )
    ),
    ...members.flatMap((m, i) =>
      Object.entries(m.conds ?? {}).map(([name, value]) =>
        conditionalEntries(
          m.key as never,
          String(i) as never,
          null
        )(name, value)
      )
    ),
    ...pandoContextEntries({
      memberKeys: keys as never,
      activeMember: '0' as never,
    }),
    enemyDebuff.reaction.cata.add(''),
    enemyDebuff.reaction.amp.add(''),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add(crit),
  ])
}
type Calc = ReturnType<typeof build>
const at = (calc: Calc, src = '0') => calc.withTag({ src })
function listingNames(calc: Calc) {
  return calc
    .listFormulas(own.listing.formulas)
    .map((x) => (x.tag as { name?: string }).name)
}
function hit(calc: Calc, name: string) {
  const read = calc
    .listFormulas(own.listing.formulas)
    .find((x) => (x.tag as { name?: string }).name === name)
  if (!read) throw new Error(`no listing ${name}`)
  return calc.compute(read).val as number
}
const read = (calc: Calc, node: never) => calc.compute(node).val as number
const transRead = (calc: Calc, trans: string, name = 'x') =>
  calc.withTag({ trans, ele: 'electro', name })

// attendant list values are 1-based: royalGuard = 1, cleaner = 2.
const ROYAL = 1
const CLEANER = 2

describe('Danica (10000147)', () => {
  test('(1) default/cond off: no form listings, teammate numbers unchanged', () => {
    const calc = build([{ key: 'Danica', c: 6 }, { key: 'Odette' }])
    const names = listingNames(at(calc))
    for (const n of ['normal_0', 'charged_final', 'skill', 'burst_hit1Dmg'])
      expect(names).toContain(n)
    for (const n of [
      'skill_protectStellarconductDmg',
      'skill_purgeStellarconductDmg',
      'skill_coordinatedDmg',
      'skill_anchorNormal_0',
      'burst_hit1StellarconductDmg',
    ])
      expect(names).not.toContain(n)
    const solo = at(build([{ key: 'Odette' }]))
    const odette = at(calc, '1')
    expect(read(odette, own.final.atk as never)).toBeCloseTo(
      read(solo, own.final.atk as never),
      9
    )
    expect(read(odette, own.final.critDMG_ as never)).toBeCloseTo(
      read(solo, own.final.critDMG_ as never),
      9
    )
    // P3 is a passive: only baseDmg_ is nonzero with conds off, and only
    // for Stellar-Conduct (text names no Stellar Swirl).
    const danicaAtk = read(at(calc), own.final.atk as never)
    const odetteAtk = read(odette, own.final.atk as never)
    const expected =
      Math.min(0.00007 * danicaAtk, 0.14) + Math.min(0.00007 * odetteAtk, 0.14)
    expect(
      read(transRead(odette, 'stellarconduct'), own.trans.baseDmg_ as never)
    ).toBeCloseTo(expected, 9)
    expect(
      read(transRead(odette, 'stellarswirl'), own.trans.baseDmg_ as never)
    ).toBeCloseTo(Math.min(0.00007 * odetteAtk, 0.14), 9)
    expect(
      read(transRead(odette, 'stellarconduct'), own.trans.specialDmg_ as never)
    ).toBeCloseTo(0, 9)
  })

  test('(2) Attendant forms: royalGuard Protect+shield, cleaner Purge', () => {
    const royal = at(
      build([{ key: 'Danica', conds: { attendant: ROYAL, stormAnchor: 1 } }])
    )
    const royalNames = listingNames(royal)
    expect(royalNames).toContain('skill_protectStellarconductDmg')
    expect(royalNames).not.toContain('skill_purgeStellarconductDmg')
    expect(royalNames).toContain('skill_coordinatedDmg')
    expect(royalNames).toContain('skill_anchorNormal_0')
    // Shield: electro variant is 2.5x the plain listing.
    expect(hit(royal, 'skill_shieldElectro')).toBeCloseTo(
      2.5 * hit(royal, 'skill_shield'),
      6
    )
    const cleaner = at(
      build([{ key: 'Danica', conds: { attendant: CLEANER, stormAnchor: 1 } }])
    )
    const cleanerNames = listingNames(cleaner)
    expect(cleanerNames).toContain('skill_purgeStellarconductDmg')
    expect(cleanerNames).not.toContain('skill_protectStellarconductDmg')
    expect(hit(cleaner, 'skill_purgeStellarconductDmg')).toBeGreaterThan(0)
    // Radiance gates the Q Stellar hits only.
    const rad = at(build([{ key: 'Danica', conds: { radianceSc: 1 } }]))
    expect(listingNames(rad)).toContain('burst_hit1StellarconductDmg')
    expect(listingNames(rad)).toContain('burst_hit5StellarconductDmg')
    expect(read(rad, own.common.radianceSc as never)).toBe(1)
  })

  test('(3) Q Royal flat ATK: ratio of premod ATK, cap 400 at Lv.10', () => {
    const team = (conds: Record<string, number>, atk = 0): Member[] => [
      { key: 'Danica', conds, atk },
      { key: 'Odette' },
    ]
    const off = build(team({ attendant: ROYAL }))
    const on = build(team({ attendant: ROYAL, afterBurst: 1 }))
    const gain =
      read(at(on, '1'), own.final.atk as never) -
      read(at(off, '1'), own.final.atk as never)
    // Danica premod ATK (no artifacts) x 10% Lv.10 ratio, under cap.
    const danicaPremod = read(at(off), own.premod.atk as never)
    expect(gain).toBeCloseTo(Math.min(0.1 * danicaPremod, 400), 6)
    // Huge ATK: capped at exactly 400.
    const cappedOff = build(team({ attendant: ROYAL }, 10000))
    const cappedOn = build(team({ attendant: ROYAL, afterBurst: 1 }, 10000))
    expect(
      read(at(cappedOn, '1'), own.final.atk as never) -
        read(at(cappedOff, '1'), own.final.atk as never)
    ).toBeCloseTo(400, 6)
    // Cleaner Q buff must not touch ordinary dmg_ or the Protect hit.
    const cleanerOff = at(
      build([{ key: 'Danica', conds: { attendant: CLEANER } }])
    )
    const cleanerOn = at(
      build([{ key: 'Danica', conds: { attendant: CLEANER, afterBurst: 1 } }])
    )
    expect(hit(cleanerOn, 'skill_purgeStellarconductDmg')).toBeGreaterThan(
      hit(cleanerOff, 'skill_purgeStellarconductDmg')
    )
    expect(hit(cleanerOn, 'normal_0')).toBeCloseTo(
      hit(cleanerOff, 'normal_0'),
      9
    )
    expect(read(cleanerOn, own.premod.dmg_ as never)).toBeCloseTo(
      read(cleanerOff, own.premod.dmg_ as never),
      9
    )
  })

  test('(4) P1 shred, P2 stacks, P3 cap', () => {
    const anchor = build([
      { key: 'Danica', conds: { stormAnchor: 1 } },
      { key: 'Odette' },
    ])
    const res = (calc: Calc, ele: string) =>
      read(calc.withTag({ ele }), enemyDebuff.common.preRes as never)
    expect(res(anchor, 'electro')).toBeCloseTo(0.1 - 0.15, 9)
    expect(res(anchor, 'cryo')).toBeCloseTo(0.1, 9)
    const rad = build([
      { key: 'Danica', conds: { stormAnchor: 1, radianceSc: 1 } },
      { key: 'Odette' },
    ])
    expect(res(rad, 'electro')).toBeCloseTo(0.1 - 0.3, 9)
    expect(res(rad, 'cryo')).toBeCloseTo(0.1 - 0.3, 9)
    // P2: Cleaner ATK SPD 20%/stack capped at 3 stacks; Royal ATK +20%.
    const spd = (stacks: number) =>
      read(
        at(
          build([
            {
              key: 'Danica',
              conds: { attendant: CLEANER, purgeStacks: stacks },
            },
          ])
        ),
        own.premod.atkSPD_ as never
      )
    expect(spd(2)).toBeCloseTo(0.4, 9)
    expect(spd(9)).toBeCloseTo(0.6, 9)
    const royalAtk = read(
      at(build([{ key: 'Danica', conds: { attendant: ROYAL } }])),
      own.final.atk as never
    )
    const plainAtk = read(
      at(build([{ key: 'Danica' }])),
      own.final.atk as never
    )
    expect(royalAtk).toBeGreaterThan(plainAtk)
    // P3 cap 14% at high ATK.
    const big = at(build([{ key: 'Danica', atk: 5000 }]))
    expect(
      read(transRead(big, 'stellarconduct'), own.trans.baseDmg_ as never)
    ).toBeCloseTo(0.14, 9)
  })

  test('(5) C1 doubles Q buffs; C2 Chorus 500% total, never 80+500', () => {
    const team = (c: number, conds: Record<string, number>): Member[] => [
      { key: 'Danica', c, conds, atk: 10000 },
      { key: 'Odette' },
    ]
    const c0 = build(team(0, { attendant: ROYAL, afterBurst: 1 }))
    const c1 = build(team(1, { attendant: ROYAL, afterBurst: 1 }))
    const base = build(team(0, { attendant: ROYAL }))
    const gain = (calc: Calc) =>
      read(at(calc, '1'), own.final.atk as never) -
      read(at(base, '1'), own.final.atk as never)
    expect(gain(c0)).toBeCloseTo(400, 6)
    expect(gain(c1)).toBeCloseTo(800, 6)
    // Chorus flat: teammate 80% of Danica final ATK; Danica Cleaner
    // total 500% (80 team + 420 top-up), pinned via dmgInc reads.
    const chorus = build([
      { key: 'Danica', c: 2, conds: { attendant: CLEANER, stormAnchor: 1 } },
      { key: 'Odette' },
    ])
    const danicaAtk = read(at(chorus), own.final.atk as never)
    expect(
      read(
        transRead(at(chorus, '1'), 'stellarconduct'),
        own.trans.dmgInc as never
      )
    ).toBeCloseTo(0.8 * danicaAtk, 6)
    expect(
      read(transRead(at(chorus), 'stellarconduct'), own.trans.dmgInc as never)
    ).toBeCloseTo(5 * danicaAtk, 6)
    // Royal Danica gets only the 80% team share.
    const chorusRoyal = build([
      { key: 'Danica', c: 2, conds: { attendant: ROYAL, stormAnchor: 1 } },
    ])
    const royalAtk = read(at(chorusRoyal), own.final.atk as never)
    expect(
      read(
        transRead(at(chorusRoyal), 'stellarconduct'),
        own.trans.dmgInc as never
      )
    ).toBeCloseTo(0.8 * royalAtk, 6)
    // C2 Purge listing is exactly 150% of the base Purge hit.
    const c2 = at(
      build([{ key: 'Danica', c: 2, conds: { attendant: CLEANER } }])
    )
    expect(
      hit(c2, 'skill_purgeC2StellarconductDmg') /
        hit(c2, 'skill_purgeStellarconductDmg')
    ).toBeCloseTo(1.5, 9)
  })

  test('(6) C6 Elevation party-wide; Royal SC dmg_ active-only; Cleaner CRIT Purge-only', () => {
    const c6 = build([
      { key: 'Danica', c: 6, conds: { stormAnchor: 1, attendant: ROYAL } },
      { key: 'Odette' },
    ])
    for (const src of ['0', '1'])
      expect(
        read(
          transRead(at(c6, src), 'stellarconduct'),
          own.trans.specialDmg_ as never
        )
      ).toBeCloseTo(0.15, 9)
    // Anchor off: no Elevation.
    const c6Off = build([{ key: 'Danica', c: 6 }, { key: 'Odette' }])
    expect(
      read(
        transRead(at(c6Off, '1'), 'stellarconduct'),
        own.trans.specialDmg_ as never
      )
    ).toBeCloseTo(0, 9)
    // Royal C6: Danica is active (member 0) and receives the SC dmg_;
    // teammate does not. Value = 10%/1000 ATK cap 40%.
    const danicaAtk = read(at(c6), own.final.atk as never)
    const expectedDmg_ = Math.min(0.1 * (danicaAtk / 1000), 0.4)
    expect(
      read(transRead(at(c6), 'stellarconduct'), own.premod.dmg_ as never)
    ).toBeCloseTo(expectedDmg_, 9)
    expect(
      read(transRead(at(c6, '1'), 'stellarconduct'), own.premod.dmg_ as never)
    ).toBeCloseTo(0, 9)
    // Cleaner C6 CRIT: Purge crit hit rises, ordinary crit hit and
    // global crit stats do not.
    const critOff = at(
      build([{ key: 'Danica', c: 0, conds: { attendant: CLEANER } }], 'crit')
    )
    const critOn = at(
      build([{ key: 'Danica', c: 6, conds: { attendant: CLEANER } }], 'crit')
    )
    expect(hit(critOn, 'skill_purgeStellarconductDmg')).toBeGreaterThan(
      hit(critOff, 'skill_purgeStellarconductDmg')
    )
    expect(hit(critOn, 'normal_0')).toBeCloseTo(hit(critOff, 'normal_0'), 9)
    expect(read(critOn, own.final.critDMG_ as never)).toBeCloseTo(
      read(critOff, own.final.critDMG_ as never),
      9
    )
  })

  test('(7) no bucket/move leak: trans writers stay out of ordinary stats', () => {
    const on = build([
      {
        key: 'Danica',
        c: 6,
        conds: {
          attendant: CLEANER,
          stormAnchor: 1,
          afterBurst: 1,
          radianceSc: 1,
          purgeStacks: 3,
        },
      },
      { key: 'Odette' },
    ])
    const off = build([{ key: 'Danica', c: 6 }, { key: 'Odette' }])
    // Ordinary dmg_/critDMG_ for the teammate unchanged by Danica conds.
    expect(read(at(on, '1'), own.premod.dmg_ as never)).toBeCloseTo(
      read(at(off, '1'), own.premod.dmg_ as never),
      9
    )
    expect(read(at(on, '1'), own.final.critDMG_ as never)).toBeCloseTo(
      read(at(off, '1'), own.final.critDMG_ as never),
      9
    )
    // Stellar Swirl gets no Danica baseDmg_/specialDmg_ (SC-only text).
    expect(
      read(
        transRead(at(on, '1'), 'stellarswirl'),
        own.trans.specialDmg_ as never
      )
    ).toBeCloseTo(0, 9)
    // Anchor NA is Electro: beats the physical NA at same talent level.
    const anchor = at(build([{ key: 'Danica', conds: { stormAnchor: 1 } }]))
    expect(hit(anchor, 'skill_anchorNormal_0')).toBeGreaterThan(0)
    expect(listingNames(anchor)).toContain('skill_anchorNormal_3')
  })
})
