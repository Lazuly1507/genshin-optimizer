import { TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { pandoTeammateMembers } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  useCharacter,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { CharacterEditor } from '@genshin-optimizer/gi/formula-ui'
import { Alert, Snackbar } from '@mui/material'
import { useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOptimizePage } from './context/OptimizePageContext'

/**
 * The page's one slim `CharacterEditor` instance, shared by the main
 * character and the teammate quick-edit buttons (`editorKey` in
 * OptimizePageContext). Teammates are only keys in `pandoTeams`, so the
 * editor writes the shared `database.chars` record: an edit here applies
 * to every team using that character, which the note below says out loud.
 *
 * The editor must be retagged to the edited member. `CharCalcProvider`
 * loads every member into one calc but the page `TagContext` pins
 * `src: '0'`, and `CharStatsDisplay` gathers `own.listing` under that tag
 * -- without this provider a teammate's editor would show the main
 * character's stats (and none of the teammate's kit rows). Same pattern
 * `TeammateBuffs` already uses for the buff sheets.
 */
export function BuildEditorModal() {
  const { t } = useTranslation('page_optimize')
  const { editorKey, closeBuildEditor } = useOptimizePage()
  const { character } = useContext(CharacterContext)
  const pandoTeam = useRequiredPandoTeam()
  const editorCharacter = useCharacter(editorKey ?? character.key)
  const [dismissedKey, setDismissedKey] = useState<CharacterKey>()

  const teammateIndex =
    editorKey && editorKey !== character.key
      ? pandoTeam.teammates.indexOf(editorKey)
      : -1
  // `undefined` only when the edited character is neither the main
  // character nor a current teammate (slot cleared or swapped under an
  // open editor); there is no member tag to show them under.
  const member =
    !editorKey || editorKey === character.key
      ? ('0' as const)
      : teammateIndex >= 0
        ? pandoTeammateMembers[teammateIndex]
        : undefined

  // Slot cleared/swapped, or the shared record deleted elsewhere (the slim
  // editor itself has no delete button): close instead of leaving the
  // modal on a skeleton or under the wrong member tag.
  useEffect(() => {
    if (editorKey && (!member || !editorCharacter)) closeBuildEditor()
  }, [closeBuildEditor, editorCharacter, editorKey, member])

  const tag = useMemo(
    () => ({ src: member ?? '0', dst: null, preset: 'preset0' as const }),
    [member]
  )
  const showSharedNote =
    !!editorKey && teammateIndex >= 0 && dismissedKey !== editorKey

  return (
    <>
      <TagContext.Provider value={tag}>
        <CharacterEditor
          characterKey={member ? editorKey : undefined}
          onClose={closeBuildEditor}
        />
      </TagContext.Provider>
      {/* Snackbar, not a line inside the modal: `CharacterEditor` lives in
          formula-ui and takes no children, and a second modal just for the
          warning would duplicate it. Snackbar stacks above the MUI modal,
          stays visible on touch (a tooltip would not), and is dismissible
          so it never permanently covers the editor's bottom rows. */}
      {showSharedNote && (
        <Snackbar
          open
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          sx={{ maxWidth: 'calc(100vw - 16px)' }}
        >
          <Alert
            severity="info"
            variant="filled"
            data-testid="teammateSharedProfileNote"
            onClose={() => setDismissedKey(editorKey)}
          >
            {t('editTeammateSharedNote')}
          </Alert>
        </Snackbar>
      )}
    </>
  )
}
