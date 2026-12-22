import type {
  ArtifactSlotKey,
  CharacterKey,
} from '@genshin-optimizer/gi/consts'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { PandoArtIds, PandoEquipSummary } from '@genshin-optimizer/gi/db'
import { equipPandoBuild } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  useCharacter,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import CheckroomIcon from '@mui/icons-material/Checkroom'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Snackbar,
  TextField,
  Tooltip,
} from '@mui/material'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

export interface EquipableBuild {
  artIds: Partial<Record<ArtifactSlotKey, string | undefined>>
  weaponId?: string
}

function fullArtIds(build: EquipableBuild): PandoArtIds {
  return {
    flower: build.artIds.flower,
    plume: build.artIds.plume,
    sands: build.artIds.sands,
    goblet: build.artIds.goblet,
    circlet: build.artIds.circlet,
  }
}

type Notify = (message: string, severity?: 'success' | 'warning') => void
const NotifyContext = createContext<Notify>(() => {})

/** One snackbar for the whole Builds section (generated + saved). */
export function BuildActionsProvider({ children }: { children: ReactNode }) {
  const [snack, setSnack] = useState<{
    message: string
    severity: 'success' | 'warning'
  } | null>(null)
  const notify = useCallback<Notify>((message, severity = 'success') => {
    setSnack({ message, severity })
  }, [])
  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        open={!!snack}
        autoHideDuration={5000}
        onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity={snack?.severity ?? 'success'}
          onClose={() => setSnack(null)}
          data-testid="buildSnackbar"
          sx={{ maxWidth: '92vw' }}
        >
          {snack?.message}
        </Alert>
      </Snackbar>
    </NotifyContext.Provider>
  )
}

export function useBuildNotify() {
  return useContext(NotifyContext)
}

/** True when the build is exactly what the character currently wears. */
export function useIsEquipped(build: EquipableBuild): boolean {
  const { character } = useContext(CharacterContext)
  const equipped = useCharacter(character.key)
  if (!equipped) return false
  if (build.weaponId && build.weaponId !== equipped.equippedWeapon) return false
  return allArtifactSlotKeys.every(
    (slot) =>
      (build.artIds[slot] ?? '') === (equipped.equippedArtifacts[slot] ?? '')
  )
}

function charNameKey(key: CharacterKey, gender: string) {
  // charNames_gen keys Traveler by element+gender (TravelerAnemoF).
  return key.startsWith('Traveler') && key.length > 'Traveler'.length
    ? `${key}${gender}`
    : key
}

function useEquipSummaryMessage() {
  const { t } = useTranslation(['page_optimize', 'artifact', 'charNames_gen'])
  const { gender } = useDBMeta()
  return useCallback(
    (summary: PandoEquipSummary) => {
      const parts: string[] = []
      const swappedNames = [
        ...new Set<CharacterKey>([
          ...summary.swappedArtifacts.map((s) => s.fromCharacterKey),
          ...(summary.weaponSwappedWith ? [summary.weaponSwappedWith] : []),
        ]),
      ].map((key) =>
        t(`charNames_gen:${charNameKey(key, gender ?? 'F')}`, {
          defaultValue: key,
        })
      )
      parts.push(
        swappedNames.length
          ? t('equipSwapped', { names: swappedNames.join(', ') })
          : t('equipDone')
      )
      if (summary.missingArtifacts.length)
        parts.push(
          t('equipMissingSlots', {
            slots: summary.missingArtifacts
              .map((slot) => t(`artifact:slotName.${slot}`))
              .join(', '),
          })
        )
      if (summary.weaponMissing) parts.push(t('weaponMissingNote'))
      if (summary.weaponTypeMismatch) parts.push(t('weaponTypeMismatchNote'))
      const warning =
        summary.missingArtifacts.length > 0 ||
        summary.weaponMissing ||
        summary.weaponTypeMismatch
      return { message: parts.join(' '), warning }
    },
    [t, gender]
  )
}

export function EquipBuildButton({
  build,
  testId,
}: {
  build: EquipableBuild
  testId: string
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const notify = useBuildNotify()
  const summaryMessage = useEquipSummaryMessage()
  const isEquipped = useIsEquipped(build)
  if (isEquipped)
    return (
      <Chip
        size="small"
        color="success"
        label={t('equippedBadge')}
        data-testid={`${testId}-equipped`}
      />
    )
  return (
    <Button
      color="info"
      size="small"
      startIcon={<CheckroomIcon />}
      data-testid={testId}
      onClick={() => {
        const summary = equipPandoBuild(database, character.key, {
          artIds: fullArtIds(build),
          weaponId: build.weaponId,
        })
        const { message, warning } = summaryMessage(summary)
        notify(message, warning ? 'warning' : 'success')
      }}
    >
      {t('equipToCrr')}
    </Button>
  )
}

/** Suggested save name: "<Character> · <dominant set / weapon>". */
function useSuggestedBuildName(build: EquipableBuild) {
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const { t } = useTranslation([
    'page_optimize',
    'charNames_gen',
    'artifactNames_gen',
    'weaponNames_gen',
  ])
  const { gender } = useDBMeta()
  return useMemo(() => {
    const charName = t(
      `charNames_gen:${charNameKey(character.key, gender ?? 'F')}`,
      {
        defaultValue: character.key,
      }
    )
    const setCounts = new Map<string, number>()
    for (const slot of allArtifactSlotKeys) {
      const artId = build.artIds[slot]
      const art = artId ? database.arts.get(artId) : undefined
      if (art) setCounts.set(art.setKey, (setCounts.get(art.setKey) ?? 0) + 1)
    }
    const topSet = [...setCounts.entries()].sort((a, b) => b[1] - a[1])[0]
    const weapon = build.weaponId
      ? database.weapons.get(build.weaponId)
      : undefined
    const detail =
      topSet && topSet[1] >= 2
        ? t(`artifactNames_gen:${topSet[0]}`, { defaultValue: topSet[0] })
        : weapon
          ? t(`weaponNames_gen:${weapon.key}`, { defaultValue: weapon.key })
          : ''
    return detail ? `${charName} · ${detail}` : charName
  }, [build, character.key, database, gender, t])
}

export function SaveBuildButton({
  build,
  score,
  targetLabel,
  mainStatAssumptionLevel,
  testId,
}: {
  build: EquipableBuild
  score?: number
  targetLabel?: string
  mainStatAssumptionLevel?: 0 | 4 | 8 | 12 | 16 | 20
  testId: string
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const notify = useBuildNotify()
  const suggested = useSuggestedBuildName(build)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const save = () => {
    const id = database.pandoSavedBuilds.saveBuild({
      name,
      characterKey: character.key,
      artIds: fullArtIds(build),
      weaponId: build.weaponId,
      score,
      targetLabel: targetLabel || undefined,
      mainStatAssumptionLevel: mainStatAssumptionLevel || undefined,
    })
    if (id) {
      setOpen(false)
      notify(t('buildSaved'))
    }
  }
  return (
    <>
      <Button
        size="small"
        startIcon={<SaveOutlinedIcon />}
        data-testid={testId}
        onClick={() => {
          setName(suggested)
          setOpen(true)
        }}
      >
        {t('saveBuild')}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{t('saveBuildDialogTitle')}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            size="small"
            margin="dense"
            label={t('buildNameLabel')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && name.trim()) save()
            }}
            slotProps={{ htmlInput: { 'data-testid': 'saveBuildName' } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{t('cancel')}</Button>
          <Button
            variant="contained"
            disabled={!name.trim()}
            data-testid="saveBuildConfirm"
            onClick={save}
          >
            {t('saveBuild')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

export function DeleteBuildButton({
  onDelete,
  testId,
  label,
}: {
  onDelete: () => void
  testId: string
  label?: string
}) {
  const { t } = useTranslation('page_optimize')
  const text = label ?? t('deleteBuild')
  return (
    <Tooltip title={text}>
      <IconButton
        size="small"
        color="error"
        aria-label={text}
        data-testid={testId}
        onClick={onDelete}
      >
        <DeleteOutlineIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  )
}
