import { useDataManagerBase } from '@genshin-optimizer/common/database-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { ICachedCharacter } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigContext,
  useArtifacts,
  useDatabase,
  useRequiredPandoTeam,
  useWeapon,
} from '@genshin-optimizer/gi/db-ui'
import { useContext, useMemo } from 'react'
import type { OptSignatureMember } from './optSignature'
import { optConfigSignature } from './optSignature'

function useMemberSignature(
  character: ICachedCharacter | undefined,
  withArts: boolean
): OptSignatureMember | null {
  const weapon = useWeapon(character?.equippedWeapon)
  const arts = useArtifacts(withArts ? character?.equippedArtifacts : undefined)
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
  return useMemberSignature(key ? character : undefined, true)
}

/** Current config signature (see `optSignature`), memoised on the team,
 * the solver config and the four members -- recomputed only when one of
 * those objects actually changes, never per render or in a hot loop. */
export function useOptSignature(): string {
  const { character } = useContext(CharacterContext)
  const team = useRequiredPandoTeam()
  const { optConfig } = useContext(PandoOptConfigContext)
  const main = useMemberSignature(character, false)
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
