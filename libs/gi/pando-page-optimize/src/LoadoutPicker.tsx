import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { ResolvedMemberGear } from '@genshin-optimizer/gi/db'
import { useDatabase, useDBMeta } from '@genshin-optimizer/gi/db-ui'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import { Alert, Box, Button, Chip, Stack, Tooltip } from '@mui/material'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  setMemberLoadout,
  useMemberLoadoutGear,
  useOpenTeamRecord,
  useTeamLoadoutConflicts,
} from './hooks/useLoadout'

// Lazy (AGENTS rule 7): the picker dialog — and the build grids in it —
// load on first open, not with /optimize.
const LoadoutPickerDialog = lazy(
  () =>
    import('./LoadoutPickerDialog.js') as unknown as Promise<{
      default: React.ComponentType<{
        characterKey: CharacterKey
        teamId: string
        open: boolean
        onClose: () => void
      }>
    }>
)

/**
 * M5 loadout controls for one team member: current-loadout chip,
 * picker entry point, one-tap back-to-equipped, and the inline
 * warnings for that member's resolved gear. Used on teammate cards,
 * Team Setup slots and (variant `main`) above the main character's
 * equipped grid.
 *
 * The grid/header keep showing EQUIPPED gear (the safer, smaller
 * choice — no read-only loadout grid to keep in sync); the main
 * variant's info note says plainly that stats/scores use the loadout
 * while the grid below edits equipped gear, so a quick-edit can never
 * silently edit `database.chars` thinking it is the loadout.
 */
export function MemberLoadoutBar({
  characterKey,
  teamId: explicitTeamId,
  variant = 'member',
}: {
  characterKey: CharacterKey
  /** Team Setup renders outside the projection and passes its team. */
  teamId?: string
  variant?: 'main' | 'member'
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { record, teamId } = useOpenTeamRecord(explicitTeamId)
  const gear = useMemberLoadoutGear(characterKey, explicitTeamId)
  const [pickerOpen, setPickerOpen] = useState(false)
  // No team record (specs / surfaces without a team): nothing to
  // attach a loadout to, so no controls.
  if (!record || !teamId || !gear) return null
  const buildName =
    gear.source === 'loadout' && gear.buildId
      ? database.pandoSavedBuilds.get(gear.buildId)?.name
      : undefined
  const clear = () =>
    setMemberLoadout(database, teamId, characterKey, undefined)
  return (
    <Stack spacing={0.5} data-testid={`loadoutBar-${characterKey}`}>
      <Box
        sx={{
          display: 'flex',
          gap: 0.5,
          alignItems: 'center',
          flexWrap: 'wrap',
          minWidth: 0,
        }}
      >
        {gear.source === 'loadout' && buildName && (
          <Chip
            size="small"
            color="info"
            data-testid={`loadoutChip-${characterKey}`}
            label={t(variant === 'main' ? 'loadoutChip' : 'loadoutTeamChip', {
              name: buildName,
            })}
            sx={{
              maxWidth: '100%',
              '& .MuiChip-label': { overflowWrap: 'anywhere' },
            }}
          />
        )}
        <Tooltip title={t('loadoutPick')}>
          <Button
            size="small"
            variant="outlined"
            aria-label={t('loadoutPick')}
            data-testid={`loadoutPick-${characterKey}`}
            onClick={() => setPickerOpen(true)}
            sx={{ textTransform: 'none' }}
          >
            {t('loadoutButton')}
          </Button>
        </Tooltip>
        {gear.source !== 'equipped' && (
          <Button
            size="small"
            data-testid={`loadoutClear-${characterKey}`}
            onClick={clear}
            sx={{ textTransform: 'none' }}
          >
            {t('loadoutBackToEquipped')}
          </Button>
        )}
      </Box>
      {variant === 'main' && gear.source === 'loadout' && buildName && (
        <Alert severity="info" sx={{ py: 0 }}>
          {t('loadoutEquippedGridNote', { name: buildName })}
        </Alert>
      )}
      <MemberLoadoutWarnings gear={gear} characterKey={characterKey} />
      {pickerOpen && (
        <Suspense fallback={false}>
          <LoadoutPickerDialog
            characterKey={characterKey}
            teamId={teamId}
            open={pickerOpen}
            onClose={() => setPickerOpen(false)}
          />
        </Suspense>
      )}
    </Stack>
  )
}

/** Inline (never Snackbar) warnings for one member's resolved gear. */
function MemberLoadoutWarnings({
  gear,
  characterKey,
}: {
  gear: ResolvedMemberGear
  characterKey: CharacterKey
}) {
  const { t } = useTranslation(['page_optimize', 'artifact'])
  return (
    <>
      {gear.source === 'fallback_deleted_build' && (
        <Alert
          severity="warning"
          sx={{ py: 0 }}
          data-testid={`loadoutFallback-${characterKey}`}
        >
          {t('loadoutFallback')}
        </Alert>
      )}
      {gear.missingSlots.length > 0 && (
        <Alert
          severity="warning"
          sx={{ py: 0 }}
          data-testid={`loadoutMissingSlots-${characterKey}`}
        >
          {t('loadoutMissingSlots', {
            slots: gear.missingSlots
              .map((slot) => t(`artifact:slotName.${slot}`))
              .join(', '),
          })}
        </Alert>
      )}
      {gear.missingWeapon && (
        <Alert
          severity="warning"
          sx={{ py: 0 }}
          data-testid={`loadoutMissingWeapon-${characterKey}`}
        >
          {t('loadoutMissingWeapon')}
        </Alert>
      )}
    </>
  )
}

/**
 * Yellow inline warning when two members of the open team resolve to
 * the same weapon/artifact (possible now that loadouts are
 * references). Warn-only: nothing is blocked or rewritten.
 */
export function TeamLoadoutConflictAlert({
  teamId: explicitTeamId,
}: {
  teamId?: string
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const conflicts = useTeamLoadoutConflicts(explicitTeamId)
  if (!conflicts.length) return null
  return (
    <Alert severity="warning" sx={{ py: 0 }} data-testid="loadoutConflict">
      {t('loadoutConflict')}{' '}
      {conflicts.map((conflict, i) => (
        <span key={`${conflict.kind}:${conflict.id}`}>
          {i > 0 && ' · '}
          {conflict.members.map((member, j) => (
            <span key={member}>
              {j > 0 && ' + '}
              <CharacterName characterKey={member} gender={gender ?? 'F'} />
            </span>
          ))}
        </span>
      ))}
    </Alert>
  )
}
