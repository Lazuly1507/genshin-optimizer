import type {
  CharacterKey,
  ElementKey,
  ElementWithPhyKey,
  MoveKey,
  RegionKey,
  WeaponTypeKey,
} from '@genshin-optimizer/gi/consts'
import { locCharKeyToCharKey } from '@genshin-optimizer/gi/consts'
import type { StatKey } from '@genshin-optimizer/gi/dm'
import type { CharacterDataGen } from '@genshin-optimizer/gi/stats'
import type { NumNode } from '@genshin-optimizer/pando/engine'
import { cmpGE, prod, subscript, sum } from '@genshin-optimizer/pando/engine'
import type { FormulaArg, Stat, TagMapNodeEntries } from '../util'
import { beta7350 } from '../common/conds'
import {
  allStatics,
  customDmg,
  customShield,
  listingItem,
  own,
  ownBuff,
  percent,
  team,
  readStat,
} from '../util'

export interface CharInfo {
  key: CharacterKey /* Might need to change this to CharacterSheetKey */
  ele: ElementKey
  weaponType: WeaponTypeKey
  region: RegionKey | ''
}
export function dataGenToCharInfo(
  data_gen: CharacterDataGen,
  travelerEle: ElementKey = 'anemo'
): CharInfo {
  return {
    key: locCharKeyToCharKey(data_gen.key, travelerEle),
    ele: data_gen.ele ?? travelerEle,
    weaponType: data_gen.weaponType,
    region: data_gen.region ?? '',
  }
}

/**
 * Lookup a 0-indexed skillParam table with a 1-indexed GOOD/UI talent
 * (`own.char.auto` / `skill` / `burst`). Matches WR `total.*Index = talent - 1`
 * and ZZZ `sum(own.char[ability], -1)`. Keep `own.char.*` as the displayed level.
 */
export function talentSubscript(talent: NumNode, table: number[]): NumNode {
  return subscript(sum(talent, -1), table)
}

const talentByMove = {
  normal: own.char.auto,
  charged: own.char.auto,
  plunging: own.char.auto,
  skill: own.char.skill,
  burst: own.char.burst,
} as const

function inferHitEle(
  info: CharInfo,
  move: Exclude<MoveKey, 'elemental'>,
  ele?: ElementWithPhyKey
): ElementWithPhyKey | undefined {
  if (ele) return ele
  switch (move) {
    case 'skill':
    case 'burst':
      return info.ele
    default:
      switch (info.weaponType) {
        case 'catalyst':
          return info.ele
        case 'bow':
          return 'physical'
      }
  }
  return undefined
}

export function dmg(
  name: string,
  info: CharInfo,
  stat: Stat,
  levelScaling: number[],
  move: Exclude<MoveKey, 'elemental'>,
  arg: { ele?: ElementWithPhyKey; baseMulti?: NumNode } & FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  const ele = inferHitEle(info, move, arg.ele)
  const talentMulti = percent(talentSubscript(talentByMove[move], levelScaling))
  const base = prod(
    own.final[stat],
    talentMulti,
    ...(arg.baseMulti ? [arg.baseMulti] : [])
  )
  return customDmg(name, ele, move, base, arg, ...extra)
}

/**
 * WR `splitScaleDmgNode`: one hit scaled by several stats (ATK+EM, …).
 * Formula-local `premod` overlays go in `...extra` (name-scoped). Do not overlay
 * `premod.atk_`/`hp_`/`def_` — fold that into the base instead.
 */
export function splitScaleDmg(
  name: string,
  info: CharInfo,
  stats: Stat[],
  levelScalings: number[][],
  move: Exclude<MoveKey, 'elemental'>,
  arg: { ele?: ElementWithPhyKey; baseMulti?: NumNode } & FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  const ele = inferHitEle(info, move, arg.ele)
  const talent = talentByMove[move]
  const { final } = own
  const base = sum(
    ...stats.map((stat, i) =>
      prod(
        final[stat],
        percent(talentSubscript(talent, levelScalings[i]!)),
        ...(arg.baseMulti ? [arg.baseMulti] : [])
      )
    )
  )
  return customDmg(name, ele, move, base, arg, ...extra)
}

export function shield(
  name: string,
  stat: Stat,
  tlvlMulti: number[],
  flat: number[],
  talent: 'auto' | 'skill' | 'burst',
  arg: { ele?: ElementKey } & FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  const lvl = own.char[talent]
  return customShield(
    name,
    arg.ele,
    sum(
      prod(percent(talentSubscript(lvl, tlvlMulti)), own.final[stat]),
      talentSubscript(lvl, flat)
    ),
    arg,
    ...extra
  )
}

export function fixedShield(
  name: string,
  base: Stat,
  percent: number | NumNode,
  flat: number | NumNode,
  arg: { ele?: ElementKey } & FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  return customShield(
    name,
    arg.ele,
    sum(prod(percent, own.final[base]), flat),
    arg,
    ...extra
  )
}

const baseStats = new Set(['atk', 'def', 'hp'])

/**
 * Enlightened (启玄) characters in beta 7.3.50. Same list as
 * libs/gi/sheets/src/Characters/beta.ts enlightenedCharKeys
 * (Pingmo/Qingping included as recipients; no formula sheet yet).
 * Written as `own.common.enlightened`; read `target.common.enlightened`
 * to gate recipient-scoped buffs (e.g. Empyrean Sojourn beta 4pc).
 */
const enlightenedCharKeys = new Set<CharacterKey>([
  'Xiao',
  'Zhongli',
  'Chongyun',
  'Ganyu',
  'Keqing',
  'HuTao',
  'Yanfei',
  'Yelan',
  'Shenhe',
  'Xianyun',
  'Pingmo',
  'Qingping',
])
const enlightenedYang = new Set<CharacterKey>([
  'Chongyun',
  'Ganyu',
  'HuTao',
  'Keqing',
  'Xiao',
  'Yanfei',
  'Zhongli',
  'Pingmo',
])
const enlightenedYin = new Set<CharacterKey>([
  'Qingping',
  'Shenhe',
  'Xianyun',
  'Yelan',
  'Zhongli',
  'Pingmo',
])

// Gated by the global beta flag: every Accord/Grand Accord node flows
// through accordActive (grandAccordBase inherits it), so beta7350 = 0
// restores official 7.3.0 exactly, even with both factions in the team.
export const accordActive = prod(
  beta7350.ifOn(1),
  cmpGE(team.common.enlightenedYang.sum, 1, 1, 0),
  cmpGE(team.common.enlightenedYin.sum, 1, 1, 0)
)

// BETA ASSUMPTION: two dual-faction characters (Pingmo + Zhongli) satisfy
// Grand Accord. The CHS text only requires 另一名拥有与之相反的启玄特性的角色
// (another character with the opposite trait) and never excludes
// dual-faction characters or requires a single-faction one.
export const grandAccordBase = prod(accordActive, cmpGE(team.common.enlightened.sum, 2, 1, 0))

/** WR `flags.isMoonsign`. Written as `own.common.moonsign`; read `team.common.moonsign`. */
const moonsignCharKeys = new Set<CharacterKey>([
  'Aino',
  'Columbina',
  'Flins',
  'Illuga',
  'Ineffa',
  'Jahoda',
  'Lauma',
  'Linnea',
  'Nefer',
  'Zibai',
])

export function entriesForChar(
  { key, ele, weaponType, region }: CharInfo,
  { lvlCurves, ascensionBonus, baseStats: innateStats }: CharacterDataGen
): TagMapNodeEntries {
  const specialized = new Set(Object.keys(ascensionBonus))
  specialized.delete('atk')
  specialized.delete('def')
  specialized.delete('hp')

  const { ascension } = own.char
  return [
    // Stats
    ...lvlCurves.map(({ key, base, curve }) =>
      ownBuff.base[key].add(prod(base, allStatics('static')[curve]))
    ),
    ...Object.entries(ascensionBonus).map(([key, values]) =>
      (baseStats.has(key)
        ? ownBuff.base[key as 'atk' | 'def' | 'hp']
        : readStat(ownBuff.premod, key)
      ).add(subscript(ascension, values))
    ),
    // WR `baseStats` (e.g. Lauma/Nefer innate EM). Skip def to match dataUtil.
    ...Object.entries(innateStats ?? {})
      .filter(([stat, value]) => (stat as string) !== 'def' && value)
      .map(([stat, value]) =>
        (baseStats.has(stat)
          ? ownBuff.base[stat as 'atk' | 'def' | 'hp']
          : readStat(ownBuff.premod, stat as StatKey)
        ).add(value)
      ),

    // Constants
    ownBuff.common.weaponType.add(weaponType),
    ownBuff.char.ele.add(ele),
    ownBuff.char.charKey.add(key),

    // Counters
    ownBuff.common.count[ele].add(1),
    ...(region !== '' ? [ownBuff.common.count[region].add(1)] : []),
    ...(moonsignCharKeys.has(key) ? [ownBuff.common.moonsign.add(1)] : []),
    ...(enlightenedCharKeys.has(key)
      ? [ownBuff.common.enlightened.add(1)]
      : []),
    ...(enlightenedYang.has(key) ? [ownBuff.common.enlightenedYang.add(1)] : []),
    ...(enlightenedYin.has(key) ? [ownBuff.common.enlightenedYin.add(1)] : []),

    // Listing (formulas)
    ownBuff.listing.formulas.add(listingItem(own.final.hp)),
    ownBuff.listing.formulas.add(listingItem(own.final.atk)),
    ownBuff.listing.formulas.add(listingItem(own.final.def)),
    ownBuff.listing.formulas.add(listingItem(own.final.eleMas)),
    ownBuff.listing.formulas.add(listingItem(own.final.enerRech_)),
    ownBuff.listing.formulas.add(listingItem(own.common.cappedCritRate_)),
    ownBuff.listing.formulas.add(listingItem(own.final.critDMG_)),
    ownBuff.listing.formulas.add(listingItem(own.final.heal_)),
    ownBuff.listing.formulas.add(listingItem(own.final.dmg_[ele])),
    ownBuff.listing.formulas.add(listingItem(own.final.dmg_.physical)),

    // Specialized stats, items here are sheet-specific data (i.e., `sheet:<key>`)
    // Read from `ownBuff` to include only sheet's contribution.
    ...[...specialized].map((stat) =>
      ownBuff.char.specialized.add(readStat(ownBuff.premod, stat).sheet(key))
    ),
  ]
}
