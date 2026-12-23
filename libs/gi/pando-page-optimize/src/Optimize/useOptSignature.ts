import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type {
  ICachedCharacter,
  ResolvedMemberGear,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigContext,
  useArtifacts,
  useDatabase,
  useRequiredPandoTeam,
  useWeapon,
} from '@genshin-optimizer/gi/db-ui'
import { useContext, useMemo } from 'react'
import {
  loadoutGearOverride,
  useResolvedMemberGear,
} from '../hooks/useResolvedMemberGear'
import type { OptSignatureMember } from './optSignature'
import { optConfigSignature } from './optSignature'

function useMemberSignature(
  character: ICachedCharacter | undefined,
  withArts: boolean,
  gear: ResolvedMemberGear | undefined
): OptSignatureMember | null {
  // M5 loadout: the signature covers the gear the calc scores with.
  // No loadout (or deleted-build fallback) resolves to equipped and
  // passes no override, so the member object — and the signature — is
  // bit-for-bit the pre-loadout one. Main arts stay omitted
  // (`withArts` false): a main loadout artifact change must not flag
  // stale, exactly like equipping a generated build; a main loadout
  // WEAPON change does, through `weapon` below.
  const override = loadoutGearOverride(gear)
  const weapon = useWeapon(
    override ? override.weaponId : character?.equippedWeapon
  )
  const arts = useArtifacts(
    withArts
      ? override
        ? override.artIds
        : character?.equippedArtifacts
      : undefined
  )
  return useMemo(() => {
    if (!character) return null
    const { key, level, ascension, constellation, talent } = character
    return {
      key,
      level,
      ascension,
      constellation,
      talent: { ...talent },
      weapon: weapon
        ? {
            id: weapon.id,
            key: weapon.key,
            level: weapon.level,
            ascension: weapon.ascension,
            refinement: weapon.refinement,
          }
        : null,
      ...(withArts
        ? {
            arts: allArtifactSlotKeys.map((slot) => {
              const art = arts[slot]
              return art
                ? {
                    slotKey: art.slotKey,
                    setKey: art.setKey,
                    level: art.level,
                    rarity: art.rarity,
                    mainStatKey: art.mainStatKey,
                    mainStatVal: art.mainStatVal,
                    substats: art.substats.map((s) => ({
                      key: s.key,
                      value: s.value,
                    })),
                  }
                : null
            }),
          }
        : {}),
    }
  }, [arts, character, weapon, withArts])
}

function useTeammateSignature(key: CharacterKey | '') {
  const database = useDatabase()
  const character = useDataManagerBase(database.chars, key as CharacterKey)
  const gear = useResolvedMemberGear(key)
  return useMemberSignature(key ? character : undefined, true, gear)
}

/** Current config signature (see `optSignature`), memoised on the team,
 * the solver config and the four members -- recomputed only when one of
 * those objects actually changes, never per render or in a hot loop. */
export function useOptSignature(): string {
  const { character } = useContext(CharacterContext)
  const team = useRequiredPandoTeam()
  const { optConfig } = useContext(PandoOptConfigContext)
  const mainGear = useResolvedMemberGear(character.key)
  const main = useMemberSignature(character, false, mainGear)
  const t1 = useTeammateSignature(team.teammates[0])
  const t2 = useTeammateSignature(team.teammates[1])
  const t3 = useTeammateSignature(team.teammates[2])
  return useMemo(
    () =>
      optConfigSignature({
        characterKey: character.key,
        team,
        optConfig,
        members: [main, t1, t2, t3],
      }),
    [character.key, main, optConfig, t1, t2, t3, team]
  )
}
