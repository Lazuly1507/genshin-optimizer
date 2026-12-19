import { objKeyMap } from '@genshin-optimizer/common/util'
import type {
  ArtifactSlotKey,
  CharacterKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import type { ResonanceTicks, Tag } from '@genshin-optimizer/gi/formula'
import {
  artifactsData,
  charData,
  enemyDebuff,
  formulaCatalog,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  resonanceEntries,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { compile } from '@genshin-optimizer/pando/engine'
import { createSolverConfig, StatFilterTagToTag } from './index'

// Generate consumes the CharCalcProvider calc, so the resonance ticks it
// injects must move the detached solver nodes by the exact WR amounts.
const members = ['0', '1', '2', '3'] as const
const art = (slotKey: ArtifactSlotKey): ICachedArtifact =>
  ({
    id: `${slotKey}-a`,
    slotKey,
    setKey: 'GladiatorsFinale',
    mainStatKey:
      slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
    mainStatVal: 100,
    // eleMas key must exist on candidates for the EM frame to compile
    substats: [{ key: 'eleMas', value: 0 }],
    level: 20,
    rarity: 5,
    location: '',
    lock: false,
  }) as ICachedArtifact

function solverScore(
  party: CharacterKey[],
  ticks: Partial<ResonanceTicks>,
  tag: Tag
): number {
  const srcs = members.slice(0, party.length)
  const calc = genshinCalculatorWithEntries([
    ...teamData(srcs),
    ...party.flatMap((key, i) =>
      withMember(
        srcs[i]!,
        ...charData({
          key,
          level: 80,
          talent: { auto: 8, skill: 8, burst: 8 },
          ascension: 6,
          constellation: 0,
        }),
        ...(i === 0
          ? [
              ...weaponData({
                key: 'FavoniusGreatsword',
                level: 90,
                ascension: 6,
                refinement: 1,
                location: '',
                lock: false,
              }),
              ...artifactsData([]),
            ]
          : [])
      )
    ),
    enemyDebuff.common.lvl.add(100),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    ...pandoContextEntries({ memberKeys: srcs, activeMember: '0' }),
    ...resonanceEntries(ticks),
  ]).withTag({ src: '0' })
  const artsBySlot = objKeyMap(allArtifactSlotKeys, (s) => [art(s)])
  const cfg = createSolverConfig({
    calc,
    frames: [{ tag, multiplier: 1 }],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: 'FavoniusGreatsword',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      } as ICachedWeapon,
    ],
    artsBySlot,
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
  const evaluate = compile(cfg.nodes, 'q', cfg.candidates.length)
  return evaluate(cfg.candidates.map((c) => c[0]))[0]!
}

describe('resonance ticks reach the optimizer', () => {
  // 2 Geo + 2 Cryo: Enduring Rock and Shattering Ice both active
  const party: CharacterKey[] = ['Noelle', 'Ningguang', 'Kaeya', 'Chongyun']
  const skill = () => formulaCatalog.Noelle!['skill']!.dims['dmg']!

  test('hasShield / geoResShred / enemyFrozen move skill DMG exactly', () => {
    const off = solverScore(party, {}, skill())
    expect(off).toBeGreaterThan(0)
    // +15% DMG bucket on a build with no other DMG bonus
    expect(solverScore(party, { hasShield: true }, skill()) / off).toBeCloseTo(
      1.15,
      6
    )
    // Enemy Geo RES 10% -> -10%: RES multiplier 0.9 -> 1.05
    expect(
      solverScore(party, { geoResShred: true }, skill()) / off
    ).toBeCloseTo(1.05 / 0.9, 6)
    // CRIT Rate 5% -> 20% at 50% CRIT DMG, average crit
    expect(
      solverScore(party, { enemyFrozen: true }, skill()) / off
    ).toBeCloseTo(1.1 / 1.025, 6)
  })

  test('dendro ticks move optimized EM by 30/20, 3-member party gets none', () => {
    const em = StatFilterTagToTag({ qt: 'final', q: 'eleMas' })
    const dendro: CharacterKey[] = ['Noelle', 'Collei', 'Tighnari', 'Lisa']
    const base = solverScore(dendro, {}, em)
    expect(solverScore(dendro, { nearbyDendro1: true }, em) - base).toBe(30)
    expect(solverScore(dendro, { nearbyDendro2: true }, em) - base).toBe(20)
    const trio = dendro.slice(0, 3)
    expect(
      solverScore(trio, { nearbyDendro1: true, nearbyDendro2: true }, em)
    ).toBe(solverScore(trio, {}, em))
    expect(base - solverScore(trio, {}, em)).toBe(50)
  })
})
