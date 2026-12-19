import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import { beta7350Entry } from './data/common/conds'
import { conditionalEntries, own, ownBuff } from './data/util'
import {
  evaluateBetaCalculationAudit,
  formatBetaCalculationAuditMismatch,
} from './betaCalculationAudit'
import { genshinCalculatorWithEntries } from './index'
import {
  artifactsData,
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from './util'

// Beta 7.3.50 Empyrean Sojourn 4pc: nearby Enlightened party members
// gain 30% All Elemental DMG Bonus for 10s on Skill/Burst hit (manual
// tick, default off), same-name sets do not stack. Xiao (Enlightened)
// equips the set, Chongyun is an Enlightened recipient, Amber is not.
// The set exists live in 7.3.0 (+25% Skill/Burst); only the +30% team
// effect is beta, gated on beta7350 alone (no Accord in the raw text).
// Beta OFF with the tick on must give exactly 0 of it, +25% intact.
const char = (key: string) =>
  ({
    key,
    level: 90,
    talent: { auto: 1, skill: 1, burst: 1 },
    ascension: 6,
    constellation: 0,
  }) as ICharacter

const weapon = (key: string) =>
  ({
    key,
    level: 90,
    ascension: 6,
    refinement: 1,
    location: '',
    lock: false,
  }) as IWeapon

function calcWith(tickOn: boolean, secondEquipper = false, beta = true) {
  const fourPc = artifactsData(
    Array.from({ length: 4 }, () => ({
      set: 'EmpyreanSojourn' as const,
      stats: [],
    }))
  )
  const data = [
    ...teamData(['0', '1', '2']),
    ...pandoContextEntries({ memberKeys: ['0', '1', '2'], activeMember: '0' }),
    ...withMember(
      '0',
      ...charData(char('Xiao')),
      ...weaponData(weapon('FavoniusLance')),
      ...fourPc
    ),
    ...withMember(
      '1',
      ...charData(char('Chongyun')),
      ...weaponData(weapon('FavoniusWarbow')),
      ...(secondEquipper ? fourPc : artifactsData([]))
    ),
    ...withMember(
      '2',
      ...charData(char('Amber')),
      ...weaponData(weapon('FavoniusWarbow')),
      ...artifactsData([])
    ),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(beta),
    ...(tickOn
      ? [
          conditionalEntries('EmpyreanSojourn', '0', null)('set4Beta', 1),
          ...(secondEquipper
            ? [conditionalEntries('EmpyreanSojourn', '1', null)('set4Beta', 1)]
            : []),
        ]
      : []),
  ]
  return genshinCalculatorWithEntries(data)
}

const dmg = (
  calc: ReturnType<typeof calcWith>,
  member: string,
  ele: 'cryo' | 'pyro' | 'anemo' | 'physical'
) => calc.withTag({ src: member }).compute(own.premod.dmg_[ele]).val

describe('Empyrean Sojourn beta 7.3.50 4pc team buff', () => {
  const off = calcWith(false)
  const on = calcWith(true)

  it('tick on: Enlightened recipient gains +30% elemental DMG', () => {
    const audit = evaluateBetaCalculationAudit(on.withTag({ src: '1' }), {
      id: 'empyrean-sojourn.beta-4pc.enlightened-dmg-bonus',
      source: {
        entityId: '15050',
        version: '7.3.50',
        locale: 'en',
        path: 'setEffects.4',
        text: "Increases the equipping character's Elemental Skill and Elemental Burst DMG by 25%. [Beta 7.3.50 — Unreleased, not in official 7.3.0] Nearby Enlightened party members gain a 30% All Elemental DMG Bonus for 10s when the equipping character's Elemental Skill or Elemental Burst hits an opponent. This effect can trigger even when the equipping character is off-field. DMG bonuses from Artifact Sets with the same name do not stack.",
      },
      formula: own.premod.dmg_.cryo,
      expected: 0.3,
      tolerance: 1e-12,
    })
    expect(audit.matches, formatBetaCalculationAuditMismatch(audit)).toBe(true)
    expect(dmg(on, '1', 'cryo') - dmg(off, '1', 'cryo')).toBeCloseTo(0.3)
    expect(dmg(on, '1', 'pyro') - dmg(off, '1', 'pyro')).toBeCloseTo(0.3)
  })

  it('tick on: Enlightened equipping character is included', () => {
    expect(dmg(on, '0', 'anemo') - dmg(off, '0', 'anemo')).toBeCloseTo(0.3)
  })

  it('tick on: non-Enlightened recipient gains 0', () => {
    expect(dmg(on, '2', 'pyro') - dmg(off, '2', 'pyro')).toBeCloseTo(0)
  })

  it('tick on: Physical DMG does not leak', () => {
    expect(dmg(on, '1', 'physical') - dmg(off, '1', 'physical')).toBeCloseTo(0)
    expect(dmg(on, '0', 'physical') - dmg(off, '0', 'physical')).toBeCloseTo(0)
  })

  it('official 4pc Skill/Burst +25% and 2pc ER +20% unchanged', () => {
    const xiao = off.withTag({ src: '0' })
    expect(xiao.compute(own.premod.dmg_.skill).val).toBeCloseTo(0.25)
    expect(xiao.compute(own.premod.dmg_.burst).val).toBeCloseTo(0.25)
    expect(xiao.compute(own.premod.enerRech_).val).toBeGreaterThanOrEqual(0.2)
  })

  it('beta7350 OFF: tick on gives 0 of the +30%, live +25% remains', () => {
    const official = calcWith(true, false, false)
    const officialOff = calcWith(false, false, false)
    expect(dmg(official, '1', 'cryo') - dmg(officialOff, '1', 'cryo')).toBe(0)
    expect(dmg(official, '0', 'anemo') - dmg(officialOff, '0', 'anemo')).toBe(0)
    const xiao = official.withTag({ src: '0' })
    expect(xiao.compute(own.premod.dmg_.skill).val).toBeCloseTo(0.25)
    expect(xiao.compute(own.premod.dmg_.burst).val).toBeCloseTo(0.25)
  })

  it('same-name sets do not stack (two equippers, both ticks on)', () => {
    const two = calcWith(true, true)
    expect(dmg(two, '1', 'cryo') - dmg(off, '1', 'cryo')).toBeCloseTo(0.3)
  })
})
