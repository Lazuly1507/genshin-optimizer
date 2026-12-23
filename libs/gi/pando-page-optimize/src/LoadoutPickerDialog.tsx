import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoSavedBuildCached } from '@genshin-optimizer/gi/db'
import { useDatabase, useDBMeta } from '@genshin-optimizer/gi/db-ui'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import { CompactBuildEquipGrid } from './CompactBuildEquipGrid'
import { setMemberLoadout, useMemberLoadoutGear } from './hooks/useLoadout'

/**
 * Lazy loadout picker for one member of one team: equipped gear
 * (clears `savedBuildId`) or any saved build of that exact
 * character. Selecting writes only the member config reference —
 * equipped gear and inventory locations never move. Badge
 * separation: `equippedBadge` (Đang mặc) compares `database.chars`;
 * `loadoutTeamChipShort` (Loadout đội) marks the build this team
 * member currently uses. The two are independent and can coexist.
 */
export default function LoadoutPickerDialog({
  characterKey,
  teamId,
  open,
  onClose,
}: {
  characterKey: CharacterKey
  teamId: string
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { gender } = useDBMeta()
  // Re-render if builds are saved/renamed/deleted while open.
  useDataManagerValues(database.pandoSavedBuilds)
  const gear = useMemberLoadoutGear(characterKey, teamId)
  const builds = database.pandoSavedBuilds.forCharacter(characterKey)
  const select = (buildId: string | undefined) => {
    setMemberLoadout(database, teamId, characterKey, buildId)
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      data-testid={`loadoutDialog-${characterKey}`}
    >
      <DialogTitle
        sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
      >
        {t('loadoutPick')}
        <CharacterName characterKey={characterKey} gender={gender ?? 'F'} />
      </DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Alert severity="info" sx={{ py: 0 }}>
          {t('loadoutNote')}
        </Alert>
        {gear?.source === 'fallback_deleted_build' && (
          <Alert severity="warning" sx={{ py: 0 }}>
            {t('loadoutFallback')}
          </Alert>
        )}
        <List disablePadding>
          <ListItemButton
            selected={gear?.source === 'equipped'}
            data-testid="loadoutOption-equipped"
            onClick={() => select(undefined)}
            sx={{ borderRadius: 1 }}
          >
            <ListItemText
              primary={t('equippedBadge')}
              secondary={t('loadoutEquippedDesc')}
            />
            {gear?.source === 'equipped' && (
              <Chip size="small" color="success" label={t('equippedBadge')} />
            )}
          </ListItemButton>
          {builds.map((build) => (
            <LoadoutBuildOption
              key={build.id}
              build={build}
              characterKey={characterKey}
              attached={gear?.source === 'loadout' && gear.buildId === build.id}
              onSelect={() => select(build.id)}
            />
          ))}
        </List>
        {builds.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('loadoutNoSavedBuilds')}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('close')}</Button>
      </DialogActions>
    </Dialog>
  )
}

function LoadoutBuildOption({
  build,
  characterKey,
  attached,
  onSelect,
}: {
  build: PandoSavedBuildCached
  characterKey: CharacterKey
  attached: boolean
  onSelect: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const equipped = database.chars.get(characterKey)
  const isEquipped =
    !!equipped &&
    (!build.weaponId || build.weaponId === equipped.equippedWeapon) &&
    allArtifactSlotKeys.every(
      (slot) =>
        (build.artIds[slot] ?? '') === (equipped.equippedArtifacts[slot] ?? '')
    )
  let missing = 0
  for (const slot of allArtifactSlotKeys) {
    const artId = build.artIds[slot]
    if (artId && database.arts.get(artId)?.slotKey !== slot) missing++
  }
  if (build.weaponId && !database.weapons.get(build.weaponId)) missing++
  return (
    <ListItemButton
      selected={attached}
      data-testid={`loadoutOption-${build.id}`}
      onClick={onSelect}
      sx={{ borderRadius: 1, alignItems: 'flex-start' }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            flexWrap: 'wrap',
          }}
        >
          <Typography
            component="span"
            sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
          >
            {build.name}
          </Typography>
          {attached && (
            <Chip
              size="small"
              color="info"
              label={t('loadoutTeamChipShort')}
              data-testid={`loadoutTeamBadge-${build.id}`}
            />
          )}
          {isEquipped && (
            <Chip size="small" color="success" label={t('equippedBadge')} />
          )}
          {missing > 0 && (
            <Chip
              size="small"
              color="warning"
              label={t('missingPieces', { count: missing })}
            />
          )}
        </Box>
        <Box sx={{ overflowX: 'auto', mt: 0.5 }}>
          <CompactBuildEquipGrid
            weaponId={build.weaponId}
            artIds={build.artIds}
          />
        </Box>
      </Box>
    </ListItemButton>
  )
}
