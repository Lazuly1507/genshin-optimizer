import type { SetConditionalFunc } from '@genshin-optimizer/game-opt/sheet-ui'
import {
  ConditionalValuesContext,
  SetConditionalContext,
  SrcDstDisplayContext,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type { ArtifactSetKey, CharacterKey } from '@genshin-optimizer/gi/consts'
import type {
  ICachedCharacter,
  PandoMember,
  ResolvedMemberGear,
} from '@genshin-optimizer/gi/db'
import { useArtifacts, useDBMeta, useWeapon } from '@genshin-optimizer/gi/db-ui'
import {
  ArtSheetDisplay,
  WeaponSheetDisplay,
} from '@genshin-optimizer/gi/formula-ui'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import { Box, Grid } from '@mui/material'
import type { ReactNode } from 'react'
import { useCallback, useContext, useMemo } from 'react'
import { loadoutGearOverride } from './hooks/useResolvedMemberGear'

/**
 * Scopes conditional UI to one party member (`src`).
 *
 * The DB state already existed before M1a and is deliberately reused, not
 * duplicated: `PandoTeam.conditionals` entries carry `sheet/src/dst`, and
 * `CharCalcProvider` injects every entry into the calc while also loading
 * each teammate's equipped weapon and artifacts. What was missing was UI,
 * plus this scoping — `ConditionalsDisplay` matches stored values by
 * `sheet + condKey` only, so without filtering by `src` a teammate's
 * Noblesse Oblige 4pc tick would show up as the main character's own tick
 * (and hide the main character's empty toggle) whenever both wear the same
 * set or weapon. Every equipment conditional surface (main equipped cards,
 * optimizer set/weapon config, teammate cards) therefore renders inside
 * this provider for its member.
 */
export function MemberConditionalProvider({
  member,
  characterKey,
  children,
}: {
  member: PandoMember
  /** Names `member` in src/dst chrome when the parent context lacks it. */
  characterKey?: CharacterKey
  children: ReactNode
}) {
  const parentSetConditional = useContext(SetConditionalContext)
  const parentConditionals = useContext(ConditionalValuesContext)
  const parentSrcDstDisplay = useContext(SrcDstDisplayContext)
  const { gender } = useDBMeta()
  const setConditional = useCallback<SetConditionalFunc>(
    (sheet, condKey, _src, dst, condValue) =>
      parentSetConditional?.(sheet, condKey, member, dst, condValue),
    [member, parentSetConditional]
  )
  const memberConditionals = useMemo(
    () => parentConditionals.filter(({ src }) => src === member),
    [member, parentConditionals]
  )
  const srcDstDisplay = useMemo(
    () =>
      characterKey
        ? {
            ...parentSrcDstDisplay,
            srcDisplay: {
              ...parentSrcDstDisplay.srcDisplay,
              [member]: (
                <CharacterName
                  characterKey={characterKey}
                  gender={gender ?? 'F'}
                />
              ),
            },
          }
        : parentSrcDstDisplay,
    [characterKey, gender, member, parentSrcDstDisplay]
  )

  return (
    <SetConditionalContext.Provider value={setConditional}>
      <ConditionalValuesContext.Provider value={memberConditionals}>
        <SrcDstDisplayContext.Provider value={srcDstDisplay}>
          {children}
        </SrcDstDisplayContext.Provider>
      </ConditionalValuesContext.Provider>
    </SetConditionalContext.Provider>
  )
}

/** Equipped set counts, shared by the main and teammate equipment cards. */
export function equippedSetCounts(
  arts: ReturnType<typeof useArtifacts>
): Partial<Record<ArtifactSetKey, number>> {
  const counts: Partial<Record<ArtifactSetKey, number>> = {}
  for (const art of Object.values(arts)) {
    if (!art) continue
    counts[art.setKey] = (counts[art.setKey] ?? 0) + 1
  }
  return counts
}

/**
 * Weapon + artifact-set conditional cards for one character's gear,
 * through the shared Pando sheet UI (`WeaponSheetDisplay` /
 * `ArtSheetDisplay`, whose conditionals come from the formula metadata).
 * Callers wrap this in `MemberConditionalProvider` for the wearer, so a
 * tick is always stored with the wearer's `src`; the calc decides from the
 * formula whether it buffs the team, the enemy, or only the wearer.
 * Sets below 2 pieces show no card and inactive 2pc/4pc sections hide
 * their ticks — only activated set bonuses offer conditionals.
 *
 * `gear` is the member's resolved loadout gear (M5): the cards must
 * offer the ticks of the gear the calc actually uses, so a loadout
 * with 3 pieces of a set shows no 4pc tick even when the equipped set
 * is complete (and vice versa). Absent/equipped-resolved `gear` reads
 * equipped gear exactly as before.
 */
export function EquippedConditionals({
  character,
  layout,
  gear,
}: {
  character: ICachedCharacter
  layout: 'grid' | 'stack'
  gear?: ResolvedMemberGear
}) {
  const override = loadoutGearOverride(gear)
  const weapon = useWeapon(
    override ? override.weaponId : character.equippedWeapon
  )
  const arts = useArtifacts(
    override ? override.artIds : character.equippedArtifacts
  )
  const sets = useMemo(() => equippedSetCounts(arts), [arts])
  const cards = [
    ...(weapon
      ? [
          {
            key: 'weapon',
            card: <WeaponSheetDisplay weapon={weapon} />,
          },
        ]
      : []),
    ...Object.entries(sets)
      .filter(([, count]) => (count ?? 0) >= 2)
      .map(([setKey, count]) => ({
      key: setKey,
      card: (
        <ArtSheetDisplay
          setKey={setKey as ArtifactSetKey}
          fade2={(count ?? 0) < 2}
          fade4={(count ?? 0) < 4}
        />
      ),
      })),
  ]
  if (!cards.length) return null
  if (layout === 'stack')
    // M1.5b: teammate slots vary from full width (1 teammate) to a
    // third (3), so flow cards by available width instead of a fixed
    // single column of full-width cards.
    return (
      <Box
        sx={{
          display: 'grid',
          gap: 1,
          alignItems: 'start',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
        }}
      >
        {cards.map(({ key, card }) => (
          <Box key={key} sx={{ minWidth: 0 }}>
            {card}
          </Box>
        ))}
      </Box>
    )
  return (
    <Box>
      <Grid container spacing={1} columns={{ xs: 1, sm: 1, md: 2, lg: 3 }}>
        {cards.map(({ key, card }) => (
          <Grid key={key} size={1}>
            {card}
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
