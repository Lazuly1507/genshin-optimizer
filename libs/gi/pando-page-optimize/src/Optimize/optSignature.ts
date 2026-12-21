import type { PandoOptConfig, PandoTeam } from '@genshin-optimizer/gi/db'

/**
 * Light deterministic signature of everything a Generate result depends on
 * (M2.5d), stored with the generated build list so the builds section can
 * say "the configuration changed" instead of silently showing builds
 * scored under another config. UI-only and memoised by the hook -- never
 * in the solver hot loop, never in the calc.
 *
 * Covered: single target + its field flag, Multi-Opt rows, crit mode,
 * reactions, bonus stats, the enemy (level, all 8 base RES, DEF), beta
 * gate, team composition and who is on-field, every member's level /
 * ascension / constellation / talents and equipped weapon, teammates'
 * equipped artifacts, conditionals, resonance ticks, and the solver config
 * (stat filters, exclusions, set/main-stat/level/weapon filters).
 *
 * Deliberately NOT covered, because they do not change what Generate
 * scores: the optimized character's own equipped artifacts (they are the
 * search space -- equipping a generated build must not flag that very list
 * stale), the artifact/weapon inventory at large (hashing thousands of
 * items per render is not "light"; importing new gear will not raise the
 * banner), `maxBuildsToShow`, collapsed UI categories and row ids/order.
 */
export type OptSignatureMember = {
  key: string
  level: number
  ascension: number
  constellation: number
  talent: { auto: number; skill: number; burst: number }
  weapon?: {
    id: string
    key: string
    level: number
    ascension: number
    refinement: number
  } | null
  /** Teammates only; member 0 omits it (see above). */
  arts?: Array<{
    slotKey: string
    setKey: string
    level: number
    rarity: number
    mainStatKey: string
    mainStatVal: number
    substats: Array<{ key: string; value: number }>
  } | null>
}
export type OptSignatureInput = {
  characterKey: string
  team: PandoTeam
  optConfig: PandoOptConfig
  members: Array<OptSignatureMember | null>
}

/** Canonical JSON: object keys sorted, `undefined` dropped. Arrays keep
 * their order; callers pre-sort the ones that are really sets. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`
  // Number.MAX_VALUE (RES immunity) and -0 survive JSON.stringify fine.
  return JSON.stringify(value) ?? 'null'
}
const sortedSet = <T>(xs: readonly T[]) => [...xs].map(canonical).sort()

function fnv(text: string, seed: number): string {
  let h = seed >>> 0
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export function optConfigSignature({
  characterKey,
  team,
  optConfig,
  members,
}: OptSignatureInput): string {
  const {
    collapsedOptCategories: _collapsed,
    optConfigId: _configId,
    conditionals,
    multiOpt,
    ...teamRest
  } = team
  const {
    generatedBuildListId: _listId,
    maxBuildsToShow: _max,
    artExclusion,
    excludedLocations,
    setFilter2,
    setFilter4,
    sands,
    goblet,
    circlet,
    ...configRest
  } = optConfig
  const text = canonical({
    characterKey,
    team: {
      ...teamRest,
      conditionals: sortedSet(conditionals),
      multiOpt: {
        enabled: multiOpt.enabled,
        // Row id and order are UI identity, not the objective.
        rows: sortedSet(
          multiOpt.rows.map(({ ref, weight, field, reaction, critMode }) => ({
            ref,
            weight,
            field,
            // `team` omitted: a pre-M4a stored signature stays valid
            // until a row actually overrides its reaction.
            ...(reaction && reaction !== 'team' ? { reaction } : {}),
            // Absent = team crit mode, omitted for the same reason.
            ...(critMode ? { critMode } : {}),
          }))
        ),
      },
    },
    optConfig: {
      ...configRest,
      artExclusion: sortedSet(artExclusion),
      excludedLocations: sortedSet(excludedLocations),
      setFilter2: sortedSet(setFilter2),
      setFilter4: sortedSet(setFilter4),
      sands: sortedSet(sands),
      goblet: sortedSet(goblet),
      circlet: sortedSet(circlet),
    },
    members,
  })
  // Two FNV-1a seeds + length: plenty for "did anything change", no deps.
  return `m25d1:${fnv(text, 0x811c9dc5)}${fnv(text, 0x01000193)}:${text.length}`
}

/** Stale only when a signature was stored and it differs. A pre-M2.5d list
 * (no signature) is never flagged and never deleted -- we cannot know. */
export function buildsAreStale(
  stored: string | undefined,
  current: string
): boolean {
  return stored !== undefined && stored !== current
}
