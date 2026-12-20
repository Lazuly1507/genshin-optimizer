import type { Preset, SrcCondInfo } from '@genshin-optimizer/game-opt/engine'
import { nonStackingTeamDataEntries } from '@genshin-optimizer/game-opt/engine'
import {
  type ArtifactSetKey,
  allTravelerKeys,
  type MainStatKey,
  type SubstatKey,
  type TravelerKey,
} from '@genshin-optimizer/gi/consts'
import type { ICharacter, IWeapon } from '@genshin-optimizer/gi/good'
import type { Member, Sheet, TagMapNodeEntries } from './data/util'
import {
  conditionalEntries,
  convert,
  own,
  ownBuff,
  ownTag,
  reader,
  readStat,
} from './data/util'

export function withPreset(
  preset: Preset,
  ...data: TagMapNodeEntries
): TagMapNodeEntries {
  return data.map(({ tag, value }) => ({ tag: { ...tag, preset }, value }))
}
export function withMember(
  src: Member,
  ...data: TagMapNodeEntries
): TagMapNodeEntries {
  return data.map(({ tag, value }) => ({ tag: { ...tag, src }, value }))
}

/** Solo teams always treat that member as on-field. */
export function resolveActiveMember(
  memberKeys: readonly Member[],
  requested?: string
): Member {
  if (memberKeys.length === 1) {
    const only = memberKeys[0]
    if (only) return only
  }
  if (requested && memberKeys.includes(requested as Member))
    return requested as Member
  return memberKeys[0] ?? '0'
}

export function dynIsActiveEntry(src: Member) {
  return conditionalEntries('dyn', src, null)('isActive', 1)
}

/**
 * `preset` as an active-member context. `preset0` is the team as saved
 * (its `activeMember` on-field); `activePreset(m)` is the same team with
 * only `m` on-field. No data entry sets `preset`, and an entry missing a
 * category matches every value, so teammates, enemy, debuffs, resonance
 * and team-wide buffs are shared by all contexts — the preset-scoped
 * `isActive` entries from `pandoContextEntries({ presetActives: true })`
 * are the only difference. `isActive` accumulates with `max`, so it can
 * never be overridden down: scoping the team entry to `preset0` is what
 * stops a forced context from having two characters on-field.
 */
export const TEAM_PRESET: Preset = 'preset0'
export function activePreset(member: Member): Preset {
  return `preset${+member + 1}` as Preset
}

/**
 * Preset the single optimization target should be evaluated in, or
 * `undefined` for the team context. The optimized character is always
 * member `0`, so forcing is a no-op (team context, not `activePreset('0')`)
 * when the flag is off or `0` is already the effective on-field member —
 * that keeps the flag-off calc and solver nodes exactly the old ones.
 */
/**
 * The active-member context one objective row is read in (M2.5c tri-state).
 * `'team'` is the saved team, `'onField'` forces member `0` on-field, and
 * `'offField'` has NOBODY on-field: `preset5` carries no `isActive` entry
 * at all (`pandoContextEntries` only scopes `preset0` and one
 * `activePreset` per member, `preset1`-`preset4`), so the optimized
 * character is inactive and no teammate is injected as active either --
 * on-field-only teammate buffs (Bennett Q) reach nobody, while team-wide
 * entries (resonance, shreds, off-field shares) stay, exactly as in game.
 * The single target still stores its old boolean; this is the ONE place
 * that boolean becomes a context.
 */
export type FieldContext = 'team' | 'onField' | 'offField'
export const OFF_FIELD_PRESET: Preset = 'preset5'
export function fieldContextForForceOnField(
  forceOnField: boolean
): FieldContext {
  return forceOnField ? 'onField' : 'team'
}

/** Preset pinning a field context, or `undefined` for the team context.
 * `'onField'` is also `undefined` while member `0` already is the effective
 * on-field member: forcing is then a no-op, and saying so with the team
 * preset keeps flag-off / already-on-field solver nodes bit-identical to
 * the pre-`forceOnField` ones instead of an equal-but-different preset. */
export function presetForFieldContext(
  context: FieldContext,
  memberKeys: readonly Member[],
  activeMember?: string
): Preset | undefined {
  // Nobody on-field is never the team context, solo included: the saved
  // team always has exactly one active member.
  if (context === 'offField') return OFF_FIELD_PRESET
  if (context !== 'onField') return undefined
  if (resolveActiveMember(memberKeys, activeMember) === '0') return undefined
  return activePreset('0')
}

export function forceOnFieldPreset({
  forceOnField,
  memberKeys,
  activeMember,
}: {
  forceOnField: boolean
  memberKeys: readonly Member[]
  activeMember?: string
}): Preset | undefined {
  return presetForFieldContext(
    fieldContextForForceOnField(forceOnField),
    memberKeys,
    activeMember
  )
}

/** WR `conditional.Traveler.${tk.toLowerCase()}`. */
export function travelerEleCondName(key: TravelerKey): string {
  return key.toLowerCase()
}

export function travelerEleCondEntries(
  members: readonly Member[],
  unlocked: readonly TravelerKey[]
): TagMapNodeEntries {
  return members.flatMap((src) =>
    unlocked.map((tk) =>
      conditionalEntries('Traveler', src, null)(travelerEleCondName(tk), 1)
    )
  )
}

export function unlockedTravelerKeys(
  hasChar: (key: TravelerKey) => boolean
): TravelerKey[] {
  return allTravelerKeys.filter(hasChar)
}

export function travelerMemberSrcs(
  members: ReadonlyArray<{ src: Member; charKey?: string }>
): Member[] {
  return members
    .filter(
      (m) =>
        !!m.charKey &&
        (allTravelerKeys as readonly string[]).includes(m.charKey)
    )
    .map((m) => m.src)
}

/** Solo teams always mark the only member on-field. Traveler ele conds match WR. */
export function pandoContextEntries({
  memberKeys,
  activeMember,
  travelerSrcs = [],
  unlockedTravelers = [],
  presetActives = false,
}: {
  memberKeys: readonly Member[]
  activeMember?: string
  travelerSrcs?: readonly Member[]
  unlockedTravelers?: readonly TravelerKey[]
  /**
   * Opt-in: scope `isActive` per preset context (see `TEAM_PRESET`) so a
   * single node can be evaluated with a different member on-field. Only
   * for calcs whose reads all pin a preset (production: page tag and calc
   * root are `preset0`, solver frames/filters pin theirs). Preset-less
   * calcs (parity harness, most formula tests) must keep the default, or
   * their reads would silently lose the on-field member.
   */
  presetActives?: boolean
}): TagMapNodeEntries {
  const injectActive = memberKeys.length === 1 || activeMember !== undefined
  const activeEntries: TagMapNodeEntries = presetActives
    ? memberKeys.length
      ? [
          ...withPreset(
            TEAM_PRESET,
            dynIsActiveEntry(resolveActiveMember(memberKeys, activeMember))
          ),
          ...memberKeys.flatMap((m) =>
            withPreset(activePreset(m), dynIsActiveEntry(m))
          ),
        ]
      : []
    : injectActive
      ? [dynIsActiveEntry(resolveActiveMember(memberKeys, activeMember))]
      : []
  return [
    ...activeEntries,
    ...travelerEleCondEntries(travelerSrcs, unlockedTravelers),
  ]
}

export function charData(data: ICharacter): TagMapNodeEntries {
  const { lvl, auto, skill, burst, ascension, constellation } = own.char
  const { agg, iso, [data.key]: sheet } = reader.withAll('sheet', [])

  return [
    agg.reread(sheet),
    iso.reread(sheet),

    lvl.add(data.level),
    auto.add(data.talent.auto),
    skill.add(data.talent.skill),
    burst.add(data.talent.burst),
    ascension.add(data.ascension),
    constellation.add(data.constellation),

    // Default char
    ownBuff.premod.critRate_.add(0.05),
    ownBuff.premod.critDMG_.add(0.5),
  ]
}

export function weaponData(data: IWeapon): TagMapNodeEntries {
  const { lvl, ascension, refinement } = own.weapon

  return [
    reader.sheet('agg').reread(reader.sheet(data.key)),
    own.common.count.sheet(data.key).add(1),

    lvl.add(data.level),
    ascension.add(data.ascension),
    refinement.add(data.refinement),
  ]
}

export function artifactsData(
  data: {
    set: ArtifactSetKey
    stats: readonly { key: MainStatKey | SubstatKey; value: number }[]
  }[]
): TagMapNodeEntries {
  const {
    common: { count },
    premod,
  } = convert(ownTag, { sheet: 'art', et: 'own' })
  const { agg, art, dyn } = reader.withAll('sheet', [])
  const sets: Partial<Record<ArtifactSetKey, number>> = {},
    stats: Partial<Record<MainStatKey | SubstatKey, number>> = {}
  for (const { set: setKey, stats: stat } of data) {
    const set = sets[setKey]
    if (set === undefined) sets[setKey] = 1
    else sets[setKey] = set + 1
    for (const { key, value } of stat) {
      const stat = stats[key]
      if (stat === undefined) stats[key] = value
      else stats[key] = stat + value
    }
  }

  return [
    agg.reread(art), // Opt-in for artifact buffs, instead of enabling it by default to reduce `read` traffic

    // Add `sheet:dyn` between the stat and the buff so that we can `detach` them easily
    art.with('qt', 'premod').reread(dyn),
    ...Object.entries(stats).map(([k, v]) =>
      readStat(premod, k as MainStatKey | SubstatKey)
        .sheet('dyn')
        .add(v)
    ),

    ...Object.entries(sets).map(([k, v]) =>
      count.sheet(k as ArtifactSetKey).add(v)
    ),
  ]
}

/**
 * Generate conditional TagMapNodeEntry for calculator. Should be provided outside of any member data, in order to preserve specified 'src'
 * @param dst member to apply conditionals to
 * @param data conditional data in `Src: { Sheet: { CondKey: value } }` format. Src can be 'all', unless the buff is possibly duplicated (e.g. artifact team buff). In that case, you should specify the src member, if you want to select which one to apply.
 * @returns
 */
export function conditionalData(
  dst: Member,
  data: SrcCondInfo<Member, Sheet> | undefined
) {
  if (!data) return []
  return Object.entries(data).flatMap(([src, entries]) =>
    Object.entries(entries).flatMap(([sheet, entries]) => {
      const conds = conditionalEntries(sheet, src, dst)
      return Object.entries(entries).map(([k, v]) => conds(k, v))
    })
  )
}

export function teamData(members: readonly Member[]): TagMapNodeEntries {
  const teamEntry = reader.with('et', 'team')
  const { own, enemy, teamBuff, notOwnBuff } = reader
    .sheet('agg')
    .withAll('et', [])
  return [
    // Target Entries
    members.map((dst) =>
      reader
        .withTag({ et: 'target', dst })
        .reread(reader.withTag({ et: 'own', src: dst, dst: null }))
    ),
    // Team Buff
    members.flatMap((dst) => {
      const entry = own.with('src', dst)
      return members.map((src) =>
        entry.reread(teamBuff.withTag({ dst, src, name: null }))
      )
    }),
    // Not Self Buff
    members.flatMap((dst) => {
      const entry = own.with('src', dst)
      return members
        .filter((src) => src !== dst)
        .map((src) =>
          entry.reread(notOwnBuff.withTag({ dst, src, name: null }))
        )
    }),
    // Enemy Debuff
    members.map((src) =>
      enemy.reread(
        reader.withTag({ et: 'enemyDeBuff', dst: null, src, name: null })
      )
    ),
    // Resonance Team Buff
    own.reread(teamBuff.withTag({ et: 'teamBuff', sheet: 'reso', name: null })),
    // Resonance Enemy Debuff (Enduring Rock -20% Geo RES): sheet `reso` is
    // not a member sheet, so the per-member enemy reread above never sees it.
    enemy.reread(
      reader.withTag({ et: 'enemyDeBuff', sheet: 'reso', name: null })
    ),
    // Non-stacking
    ...(nonStackingTeamDataEntries(members) as TagMapNodeEntries),

    // Total Team Stat
    members.map((src) =>
      teamEntry.add(reader.withTag({ et: 'own', src, dst: null }))
    ),
  ].flat()
}
