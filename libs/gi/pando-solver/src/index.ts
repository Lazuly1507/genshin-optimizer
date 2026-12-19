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
  allArtifactSetKeys,
  allArtifactSlotKeys,
  allWeaponKeys,
} from '@genshin-optimizer/gi/consts'
import type {
  ICachedArtifact,
  ICachedWeapon,
  PandoStatFilter,
  PandoStatFilterTag,
} from '@genshin-optimizer/gi/db'
import type { Calculator, Tag } from '@genshin-optimizer/gi/formula'
import { Read, TEAM_PRESET, tagToStat } from '@genshin-optimizer/gi/formula'
import type { NumTagFree } from '@genshin-optimizer/pando/engine'
import {
  constant,
  detach,
  max,
  prod,
  read,
  sum,
} from '@genshin-optimizer/pando/engine'
import { rainbowFilter } from './filters'

const EPSILON = 1e-7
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
  allowRainbow: boolean
  weapons: ICachedWeapon[]
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>
  numWorkers: number
  numOfBuilds: number
  setProgress: (progress: Progress) => void
}

/** gi-db stores plain filter tags; map them to formula `Tag` here. */
export function StatFilterTagToTag(tag: PandoStatFilterTag): Tag {
  return {
    et: 'own',
    sheet: 'agg',
    src: '0',
    q: tag.q,
    qt: tag.qt,
    ...(tag.q === 'dmg_' && tag.ele ? { ele: tag.ele } : {}),
  }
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
}: Omit<
  CreateSolverConfigArgs,
  'weapons' | 'artsBySlot' | 'numWorkers' | 'numOfBuilds' | 'setProgress'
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
      const newTag: Tag = {
        ...StatFilterTagToTag(tag),
        src: '0',
        preset: statFilterPreset(frames),
      }
      return isMax
        ? prod(-1, new Read(newTag, undefined))
        : new Read(newTag, undefined)
    }),
  ]

  const nodes = detach(undetachedNodes, calc, (tag: Tag) => {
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
  })

  const fourPcSets = setFilter4.length ? setFilter4 : [...allArtifactSetKeys]
  const needFourPc = !!setFilter4.length || !allowRainbow

  nodes.push(
    setFilter2.length
      ? max(...setFilter2.map((q) => read({ q }, 'sum')))
      : constant(Number.POSITIVE_INFINITY),
    needFourPc
      ? max(...fourPcSets.map((q) => read({ q }, 'sum')))
      : constant(Number.POSITIVE_INFINITY)
  )

  return {
    nodes,
    minimum: [
      Number.NEGATIVE_INFINITY,
      ...statFilters.map(({ value, isMax, tag }) => {
        const decimalVal = toDecimal(value, tag.q ?? '')
        return (isMax ? decimalVal * -1 : decimalVal) - EPSILON
      }),
      2,
      4,
    ],
  }
}

function slotCandidates(
  weapons: ICachedWeapon[],
  artsBySlot: Record<ArtifactSlotKey, ICachedArtifact[]>
): Candidate<string>[][] {
  return [
    weapons.map(weaponCandidate),
    ...allArtifactSlotKeys.map((slot) =>
      artsBySlot[slot].map(artifactCandidate)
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
  }
}

export function createSolverConfig(
  args: CreateSolverConfigArgs
): SolverConfig<string> {
  const base = buildDetachedSolverBase(args)
  return solverConfigFromBase(
    base,
    slotCandidates(args.weapons, args.artsBySlot),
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
  if (!args.allowRainbow) {
    cfg.filter = rainbowFilter(args)
    if (!cfg.filter?.length) return null
  }
  return cfg
}

function artifactCandidate(art: ICachedArtifact): Candidate<string> {
  const { id, mainStatKey, mainStatVal, setKey, substats } = art
  return {
    id,
    [mainStatKey]: toDecimal(mainStatVal, mainStatKey),
    ...Object.fromEntries(
      substats
        .filter((sub): sub is typeof sub & { key: SubstatKey } => !!sub.key)
        .map(({ key, accurateValue, value }) => [
          key,
          toDecimal(accurateValue || value, key),
        ])
    ),
    [setKey]: 1,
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

export { rainbowFilter } from './filters'
