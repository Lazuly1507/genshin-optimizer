import { tag } from '@genshin-optimizer/game-opt/engine'
import { allWeaponKeys } from '@genshin-optimizer/gi/consts'
import type {
  ArtifactSetKey,
  ElementKey,
  ElementWithPhyKey,
  LunarReactionKey,
  MoveKey,
  StellarReactionKey,
} from '@genshin-optimizer/gi/consts'
import type { StatKey } from '@genshin-optimizer/gi/dm'
import type { NumNode, StrNode } from '@genshin-optimizer/pando/engine'
import { cmpGE, prod } from '@genshin-optimizer/pando/engine'
import type { Sheet, Stat } from './listing'
import type { Read } from './read'
import { reader } from './read'
import { own, ownBuff, teamBuff } from './tag'
import type { TagMapNodeEntries, TagMapNodeEntry } from './tagMapType'

// Use `registerArt` for artifacts
export function register(
  sheet: Exclude<Sheet, ArtifactSetKey>,
  ...data: (TagMapNodeEntry | TagMapNodeEntries)[]
): TagMapNodeEntries {
  const isWeapon = (allWeaponKeys as readonly string[]).includes(sheet)
  const internal = ({ tag: entryTag, value }: TagMapNodeEntry): TagMapNodeEntries => {
    // Sheet-specific `enemy` stats adds to `enemyDeBuff` instead
    if (entryTag.et === 'enemy') entryTag = { ...entryTag, et: 'enemyDeBuff' }
    // Keep addOnce / stackToken channels on the non-stack group sheet.
    if (entryTag.qt === 'stackIn' || entryTag.qt === 'stackTmp' || entryTag.qt === 'stackOut')
      return [{ tag: entryTag, value }]
    const specific = { tag: { ...entryTag, sheet }, value }
    if (!isWeapon) return [specific]
    // Weapon optimization: the calc only rereads the equipped weapon's
    // sheet into `agg`, so candidate weapons were invisible to the
    // solver (every weapon scored identically). Mirror artifacts: also
    // register under the shared `weapon` sheet, gated by the weapon
    // count read the solver detaches into candidate keys. String
    // entries (listing identity/element) stay sheet-specific only.
    if (value.op === 'const' && typeof value.ex === 'string')
      return [specific]
    let gated = value
    if (
      gated.op === 'reread' ||
      ((gated.op === 'tag' || gated.op === 'read') &&
        !entryTag.et?.endsWith('Buff'))
    )
      gated = { ...gated, tag: { ...gated.tag, sheet } }
    else gated = tag(gated as NumNode, { sheet })
    return [
      specific,
      {
        tag: { ...entryTag, sheet: 'weapon' as Sheet },
        value: cmpGE(own.common.count.sheet(sheet as never), 1, gated as NumNode),
      },
    ]
  }
  return data.flatMap((data) =>
    Array.isArray(data) ? data.flatMap(internal) : internal(data)
  )
}

export type FormulaArg = {
  team?: boolean // true if applies to every member, and false (default) if applies only to self
  cond?: string | StrNode
}

export function customDmg(
  name: string,
  eleOverride: ElementWithPhyKey | undefined,
  move: MoveKey,
  base: NumNode,
  { team, cond = 'infer' }: FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  return registerFormula(
    name,
    team,
    'dmg',
    tag(cond, { move, ...(eleOverride ? { ele: eleOverride } : {}) }),
    ownBuff.formula.base.add(base),
    ownBuff.prep.ele.add(eleOverride ?? own.reaction.infusion),
    ...extra
  )
}

/**
 * Direct Lunar/Stellar hit (M3.7a, WR `lunarDmgNode` / `stellarDmgNode`
 * with a stat base; the formula itself is in `common/prep.ts`).
 *
 * `base` is `talent multiplier x stat`, with any WR `specialMultiplier`
 * folded in — NOT the direct reaction multiplier (3 / 1 / 1.6 / Stellar
 * `1 + _mult_`), the `6EM` curve, Reaction Bonus, `baseDmg_` /
 * `specialDmg_`, flat, CRIT or RES: `formula.special` applies each of
 * those exactly once. `ele` is the element dealt / resist element (WR
 * `resist` / `eleVariant`: Stellar-Conduct electro or cryo, Stellar
 * Swirl anemo or cryo), so RES and element CRIT follow it; `move` is
 * display/identity only, since WR reads no move DMG% or move CRIT into a
 * special hit. One `name` per element variant — a shared name would sum
 * both variants' bases into each listing. Bucket writers
 * (`trans.baseDmg_` etc.) belong at kit top level with a `trans` tag,
 * never in `extra` (which stamps this listing's `name`) and never as
 * `teamBuff.formula.special`. Listing-local WR `additional` overlays DO
 * belong in `extra` — a flat, a `name`+reaction `dmg_` (Zibai C1) or a
 * plain named CRIT writer (Linnea C2) — and are gathered under this
 * listing's name only since M3.7c; never give one a `move` tag, the
 * reaction reads erase `move` and it would go dead. The eight Lunar kits
 * are migrated onto this (M3.7b); Stellar kits are not yet.
 */
export function customSpecial(
  name: string,
  trans: LunarReactionKey | StellarReactionKey,
  ele: ElementWithPhyKey,
  move: MoveKey,
  base: NumNode,
  { cond = 'infer' }: Pick<FormulaArg, 'cond'> = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  return registerFormula(
    name,
    undefined,
    'special',
    tag(cond, { move, ele, trans }),
    ownBuff.formula.base.add(base),
    ownBuff.prep.ele.add(ele),
    ...extra
  )
}

export function customShield(
  name: string,
  ele: ElementKey | undefined,
  base: NumNode,
  { team, cond = 'infer' }: FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  switch (ele) {
    case undefined:
      break
    case 'geo':
      base = prod(tag(1.5, reader.geo.tag), base)
      break
    default:
      base = prod(tag(2.5, reader[ele].tag), base)
  }

  return registerFormula(
    name,
    team,
    'shield',
    ele ? tag(cond, { ele }) : cond,
    ownBuff.formula.base.add(base),
    ...extra
  )
}

export function customHeal(
  name: string,
  base: NumNode,
  { team, cond = 'infer' }: FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  return registerFormula(
    name,
    team,
    'heal',
    cond,
    ownBuff.formula.base.add(base),
    ...extra
  )
}

/** Talent-sheet scalar (CD, duration, chance, stamina). Not a heal/dmg/shield. */
export function customParam(
  name: string,
  base: number | NumNode,
  { team, cond = 'infer' }: FormulaArg = {},
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  return registerFormula(
    name,
    team,
    'param',
    cond,
    ownBuff.formula.base.add(base),
    ...extra
  )
}

function registerFormula(
  name: string,
  team: boolean | undefined,
  q: 'dmg' | 'heal' | 'shield' | 'param' | 'special',
  cond: string | StrNode,
  ...extra: TagMapNodeEntries
): TagMapNodeEntries {
  reader.name(name) // register name:<name>
  const listing = (team ? teamBuff : ownBuff).listing.formulas
  return [
    listing.add(
      listingItem(reader.withTag({ name, et: 'own', qt: 'formula', q }), cond)
    ),
    ...extra.map(({ tag, value }) => ({ tag: { ...tag, name }, value })),
  ]
}

export function listingItem(t: Read, cond?: string | StrNode) {
  return tag(cond ?? t.ex ?? 'infer', t.tag)
}

/** This member's contribution to `team.common.hexerei` (0/1, often a Lock Homework cond). */
export function hexereiTally(value: number | NumNode): TagMapNodeEntry {
  return ownBuff.common.hexerei.add(value)
}

export function readStat(
  list: Record<Stat | 'shield_', Read>,
  key: StatKey
): Read {
  if (key.endsWith('_dmg_'))
    return list['dmg_'][key.slice(0, -5) as ElementWithPhyKey]
  if (key.endsWith('_res_') && !key.endsWith('_enemyRes_'))
    return list['res_'][key.slice(0, -5) as ElementWithPhyKey]
  return list[key as Stat]
}
