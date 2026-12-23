import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CardThemed, useTitle } from '@genshin-optimizer/common/ui'
import { stableArr } from '@genshin-optimizer/common/util'
import {
  DebugReadProvider,
  TagContext,
} from '@genshin-optimizer/game-opt/formula-ui'
import type { SetConditionalFunc } from '@genshin-optimizer/game-opt/sheet-ui'
import {
  ConditionalValuesContext,
  SetConditionalContext,
  SrcDstDisplayContext,
} from '@genshin-optimizer/game-opt/sheet-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allCharacterKeys } from '@genshin-optimizer/gi/consts'
import type {
  ICachedCharacter,
  PandoTeamConditional,
} from '@genshin-optimizer/gi/db'
import {
  isPandoTeamCharacterKey,
  pandoTeammateMembers,
  projectTeamForMember,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoOptConfigProvider,
  PandoTeamProjectionContext,
  useCharacter,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import type { Tag } from '@genshin-optimizer/gi/formula'
import {
  getConditional,
  isMember,
  isSheet,
} from '@genshin-optimizer/gi/formula'
import { OptTargetTagRowSxProvider } from '@genshin-optimizer/gi/formula-ui'
import {
  CharacterName,
  CharacterSingleSelectionModal,
} from '@genshin-optimizer/gi/ui'
import { Box, Button, CardContent, Typography } from '@mui/material'
import type { ReactNode } from 'react'
import { Suspense, useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Link as RouterLink,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import { CharacterOptDisplay } from './CharacterOptDisplay'
import { OptTargetCommandDialog } from './command/OptTargetCommandDialog'
import { useOptimizeShortcuts } from './command/useOptimizeShortcuts'
import {
  OptimizePageProvider,
  useOptimizePage,
} from './context/OptimizePageContext'
import { TeamHeaderHeightProvider } from './context/TeamHeaderHeightContext'
import { OptimizeChrome } from './OptimizeChrome'
import { TeamCharCalcProvider } from './TeamCharCalcProvider'
import { TeamSetup } from './TeamSetup'
import type { TeamTab } from './TeamSwitcher'
import { TeamSwitcher } from './TeamSwitcher'

function isCharacterKey(key: string | undefined): key is CharacterKey {
  return Boolean(key && allCharacterKeys.includes(key as CharacterKey))
}

function OptimizePageContent({
  character,
  teamId,
}: {
  character: ICachedCharacter
  teamId: string
}) {
  const database = useDatabase()
  const navigate = useNavigate()
  const {
    charPickerOpen,
    closeCharPicker,
    openCharPicker,
    targetPickerOpen,
    closeTargetPicker,
    openTargetPicker,
  } = useOptimizePage()

  const setCharacterKey = useCallback(
    (ck: CharacterKey) => {
      database.dbMeta.set({ optCharKey: ck })
      navigate(`/optimize/${ck}`, { replace: true })
    },
    [database.dbMeta, navigate]
  )

  useOptimizeShortcuts({
    enabled: true,
    onOpenCharacter: openCharPicker,
    onOpenTarget: openTargetPicker,
  })

  return (
    <TeamHeaderHeightProvider>
      <OptTargetTagRowSxProvider>
        <Suspense fallback={false}>
          <CharacterSingleSelectionModal
            show={charPickerOpen}
            onHide={closeCharPicker}
            onSelect={(ck) => {
              setCharacterKey(ck)
              closeCharPicker()
            }}
          />
          <OptTargetCommandDialog
            open={targetPickerOpen}
            onClose={closeTargetPicker}
          />
        </Suspense>
        <OptimizeChrome characterKey={character.key} />
        <Box sx={{ mt: 0.5 }}>
          {/* Team too: the same character in another team has another
              solver config and builds, none of that state may carry. */}
          <CharacterOptDisplay key={`${teamId}:${character.key}`} />
        </Box>
      </OptTargetTagRowSxProvider>
    </TeamHeaderHeightProvider>
  )
}

export default function PageOptimize() {
  const database = useDatabase()
  const navigate = useNavigate()
  const { characterKey: urlCharacterKey } = useParams()
  const { optCharKey, optTeamId, gender } = useDBMeta()
  const [searchParams] = useSearchParams()
  const chars = useDataManagerValues(database.chars)
  const teams = useDataManagerValues(database.pandoTeams)
  const { t } = useTranslation('page_optimize')

  const characterKey = useMemo(() => {
    if (isCharacterKey(urlCharacterKey)) return urlCharacterKey
    if (isPandoTeamCharacterKey(optCharKey)) return optCharKey
    return allCharacterKeys[0]
  }, [urlCharacterKey, optCharKey])

  useEffect(() => {
    if (!isCharacterKey(urlCharacterKey) && characterKey) {
      const query = searchParams.toString()
      navigate(`/optimize/${characterKey}${query ? `?${query}` : ''}`, {
        replace: true,
      })
    }
  }, [urlCharacterKey, characterKey, navigate, searchParams])

  useEffect(() => {
    if (isCharacterKey(urlCharacterKey) && urlCharacterKey !== optCharKey) {
      database.dbMeta.set({ optCharKey: urlCharacterKey })
    }
  }, [urlCharacterKey, optCharKey, database.dbMeta])

  const character = useCharacter(characterKey)
  useEffect(() => {
    if (chars.length === 0) return
    if (characterKey && !character)
      database.chars.getWithInitWeapon(characterKey)
  }, [chars.length, characterKey, character, database.chars])
  // Team/tab selection (step 2). The URL is the source of truth a reload
  // or a shared link reproduces: `/optimize/<char>?team=<id>` for a
  // character tab, `&tab=setup` for Team Setup; `dbMeta.optTeamId` is only
  // a hint for links that carry no team (Ctrl+K, /characters, the header
  // tab), so those stay on the open team when it contains the character
  // and otherwise take the first team that does, creating that character's
  // primary team when none does — an existing team is never overwritten.
  // Setup pins its team even when the URL character is not a member (an
  // empty new team, or the selected member was just removed there); a
  // character tab whose member is gone re-resolves by character instead
  // of crashing.
  const setup = searchParams.get('tab') === 'setup'
  const queryTeamId = searchParams.get('team') ?? undefined
  const team = useMemo(() => {
    const explicit = teams.find((x) => x.id === queryTeamId)
    if (explicit && (setup || explicit.members.includes(characterKey)))
      return explicit
    if (setup && !queryTeamId) {
      const hinted = teams.find((x) => x.id === optTeamId)
      if (hinted) return hinted
    }
    const containing = teams.filter((x) => x.members.includes(characterKey))
    return containing.find((x) => x.id === optTeamId) ?? containing[0]
  }, [characterKey, optTeamId, queryTeamId, setup, teams])
  useEffect(() => {
    if (chars.length === 0 || !characterKey || team) return
    database.pandoTeams.getOrCreate(characterKey)
  }, [chars.length, characterKey, database.pandoTeams, team])
  useEffect(() => {
    if (team && team.id !== optTeamId)
      database.dbMeta.set({ optTeamId: team.id })
  }, [database.dbMeta, optTeamId, team])
  useEffect(() => {
    if (team && !setup)
      database.pandoTeams.ensureTeamMemberOptConfig(team.id, characterKey)
  }, [characterKey, database.pandoTeams, setup, team])

  // Memoised on the cached record: a new projection object per render
  // would rebuild the whole calc (CharCalcProvider keys on the team).
  const projection = useMemo(
    () =>
      team && !setup ? projectTeamForMember(team, characterKey) : undefined,
    [characterKey, setup, team]
  )
  const pandoTeam = projection?.team
  const projectionContext = useMemo(
    () =>
      team && pandoTeam
        ? { teamId: team.id, activeCharKey: characterKey, team: pandoTeam }
        : null,
    [characterKey, pandoTeam, team]
  )

  const go = useCallback(
    (ck: CharacterKey, teamId?: string, tab?: 'setup') => {
      const query = new URLSearchParams()
      if (teamId) query.set('team', teamId)
      if (tab) query.set('tab', tab)
      database.dbMeta.set({
        optCharKey: ck,
        ...(teamId ? { optTeamId: teamId } : {}),
      })
      const q = query.toString()
      navigate(`/optimize/${ck}${q ? `?${q}` : ''}`, { replace: true })
    },
    [database.dbMeta, navigate]
  )
  const teamNav = team && {
    onSelectTeam: (teamId: string) => {
      const target = teams.find((x) => x.id === teamId)
      if (!target) return
      const member = target.members.includes(characterKey)
        ? characterKey
        : target.members.find((k): k is CharacterKey => !!k)
      if (member) go(member, teamId)
      else go(characterKey, teamId, 'setup')
    },
    onNewTeam: () =>
      go(characterKey, database.pandoTeams.createTeam(), 'setup'),
    onDuplicateTeam: () => {
      const teamId = database.pandoTeams.duplicateTeam(team.id)
      if (teamId) go(characterKey, teamId, setup ? 'setup' : undefined)
    },
    // Safe for the last team too: with no team left the resolution above
    // creates the character's primary team on the next render.
    onDeleteTeam: () => {
      database.pandoTeams.deleteTeam(team.id)
      database.dbMeta.set({ optTeamId: undefined })
      navigate(`/optimize/${characterKey}`, { replace: true })
    },
    onSelectTab: (tab: TeamTab) =>
      tab === 'setup' ? go(characterKey, team.id, 'setup') : go(tab, team.id),
  }

  useTitle(
    useMemo(
      () => (characterKey ? `Optimize - ${characterKey}` : 'Optimize'),
      [characterKey]
    )
  )

  const srcDstDisplayContextValue = useMemo(() => {
    const srcDisplay: Record<string, ReactNode> = {
      '0': <CharacterName characterKey={characterKey} gender={gender ?? 'F'} />,
    }
    pandoTeam?.teammates?.forEach((ck, i) => {
      if (!ck) return
      srcDisplay[pandoTeammateMembers[i]!] = (
        <CharacterName characterKey={ck} gender={gender ?? 'F'} />
      )
    })
    return { srcDisplay, dstDisplay: srcDisplay }
  }, [characterKey, gender, pandoTeam?.teammates])

  const setConditional = useCallback<SetConditionalFunc>(
    (sheet, condKey, src, dst, condValue) => {
      if (!isSheet(sheet) || !isMember(src) || !(dst === null || isMember(dst)))
        return
      if (!getConditional(sheet, condKey)) return
      // Projected slots back to canonical: a tick on Yelan's tab can
      // never land on Hu Tao, or on Yelan's primary team.
      if (team)
        database.pandoTeams.setProjectedConditional(
          team.id,
          characterKey,
          sheet,
          condKey,
          src,
          dst,
          condValue
        )
    },
    [characterKey, database.pandoTeams, team]
  )

  const tag = useMemo<Tag>(
    () => ({
      src: '0',
      dst: null,
      preset: 'preset0',
    }),
    []
  )

  const conditionals = useMemo(
    () => [...(pandoTeam?.conditionals ?? stableArr<PandoTeamConditional>())],
    [pandoTeam?.conditionals]
  )

  if (chars.length === 0) {
    return (
      <CardThemed sx={{ my: 1 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            {t('emptyDbTitle')}
          </Typography>
          <Typography
            sx={{
              color: 'text.secondary',
              mb: 2,
            }}
          >
            {t('emptyDbBody')}
          </Typography>
          <Button
            component={RouterLink}
            nativeButton={false}
            to="/settings"
            variant="contained"
          >
            {t('emptyDbCta')}
          </Button>
        </CardContent>
      </CardThemed>
    )
  }

  return (
    <OptimizePageProvider>
      {team && teamNav && (
        <Box sx={{ mb: 0.5 }}>
          <TeamSwitcher
            teams={teams}
            team={team}
            tab={setup ? 'setup' : characterKey}
            {...teamNav}
          />
        </Box>
      )}
      {team && setup ? (
        <TeamSetup team={team} fallbackCharacterKey={characterKey} />
      ) : (
        character &&
        pandoTeam?.optConfigId &&
        projectionContext && (
          <PandoTeamProjectionContext.Provider value={projectionContext}>
            <PandoOptConfigProvider optConfigId={pandoTeam.optConfigId}>
              <CharacterContext.Provider value={{ character }}>
                <TagContext.Provider value={tag}>
                  <SrcDstDisplayContext.Provider
                    value={srcDstDisplayContextValue}
                  >
                    <ConditionalValuesContext.Provider value={conditionals}>
                      <SetConditionalContext.Provider value={setConditional}>
                        {/* Loadouts resolve against the unprojected
                            record (memberConfigs keyed by original
                            characterKey), not the projection. */}
                        <TeamCharCalcProvider
                          character={character}
                          team={team}
                          pandoTeam={pandoTeam}
                        >
                          <DebugReadProvider>
                            <OptimizePageContent
                              character={character}
                              teamId={projectionContext.teamId}
                            />
                          </DebugReadProvider>
                        </TeamCharCalcProvider>
                      </SetConditionalContext.Provider>
                    </ConditionalValuesContext.Provider>
                  </SrcDstDisplayContext.Provider>
                </TagContext.Provider>
              </CharacterContext.Provider>
            </PandoOptConfigProvider>
          </PandoTeamProjectionContext.Provider>
        )
      )}
    </OptimizePageProvider>
  )
}
