import { toDecimal } from '@genshin-optimizer/common/util'
import type { Preset } from '@genshin-optimizer/game-opt/engine'
import type {
  Candidate,
  Progress,
  SolverConfig,
} from '@genshin-optimizer/game-opt/solver'
import { buildCount } from '@genshin-optimizer/game-opt/solver'
import type {
  ArtifactSetKey,
  ArtifactSlotKey,
  SubstatKey,
  WeaponKey,
} from '@genshin-optimizer/gi/consts'
import {
  allAmplifyingReactionKeys,
  allArtifactSetKeys,
  allArtifactSlotKeys,
  allCatalyzeReactionKeys,
  allTransformativeReactionKeys,
  allWeaponKeys,
  artMaxLevel,
} from '@genshin-optimizer/gi/consts'
import type {
  ICachedArtifact,
  ICachedWeapon,
  PandoStatFilter,
  PandoStatFilterTag,
} from '@genshin-optimizer/gi/db'
import type { Calculator, Tag } from '@genshin-optimizer/gi/formula'
import {
  calculatorWithExtraEntries,
  Read,
  TEAM_PRESET,
  tagToStat,
  weaponCandidateEntries,
} from '@genshin-optimizer/gi/formula'
import { getMainStatDisplayValue } from '@genshin-optimizer/gi/util'
import type { NumTagFree } from '@genshin-optimizer/pando/engine'
import {
  cmpGE,
  compile,
  constant,
  detach,
  max,
  prod,
  read,
  sum,
} from '@genshin-optimizer/pando/engine'
import { dropHopelessGroups } from './boundDrop.js'
import type { SetFilterConfig } from './filters.js'
import {
  isUnrestrictedSetFilter,
  rainbowFilter,
  setFilterGroups,
  setFilterNodeMinima,
} from './filters.js'

const EPSILON = 1e-7
/** Candidate key holding a piece's set index (see the identity node). */
const setIdentityKey = '__setIdentity'
const artSetKeys = new Set<string>(allArtifactSetKeys)
const weaponKeys = new Set<string>(allWeaponKeys)

/**
 * One objective term. `preset` selects the active-member context the tag
 * is read in (see `TEAM_PRESET` in gi/formula): omitted = team context.
 * A non-`preset0` value is only meaningful when `calc` was built with
 * `pandoContextEntries({ presetActives: true })`; without it `isActive`
 * is unscoped and every preset reads the same team. Frames may mix
 * presets in one config — each read pins its own.
 */
type Frames = Array<{ tag: Tag; multiplier: number; preset?: Preset }>

/**
 * Active-member context the stat-filter constraints are read in.
 *
 * Single-target means exactly one frame, and that frame carries an
 * explicit non-team preset (production `forceOnField`: one objective
 * frame, forced on-field only while the flag is on and the optimized
 * character is off-field). The filters then share the objective's
 * context, so a MIN ATK/DEF constraint counts the same on-field-only
 * buffs the objective does instead of rejecting every build the
 * objective scored with them.
 *
 * Anything else — no frame, a team-context frame, or several frames,
 * even if one of them is forced — keeps the team context: with mixed
 * contexts there is no single context a constraint could honestly
 * describe, and silently picking one frame's would be wrong for the
 * others. A future multi-target UI must decide that explicitly.
 */
function statFilterPreset(frames: Frames): Preset {
  const [frame] = frames
  return frames.length === 1 && frame?.preset ? frame.preset : TEAM_PRESET
}

export type CreateSolverConfigArgs = {
  calc: Calculator
  frames: Frames
  statFilters: Array<Omit<PandoStatFilter, 'disabled'>>
  setFilter2: ArtifactSetKey[]
  setFilter4: ArtifactSetKey[]
  allowRainbow?: boolean
  /**
   * M4b set filter (4+1 / 2+2+1 / rainbow modes, `artSetExclusion`,
   * required set). When present it replaces `setFilter2`/`setFilter4`/
   * `allowRainbow` entirely; when absent the legacy path is unchanged.
   */
  setFilter?: SetFilterConfig
  /** Project candidate main stats up to this level (0 = real levels). */
  mainStatAssumptionLevel?: number
  weapons: ICachedWeapon[]
  /** Key of the weapon the calc was built with (member 0 equipped).
   * Required for candidate weapons to be visible: their entries are
   * injected gated by count, minus the equipped contribution already
   * in the calc. Omitted = single-weapon column, calc used as-is. */
  equippedWeaponKey?: WeaponKey
  /** Weapon ids excluded from candidates (optWeapon only, caller-gated). */
  excludedWeaponIds?: string[]
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>
  numWorkers: number
  numOfBuilds: number
  setProgress: (progress: Progress) => void
}

/** Which tag dimension a reaction's DMG Bonus writers carry. */
function reactionDim(
  reaction: PandoStatFilterTag['reaction']
): 'trans' | 'amp' | 'cata' | undefined {
  if (!reaction) return undefined
  if ((allTransformativeReactionKeys as readonly string[]).includes(reaction))
    return 'trans'
  if ((allAmplifyingReactionKeys as readonly string[]).includes(reaction))
    return 'amp'
  if ((allCatalyzeReactionKeys as readonly string[]).includes(reaction))
    return 'cata'
  return undefined
}

/** gi-db stores plain filter tags; map them to formula `Tag` here.
 * `res_` keeps its `ele` (the character's own `<ele>_res_`, not the
 * enemy `preRes` shred); `reaction_dmg_` is the `dmg_` bucket scoped
 * by the reaction's dimension. A reaction outside the whitelist
 * (db drops those rows; this is only a cast-in guard) keeps the
 * literal `reaction_dmg_` q, which no writer feeds, so the
 * constraint reads 0 instead of silently becoming all-DMG%. */
export function StatFilterTagToTag(tag: PandoStatFilterTag): Tag {
  const dim = tag.q === 'reaction_dmg_' ? reactionDim(tag.reaction) : undefined
  return {
    et: 'own',
    sheet: 'agg',
    src: '0',
    q: tag.q === 'reaction_dmg_' && dim ? 'dmg_' : tag.q,
    qt: tag.qt,
    ...((tag.q === 'dmg_' || tag.q === 'res_') && tag.ele
      ? { ele: tag.ele }
      : {}),
    ...(tag.q === 'dmg_' && tag.move ? { move: tag.move } : {}),
    ...(dim ? { [dim]: tag.reaction } : {}),
  }
}

/**
 * Constraint node for one stat filter in `preset` context.
 *
 * `reaction_dmg_` must read the Reaction Bonus bucket only: a plain
 * `dmg_` read in reaction context also gathers every untagged
 * all-DMG% writer, so isolate by difference exactly like
 * `reactionOnly` in gi/formula (`data/common/reaction.ts`) — the read
 * keeping the reaction dimension (other dimensions/ele/move erased)
 * minus the same read with every dimension erased. The second gather
 * is a subset of the first, so the difference is exactly the
 * reaction-tagged writers; interval bounds (boundDrop) only widen
 * around it, never understate it. Every other key is a plain read.
 */
function statFilterNode(tag: PandoStatFilterTag, preset: Preset) {
  const dim = tag.q === 'reaction_dmg_' ? reactionDim(tag.reaction) : undefined
  if (!dim)
    return new Read({ ...StatFilterTagToTag(tag), src: '0', preset }, undefined)
  const erase = {
    ele: null,
    move: null,
    trans: null,
    amp: null,
    cata: null,
  } as const
  const { [dim]: _kept, ...eraseOthers } = erase
  const base: Tag = { ...StatFilterTagToTag(tag), src: '0', preset }
  return sum(
    new Read({ ...base, ...eraseOthers }, undefined),
    prod(-1, new Read({ ...base, ...erase }, undefined))
  )
}

/** Which reads become candidate-sum keys when detaching: member 0's own
 * premod stats, artifact set counts, and weapon identity/level. Shared
 * by the solver config and the Upgrade Opt evaluator so both score a
 * build from the identical detached objective. */
function detachCandidateMapper(tag: Tag) {
  if (tag['src'] !== '0') return undefined
  if (tag['et'] !== 'own') return undefined
  // Candidate keys are StatKeys (`geo_dmg_`), so keep `ele` for dmg_/res_
  if (tag['sheet'] === 'dyn' && tag['qt'] === 'premod')
    return { q: tagToStat(tag) }
  if (tag['q'] === 'count' && artSetKeys.has(tag['sheet'] as string))
    return { q: tag['sheet']! }
  if (
    tag['qt'] === 'weapon' &&
    ['lvl', 'ascension', 'refinement'].includes(tag['q'] as string)
  )
    return { q: tag['q']! }
  if (tag['q'] === 'count' && weaponKeys.has(tag['sheet'] as string))
    return { q: tag['sheet']! }
  return undefined
}

/**
 * Exact objective evaluator for one concrete build (Upgrade Opt):
 * detaches the same frame sum the solver optimizes (reaction / crit /
 * infusion pins ride the frame tags) and compiles it over the six
 * candidate records (weapon + five artifact slots). `extraTags` are
 * read alongside, e.g. final critRate_ for the CR-cap clamp. No stat
 * filters: Upgrade Opt scores the objective only.
 */
export function createObjectiveEvaluator(
  calc: Calculator,
  frames: Frames,
  extraTags: Tag[] = []
): (candidates: Array<Record<string, number>>) => number[] {
  const nodes = detach(
    [
      sum(
        ...frames.map((frame) =>
          prod(
            frame.multiplier,
            new Read({ src: '0', ...frame.tag }, undefined).with(
              'preset',
              frame.preset ?? TEAM_PRESET
            )
          )
        )
      ),
      // Extra reads follow a single forced frame's preset (same rule
      // as stat filters); team/mixed frames keep TEAM_PRESET.
      ...extraTags.map((tag) =>
        new Read({ src: '0', ...tag }, undefined).with(
          'preset',
          statFilterPreset(frames)
        )
      ),
    ],
    calc,
    detachCandidateMapper
  )
  const fn = compile(nodes, 'q', 6)
  return (candidates) => fn(candidates)
}

type DetachedSolverBase = {
  nodes: NumTagFree[]
  minimum: number[]
}

function buildDetachedSolverBase({
  calc,
  frames,
  statFilters,
  setFilter2,
  setFilter4,
  allowRainbow,
  setFilter,
  artsBySlot,
}: Omit<
  CreateSolverConfigArgs,
  'weapons' | 'numWorkers' | 'numOfBuilds' | 'setProgress'
>): DetachedSolverBase {
  const undetachedNodes = [
    sum(
      ...frames.map((frame) =>
        prod(
          frame.multiplier,
          new Read(
            {
              src: '0',
              ...frame.tag,
            },
            undefined
          ).with('preset', frame.preset ?? TEAM_PRESET)
        )
      )
    ),
    // Stat filters follow a single forced target into its on-field
    // context; every other config keeps the team context (see
    // `statFilterPreset`). The stats table / build detail still show the
    // team context — the UI labels that difference.
    ...statFilters.map(({ tag, isMax }) => {
      const node = statFilterNode(tag, statFilterPreset(frames))
      return isMax ? prod(-1, node) : node
    }),
  ]

  const nodes = detach(undetachedNodes, calc, detachCandidateMapper)

  const fourPcSets = setFilter4.length ? setFilter4 : [...allArtifactSetKeys]
  const needFourPc = !!setFilter4.length || !allowRainbow

  // M4b: the filter groups enforce the set filter exactly, so no
  // set-count constraint is needed -- but the global prune must not
  // dominance-drop pieces of a set the objective ignores and a
  // 4pc/2+2 box needs. One incomparable set-identity read does that:
  // `pruneBottom` only compares candidates whose incomparable keys
  // match, i.e. pieces of the same set. The node is identically 1
  // (`x >= k` plus `x < k`); `k` sits inside the inventory's identity
  // range so interval pruning cannot fold it away, and when that
  // range is a point every slot holds one set and there is nothing
  // to protect. Reading every set count instead measured ~3x slower
  // per filter group (dense candidate keys). Unrestricted keeps the
  // legacy rainbow fast path: no set nodes, no filter.
  const setIds = allArtifactSlotKeys.map((slot) =>
    artsBySlot[slot].map((art) => allArtifactSetKeys.indexOf(art.setKey) + 1)
  )
  const idLo = setIds.reduce(
    (n, list) => n + (list.length ? Math.min(...list) : 0),
    0
  )
  const idHi = setIds.reduce((n, list) => n + Math.max(...list, 0), 0)
  const identity = read({ q: setIdentityKey }, 'sum')
  const identityNode =
    idHi > idLo
      ? sum(
          cmpGE(identity, (idLo + idHi) / 2, 1),
          cmpGE(identity, (idLo + idHi) / 2, 0, 1)
        )
      : constant(1)
  const [setNodes, setMinima] =
    setFilter && !isUnrestrictedSetFilter(setFilter)
      ? [
          [constant(Number.POSITIVE_INFINITY), identityNode],
          // No shapes at all: an impossible minimum, not a silent pass
          (setFilterNodeMinima(setFilter)[1] > 5 ? [2, 2] : [2, 1]) as [
            number,
            number,
          ],
        ]
      : setFilter
        ? [
            [
              constant(Number.POSITIVE_INFINITY),
              constant(Number.POSITIVE_INFINITY),
            ],
            [2, 4] as [number, number],
          ]
        : [
            [
              setFilter2.length
                ? max(...setFilter2.map((q) => read({ q }, 'sum')))
                : constant(Number.POSITIVE_INFINITY),
              needFourPc
                ? max(...fourPcSets.map((q) => read({ q }, 'sum')))
                : constant(Number.POSITIVE_INFINITY),
            ],
            [2, 4] as [number, number],
          ]
  nodes.push(...setNodes)

  return {
    nodes,
    minimum: [
      Number.NEGATIVE_INFINITY,
      ...statFilters.map(({ value, isMax, tag }) => {
        const decimalVal = toDecimal(value, tag.q ?? '')
        return (isMax ? decimalVal * -1 : decimalVal) - EPSILON
      }),
      ...setMinima,
    ],
  }
}

function slotCandidates(
  weapons: ICachedWeapon[],
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>,
  mainStatAssumptionLevel = 0
): Candidate<string>[][] {
  return [
    weapons.map(weaponCandidate),
    ...allArtifactSlotKeys.map((slot) =>
      artsBySlot[slot].map((art) =>
        artifactCandidate(art, mainStatAssumptionLevel)
      )
    ),
  ]
}

function solverConfigFromBase(
  base: DetachedSolverBase,
  candidates: Candidate<string>[][],
  {
    numWorkers,
    numOfBuilds,
    setProgress,
  }: Pick<CreateSolverConfigArgs, 'numWorkers' | 'numOfBuilds' | 'setProgress'>
): SolverConfig<string> {
  return {
    ...base,
    candidates,
    numWorkers,
    topN: numOfBuilds,
    setProgress,
    // GI worker entry: registers `custom('res')` in the worker realm
    // before installing the generic handler. The default solver worker
    // has an empty custom-op registry, so a DMG node whose enemy RES
    // varies with the candidates crashed there reading `.range`.
    createWorker: () =>
      new Worker(new URL('./optimizeWorker.ts', import.meta.url), {
        type: 'module',
      }),
  }
}

export function createSolverConfig(
  args: CreateSolverConfigArgs
): SolverConfig<string> {
  const excluded = new Set(args.excludedWeaponIds ?? [])
  const weapons = excluded.size
    ? args.weapons.filter((w) => !excluded.has(w.id))
    : args.weapons
  // Candidate weapons are invisible in the display calc (only the
  // equipped sheet is reread into agg). Inject gated copies for exactly
  // the candidate keys; a single equipped candidate injects nothing and
  // the detached DAG stays bit-identical to the flag-off shape.
  const calc =
    args.equippedWeaponKey && weapons.length
      ? calculatorWithExtraEntries(
          args.calc,
          weaponCandidateEntries(
            weapons.map((w) => w.key as WeaponKey),
            args.equippedWeaponKey
          )
        )
      : args.calc
  const base = buildDetachedSolverBase({ ...args, calc })
  return solverConfigFromBase(
    base,
    slotCandidates(weapons, args.artsBySlot, args.mainStatAssumptionLevel),
    {
      numWorkers: args.numWorkers,
      numOfBuilds: args.numOfBuilds,
      setProgress: args.setProgress,
    }
  )
}

export function createOptimizeConfig(
  args: CreateSolverConfigArgs
): SolverConfig<string> | null {
  const cfg = createSolverConfig(args)
  if (!buildCount(cfg.candidates)) return null
  if (args.setFilter) {
    if (!isUnrestrictedSetFilter(args.setFilter)) {
      cfg.filter = setFilterGroups({
        artsBySlot: args.artsBySlot,
        weapons: args.weapons.filter(
          (w) => !args.excludedWeaponIds?.includes(w.id)
        ),
        config: args.setFilter,
      })
      if (!cfg.filter.length) return null
    }
  } else if (!args.allowRainbow) {
    cfg.filter = rainbowFilter(args)
    if (!cfg.filter?.length) return null
  }
  // Thousands of exact boxes (2+2+1) would each cost the worker a
  // bound pass + prune fixpoint; drop the provably hopeless ones.
  cfg.filter = dropHopelessGroups(cfg)
  return cfg
}

/** Main stat value projected to the assumed level: never lowers a
 * piece, caps at the rarity max (2* = 4), and falls back to the cached
 * real value for unknown rarity / already-higher levels. Substats are
 * never projected. */
export function assumedMainStatVal(
  art: Pick<
    ICachedArtifact,
    'mainStatKey' | 'mainStatVal' | 'rarity' | 'level'
  >,
  assumeLevel = 0
): number {
  const max = artMaxLevel[art.rarity]
  if (!assumeLevel || assumeLevel <= 0 || max === undefined)
    return art.mainStatVal
  const target = Math.min(assumeLevel, max)
  if (art.level >= target) return art.mainStatVal
  return getMainStatDisplayValue(art.mainStatKey, art.rarity, target)
}

function artifactCandidate(
  art: ICachedArtifact,
  mainStatAssumptionLevel = 0
): Candidate<string> {
  const { id, mainStatKey, setKey, substats } = art
  return {
    id,
    [mainStatKey]: toDecimal(
      assumedMainStatVal(art, mainStatAssumptionLevel),
      mainStatKey
    ),
    ...Object.fromEntries(
      substats
        .filter((sub): sub is typeof sub & { key: SubstatKey } => !!sub.key)
        .map(({ key, accurateValue, value }) => [
          key,
          toDecimal(accurateValue || value, key),
        ])
    ),
    [setKey]: 1,
    [setIdentityKey]: allArtifactSetKeys.indexOf(setKey) + 1,
  } as Candidate<string>
}

function weaponCandidate(weapon: ICachedWeapon): Candidate<string> {
  const { id, key, level: lvl, ascension, refinement } = weapon
  return {
    id,
    lvl,
    ascension,
    refinement,
    [key as WeaponKey]: 1,
  } as Candidate<string>
}

export type {
  NormalizedSetFilter,
  SetExclusion,
  SetFilterConfig,
  SetShape,
} from './filters.js'
export {
  allowedSetCounts,
  allowedSetShapes,
  allSetShapes,
  countSetFilterBuilds,
  isSetFilterEmpty,
  isUnrestrictedSetFilter,
  matchesSetFilter,
  normalizeSetFilter,
  rainbowFilter,
  setFilterFromExclusion,
  setFilterGroups,
  setFilterNodeMinima,
  setFilterSummary,
} from './filters.js'
