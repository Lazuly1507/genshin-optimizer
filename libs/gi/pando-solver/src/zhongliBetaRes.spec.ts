import { objKeyMap } from '@genshin-optimizer/common/util'
import type { ArtifactSlotKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedArtifact, ICachedWeapon } from '@genshin-optimizer/gi/db'
import {
  artifactsData,
  beta7350Entry,
  charData,
  conditionalEntries,
  enemyDebuff,
  formulaCatalog,
  genshinCalculatorWithEntries,
  ownBuff,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from '@genshin-optimizer/gi/formula'
import { prune, traverse } from '@genshin-optimizer/pando/engine'
import { createSolverConfig } from './index'

/**
 * Why Zhongli DMG crashed the worker only with beta7350 on (and only
 * with the Empyrean Resonance tick on): the beta resonance shred
 * (`Zhongli.ts` `resonanceShred`) scales with `final.hp`, so enemy
 * `preRes` varies with the artifact candidates and the detached DMG
 * DAG's `custom('res', preRes)` node survives the main-thread global
 * prune into the worker. With beta off the shred is 0, `preRes` is a
 * constant, and prune folds `custom('res')` away before the worker --
 * the same reason HP/ATK objectives (no `postRes` in their DAG) never
 * crashed. The worker-side half (registry registration) is covered by
 * `optimizeWorker.spec.ts`.
 */
function prunedCustomOps(beta: boolean): string[] {
  const members = ['0', '1'] as const
  const calc = genshinCalculatorWithEntries([
    ...teamData(members),
    ...pandoContextEntries({ memberKeys: members, activeMember: '0' }),
    ...withMember(
      '0',
      ...charData({
        key: 'Zhongli',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...weaponData({
        key: 'WhiteTassel',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      }),
      ...artifactsData([])
    ),
    ...withMember(
      '1',
      ...charData({
        key: 'Chongyun',
        level: 90,
        talent: { auto: 10, skill: 10, burst: 10 },
        ascension: 6,
        constellation: 0,
      }),
      ...weaponData({
        key: 'FavoniusGreatsword',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      })
    ),
    enemyDebuff.common.lvl.add(90),
    enemyDebuff.common.preRes.add(0.1),
    ownBuff.common.critMode.add('avg'),
    beta7350Entry(beta),
    conditionalEntries('Zhongli' as never, '0', null)('skill', 1),
    conditionalEntries('Zhongli' as never, '0', null)('lithicUnity', 1),
    conditionalEntries(
      'Zhongli' as never,
      '0',
      null
    )('empyrean_resonance_icd', 1),
  ]).withTag({ src: '0' })

  const art = (slotKey: ArtifactSlotKey, hp: number): ICachedArtifact =>
    ({
      id: `${slotKey}-${hp}`,
      slotKey,
      setKey: 'TenacityOfTheMillelith',
      mainStatKey:
        slotKey === 'flower' ? 'hp' : slotKey === 'plume' ? 'atk' : 'atk_',
      mainStatVal: slotKey === 'flower' ? 4780 : 100,
      substats: [{ key: 'hp', value: hp }],
      level: 20,
      rarity: 5,
      location: '',
      lock: false,
    }) as ICachedArtifact
  const cfg = createSolverConfig({
    calc,
    frames: [
      {
        tag: formulaCatalog.Zhongli!['burst']!.dims['dmg']!,
        multiplier: 1,
      },
    ],
    statFilters: [],
    setFilter2: [],
    setFilter4: [],
    allowRainbow: true,
    weapons: [
      {
        id: 'w1',
        key: 'WhiteTassel',
        level: 90,
        ascension: 6,
        refinement: 1,
        location: '',
        lock: false,
      } as ICachedWeapon,
    ],
    // HP varies per candidate, so the beta shred (and preRes) does too.
    artsBySlot: objKeyMap(allArtifactSlotKeys, (slot) => [
      art(slot, 0),
      art(slot, 1000),
    ]),
    numWorkers: 1,
    numOfBuilds: 5,
    setProgress: () => {},
  })
  const pruned = prune(cfg.nodes, cfg.candidates, 'q', cfg.minimum, cfg.topN)
  const ops: string[] = []
  traverse(pruned.nodes, (n, visit) => {
    n.x.forEach(visit)
    n.br.forEach(visit)
    if (n.op === 'custom') ops.push(n.ex)
  })
  return ops
}

test('beta7350 on: custom(res) survives global prune into the worker', () => {
  expect(prunedCustomOps(true)).toContain('res')
})

test('beta7350 off: custom(res) folds to a constant before the worker', () => {
  expect(prunedCustomOps(false)).not.toContain('res')
})
