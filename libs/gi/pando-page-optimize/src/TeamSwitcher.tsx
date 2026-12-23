import { CardThemed } from '@genshin-optimizer/common/ui'
import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoTeamCached } from '@genshin-optimizer/gi/db'
import { useDatabase, useDBMeta } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx } from '@genshin-optimizer/gi/formula-ui'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import {
  Box,
  Button,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Stored name, else the members, else "unnamed" — never a raw teamId. */
function TeamLabel({ team }: { team: PandoTeamCached }) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  if (team.name) return <>{team.name}</>
  const members = team.members.filter((k): k is CharacterKey => !!k)
  if (!members.length) return <>{t('teamUnnamed')}</>
  return (
    <>
      {members.map((ck, i) => (
        <span key={ck}>
          {i > 0 && ' / '}
          <CharacterName characterKey={ck} gender={gender ?? 'F'} />
        </span>
      ))}
    </>
  )
}

/** Commits on blur/Enter, keyed by teamId at the call site so switching
 * teams never carries a half-typed name over. */
function TeamNameField({ team }: { team: PandoTeamCached }) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const [name, setName] = useState(team.name)
  const commit = () => {
    if (name !== team.name) database.pandoTeams.renameTeam(team.id, name)
  }
  return (
    <TextField
      size="small"
      label={t('teamName')}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      sx={{ flex: '1 1 12em', minWidth: '12em' }}
    />
  )
}

export type TeamTab = 'setup' | CharacterKey

/**
 * Team bar at the top of `/optimize` (step 2, no `/teams` route): pick /
 * create / rename / duplicate / delete a team, then Team Setup or one of
 * the 4 canonical slots. Tabs always stay in canonical slot order —
 * opening a member rotates the calc projection, never this bar. An empty
 * slot is a disabled tab, so the shape of the team is always visible.
 */
export function TeamSwitcher({
  teams,
  team,
  tab,
  onSelectTeam,
  onNewTeam,
  onDuplicateTeam,
  onDeleteTeam,
  onSelectTab,
}: {
  teams: readonly PandoTeamCached[]
  team: PandoTeamCached
  tab: TeamTab
  onSelectTeam: (teamId: string) => void
  onNewTeam: () => void
  onDuplicateTeam: () => void
  onDeleteTeam: () => void
  onSelectTab: (tab: TeamTab) => void
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <CardThemed bgt="light" sx={pandoCardSx} data-testid="teamSwitcher">
      <CardContent sx={{ pt: 1.25, pb: 0.5, px: { xs: 1, sm: 2 }, '&:last-child': { pb: 0.5 } }}>
        <Stack spacing={0.5}>
          <Box
            sx={{
              display: 'flex',
              gap: 1,
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <TextField
              select
              size="small"
              label={t('teamRowLabel')}
              value={team.id}
              onChange={(e) => onSelectTeam(e.target.value)}
              sx={{ flex: '2 1 16em', minWidth: { xs: 0, sm: '16em' } }}
              slotProps={{ htmlInput: { 'data-testid': 'teamSelect' } }}
            >
              {teams.map((x) => (
                <MenuItem key={x.id} value={x.id}>
                  <TeamLabel team={x} />
                </MenuItem>
              ))}
            </TextField>
            <TeamNameField key={team.id} team={team} />
            <Button
              variant="outlined"
              onClick={onNewTeam}
              data-testid="teamNew"
            >
              {t('teamNew')}
            </Button>
            <Button
              variant="outlined"
              onClick={onDuplicateTeam}
              data-testid="teamDuplicate"
            >
              {t('teamDuplicate')}
            </Button>
            <Button
              variant="outlined"
              color="error"
              onClick={() => setConfirmDelete(true)}
              data-testid="teamDelete"
            >
              {t('teamDelete')}
            </Button>
          </Box>
          <Tabs
            value={tab}
            onChange={(_, value: TeamTab) => onSelectTab(value)}
            variant="scrollable"
            scrollButtons="auto"
            aria-label={t('teamRowLabel')}
            sx={{ minHeight: 40, '& .MuiTab-root': { minHeight: 40, py: 0.5 } }}
          >
            <Tab
              value="setup"
              label={t('teamSetup')}
              data-testid="teamTab-setup"
              sx={{ textTransform: 'none' }}
            />
            {team.members.map((ck, slot) =>
              ck ? (
                <Tab
                  key={slot}
                  value={ck}
                  data-testid={`teamTab-${ck}`}
                  data-onfield={team.onField === String(slot) || undefined}
                  sx={{ textTransform: 'none' }}
                  label={
                    <Box
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}
                    >
                      <Box
                        component="img"
                        src={characterAsset(ck, 'icon', gender ?? 'F')}
                        alt=""
                        sx={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          // Same on-field ring as the dashboard header.
                          ...(team.onField === String(slot) && {
                            outline: '2px solid',
                            outlineColor: 'success.main',
                          }),
                        }}
                      />
                      <CharacterName characterKey={ck} gender={gender ?? 'F'} />
                    </Box>
                  }
                />
              ) : (
                <Tab
                  key={slot}
                  value={`empty-${slot}`}
                  disabled
                  data-testid={`teamTab-empty-${slot}`}
                  sx={{ textTransform: 'none' }}
                  label={`${t('teamSlot', { n: slot + 1 })} · ${t('teamSlotEmpty')}`}
                />
              )
            )}
          </Tabs>
        </Stack>
      </CardContent>
      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>{t('teamDelete')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{t('teamDeleteBody')}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>{t('cancel')}</Button>
          <Button
            color="error"
            variant="contained"
            data-testid="teamDeleteConfirm"
            onClick={() => {
              setConfirmDelete(false)
              onDeleteTeam()
            }}
          >
            {t('teamDelete')}
          </Button>
        </DialogActions>
      </Dialog>
    </CardThemed>
  )
}
