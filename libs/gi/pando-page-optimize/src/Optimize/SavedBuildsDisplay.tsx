import { CardThemed } from '@genshin-optimizer/common/ui'
import { allArtifactSlotKeys } from '@genshin-optimizer/gi/consts'
import type { PandoSavedBuildCached } from '@genshin-optimizer/gi/db'
import { findTeamsUsingBuild } from '@genshin-optimizer/gi/db'
import { CharacterContext, useDatabase } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx } from '@genshin-optimizer/gi/formula-ui'
import { ArtifactSetName } from '@genshin-optimizer/gi/ui'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import {
  Box,
  Button,
  CardContent,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { memo, useContext, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CompactBuildEquipGrid } from '../CompactBuildEquipGrid'
import {
  setMemberLoadout,
  useMemberLoadoutGear,
  useOpenTeamRecord,
} from '../hooks/useLoadout'
import { DeleteBuildButton, EquipBuildButton } from './buildActions'

/** Re-render when saved builds or the inventory they reference change. */
function useSavedBuildsVersion() {
  const database = useDatabase()
  const [, setVersion] = useState(0)
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    const unfollows = [
      database.pandoSavedBuilds.followAny(bump),
      database.arts.followAny(bump),
      database.weapons.followAny(bump),
      // Loadout attach state + delete-used-by-teams count.
      database.pandoTeams.followAny(bump),
    ]
    return () => unfollows.forEach((unfollow) => unfollow())
  }, [database])
}

const SavedBuildsDisplay = memo(function SavedBuildsDisplay() {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  useSavedBuildsVersion()
  const builds = database.pandoSavedBuilds.forCharacter(character.key)
  const [open, setOpen] = useState(true)
  return (
    <Box sx={{ mt: 2 }}>
      <Button
        size="small"
        color="inherit"
        data-testid="savedBuildsToggle"
        aria-expanded={open}
        startIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        onClick={() => setOpen((v) => !v)}
        sx={{ textTransform: 'none', fontWeight: 600 }}
      >
        {t('savedBuildsTitle')}
        {builds.length > 0 && (
          <Chip size="small" label={builds.length} sx={{ ml: 1 }} />
        )}
      </Button>
      <Collapse in={open} timeout="auto" unmountOnExit>
        {builds.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
            {t('savedBuildsEmpty')}
          </Typography>
        ) : (
          <Stack spacing={1} sx={{ mt: 1 }}>
            {builds.map((build) => (
              <SavedBuildCard key={build.id} build={build} />
            ))}
          </Stack>
        )}
      </Collapse>
    </Box>
  )
})
export default SavedBuildsDisplay

function SavedBuildCard({ build }: { build: PandoSavedBuildCached }) {
  const { t, i18n } = useTranslation('page_optimize')
  const database = useDatabase()
  const [renameOpen, setRenameOpen] = useState(false)
  const [name, setName] = useState(build.name)
  const [deleteOpen, setDeleteOpen] = useState(false)
  // M5: is this build the current team's loadout for its character?
  // Independent of the Đang mặc badge (which compares database.chars).
  const { teamId } = useOpenTeamRecord()
  const gear = useMemberLoadoutGear(build.characterKey)
  const attachedAsLoadout =
    gear?.source === 'loadout' && gear.buildId === build.id
  const teamsUsing = findTeamsUsingBuild(database, build.id).length

  const { missingCount, setSummary } = useMemo(() => {
    let missing = 0
    const setCounts = new Map<string, number>()
    for (const slot of allArtifactSlotKeys) {
      const artId = build.artIds[slot]
      if (!artId) continue
      const art = database.arts.get(artId)
      if (!art || art.slotKey !== slot) missing++
      else setCounts.set(art.setKey, (setCounts.get(art.setKey) ?? 0) + 1)
    }
    if (build.weaponId && !database.weapons.get(build.weaponId)) missing++
    const summary = [...setCounts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
    return { missingCount: missing, setSummary: summary }
  }, [build, database])

  const rename = () => {
    if (database.pandoSavedBuilds.renameBuild(build.id, name))
      setRenameOpen(false)
  }

  return (
    <CardThemed sx={pandoCardSx} data-testid={`savedBuild-${build.id}`}>
      <CardContent sx={{ '&:last-child': { pb: 1.5 } }}>
        <Stack spacing={1}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              flexWrap: 'wrap',
            }}
          >
            <Typography
              component="span"
              sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {build.name}
            </Typography>
            {missingCount > 0 && (
              <Chip
                size="small"
                color="warning"
                label={t('missingPieces', { count: missingCount })}
              />
            )}
          </Box>
          <Box sx={{ overflowX: 'auto' }}>
            <CompactBuildEquipGrid
              weaponId={build.weaponId}
              artIds={build.artIds}
            />
          </Box>
          {(setSummary.length > 0 ||
            build.score !== undefined ||
            build.targetLabel) && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {setSummary.map(([setKey, count], i) => (
                <span key={setKey}>
                  {i > 0 && ' · '}
                  <ArtifactSetName setKey={setKey as never} /> {count}
                </span>
              ))}
              {build.targetLabel &&
                `${setSummary.length ? ' · ' : ''}${build.targetLabel}`}
              {build.score !== undefined &&
                ` · ${t('savedScore', {
                  score: Math.round(build.score).toLocaleString(i18n.language),
                })}`}
              {!!build.mainStatAssumptionLevel &&
                ` · ${t('assumeMainStatBadge', {
                  lvl: build.mainStatAssumptionLevel,
                })}`}
            </Typography>
          )}
          <Box
            sx={{
              display: 'flex',
              gap: 0.5,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <EquipBuildButton build={build} testId={`equipSaved-${build.id}`} />
            {attachedAsLoadout ? (
              <Chip
                size="small"
                color="info"
                label={t('loadoutTeamChipShort')}
                data-testid={`loadoutTeamBadge-${build.id}`}
              />
            ) : (
              teamId && (
                <Button
                  size="small"
                  data-testid={`useLoadout-${build.id}`}
                  onClick={() =>
                    setMemberLoadout(
                      database,
                      teamId,
                      build.characterKey,
                      build.id
                    )
                  }
                  sx={{ textTransform: 'none' }}
                >
                  {t('loadoutUseForTeam')}
                </Button>
              )
            )}
            <Button
              size="small"
              data-testid={`renameSaved-${build.id}`}
              onClick={() => {
                setName(build.name)
                setRenameOpen(true)
              }}
            >
              {t('renameBuild')}
            </Button>
            <DeleteBuildButton
              testId={`deleteSaved-${build.id}`}
              onDelete={() => setDeleteOpen(true)}
            />
          </Box>
        </Stack>
      </CardContent>
      <Dialog
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{t('renameBuild')}</DialogTitle>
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
              if (e.key === 'Enter' && name.trim()) rename()
            }}
            slotProps={{ htmlInput: { 'data-testid': 'renameBuildName' } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRenameOpen(false)}>{t('cancel')}</Button>
          <Button
            variant="contained"
            disabled={!name.trim()}
            data-testid="renameBuildConfirm"
            onClick={rename}
          >
            {t('renameBuild')}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>{t('deleteBuild')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" data-testid="deleteSavedBody">
            {teamsUsing > 0
              ? t('loadoutDeleteUsedBody', { count: teamsUsing })
              : t('confirmDeleteSavedBody')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>{t('cancel')}</Button>
          <Button
            variant="contained"
            color="error"
            data-testid="deleteSavedConfirm"
            onClick={() => {
              database.pandoSavedBuilds.deleteBuild(build.id)
              setDeleteOpen(false)
            }}
          >
            {t('deleteBuild')}
          </Button>
        </DialogActions>
      </Dialog>
    </CardThemed>
  )
}
