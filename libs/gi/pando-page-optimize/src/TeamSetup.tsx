import { CardThemed } from '@genshin-optimizer/common/ui'
import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoMember, PandoTeamCached } from '@genshin-optimizer/gi/db'
import { useDatabase, useDBMeta } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx } from '@genshin-optimizer/gi/formula-ui'
import { getCharEle } from '@genshin-optimizer/gi/stats'
import {
  CharacterName,
  CharacterSingleSelectionModal,
} from '@genshin-optimizer/gi/ui'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import {
  Box,
  Button,
  CardContent,
  Checkbox,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Select,
  Stack,
  ToggleButton,
  Typography,
} from '@mui/material'
import { Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EnemyStatsSection } from './EnemyStats'
import { MemberLoadoutBar, TeamLoadoutConflictAlert } from './LoadoutPicker'
import { Beta7350SelectorView } from './OptTargetRow/Beta7350Selector'
import { ResonanceTicksView } from './ResonanceTicks'

type Slot = 0 | 1 | 2 | 3

/**
 * Team Setup tab, inline in `/optimize` (no editor modal; the only dialog
 * is the existing character picker every slot in the app uses): the 4
 * canonical slots, who is on-field, resonance ticks, the team beta gate
 * and the enemy. Everything here is team-level — a member's target,
 * reactions, bonus stats and gear live on their own tab, and gear itself
 * is the shared `database.chars` inventory; a member may additionally
 * reference a saved build as this team's loadout (`savedBuildId`),
 * which never moves equipped gear.
 *
 * Slot edits go through `setTeamMember`/`swapTeamMembers`, which move
 * conditionals (`src` and targeted `dst`) and on-field state with the
 * character and drop a removed occupant's ticks; picking a character who
 * is already in the team moves them, so duplicates cannot exist.
 */
export function TeamSetup({
  team,
  fallbackCharacterKey,
}: {
  team: PandoTeamCached
  /** Only names the enemy section's unused own writer for an empty team. */
  fallbackCharacterKey: CharacterKey
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { gender } = useDBMeta()
  const [pickingSlot, setPickingSlot] = useState<Slot>()
  const teams = database.pandoTeams
  const setTeam = (patch: Partial<PandoTeamCached>) => teams.set(team.id, patch)

  return (
    <Stack spacing={2} data-testid="teamSetup">
      <Suspense fallback={false}>
        <CharacterSingleSelectionModal
          show={pickingSlot !== undefined}
          onHide={() => setPickingSlot(undefined)}
          onSelect={(ck) => {
            if (pickingSlot === undefined) return
            database.chars.getWithInitWeapon(ck)
            teams.setTeamMember(team.id, pickingSlot, ck)
            setPickingSlot(undefined)
          }}
        />
      </Suspense>
      {!team.members.some(Boolean) && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('teamEmptyHint')}
        </Typography>
      )}
      <TeamLoadoutConflictAlert teamId={team.id} />
      <Grid container spacing={1} columns={{ xs: 1, sm: 2, lg: 4 }}>
        {team.members.map((ck, i) => {
          const slot = i as Slot
          const onField = !!ck && team.onField === String(slot)
          return (
            <Grid key={slot} size={1}>
              <CardThemed bgt="light" sx={pandoCardSx}>
                <CardContent>
                  <Stack spacing={1} data-testid={`teamSlot-${slot}`}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                      }}
                    >
                      <Typography variant="subtitle2" sx={{ flex: 1 }}>
                        {t('teamSlot', { n: slot + 1 })}
                      </Typography>
                      <IconButton
                        size="small"
                        aria-label={t('teamMoveLeft')}
                        disabled={slot === 0}
                        onClick={() =>
                          teams.swapTeamMembers(
                            team.id,
                            slot,
                            (slot - 1) as Slot
                          )
                        }
                      >
                        <ChevronLeftIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        aria-label={t('teamMoveRight')}
                        disabled={slot === 3}
                        onClick={() =>
                          teams.swapTeamMembers(
                            team.id,
                            slot,
                            (slot + 1) as Slot
                          )
                        }
                      >
                        <ChevronRightIcon />
                      </IconButton>
                    </Box>
                    {ck ? (
                      <Box
                        sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                      >
                        <Box
                          component="img"
                          src={characterAsset(ck, 'icon', gender ?? 'F')}
                          alt=""
                          sx={{
                            width: 48,
                            height: 48,
                            borderRadius: '50%',
                            ...(onField && {
                              outline: '2px solid',
                              outlineColor: 'success.main',
                            }),
                          }}
                        />
                        <Typography variant="subtitle1">
                          <CharacterName
                            characterKey={ck}
                            gender={gender ?? 'F'}
                          />
                        </Typography>
                      </Box>
                    ) : (
                      <Typography
                        variant="body2"
                        sx={{ color: 'text.secondary', py: 1.5 }}
                      >
                        {t('teamSlotEmpty')}
                      </Typography>
                    )}
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setPickingSlot(slot)}
                      >
                        {t('teamAddCharacter')}
                      </Button>
                      {ck && (
                        <Button
                          size="small"
                          color="error"
                          variant="outlined"
                          onClick={() => teams.setTeamMember(team.id, slot, '')}
                        >
                          {t('removeTeammate')}
                        </Button>
                      )}
                    </Box>
                    {ck && (
                      <MemberLoadoutBar characterKey={ck} teamId={team.id} />
                    )}
                    <ToggleButton
                      size="small"
                      value={String(slot)}
                      selected={onField}
                      disabled={!ck}
                      color={onField ? 'success' : 'standard'}
                      aria-pressed={onField}
                      data-testid={`teamOnField-${slot}`}
                      onChange={() =>
                        setTeam({ onField: String(slot) as PandoMember })
                      }
                      sx={{
                        alignSelf: 'flex-start',
                        textTransform: 'none',
                        ...(onField && {
                          fontWeight: 600,
                          '&.Mui-selected': {
                            bgcolor: 'success.main',
                            color: 'success.contrastText',
                            '&:hover': { bgcolor: 'success.dark' },
                          },
                        }),
                      }}
                    >
                      {onField ? t('onFieldActive') : t('chooseOnField')}
                    </ToggleButton>
                  </Stack>
                </CardContent>
              </CardThemed>
            </Grid>
          )
        })}
      </Grid>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('teamGearNote')}
      </Typography>
      <CardThemed bgt="light" sx={pandoCardSx}>
        <CardContent>
          <Stack spacing={2}>
            <ResonanceTicksView
              party={team.members}
              ticks={team}
              onToggle={(key, on) => setTeam({ [key]: on })}
            />
            {team.members.some(
              (k) => k && ['cryo', 'electro'].includes(getCharEle(k))
            ) && (
              <Stack spacing={0.5}>
                <Typography variant="subtitle2">
                  {t('polestarLabel')}
                </Typography>
                <Box sx={{ maxWidth: '24em' }}>
                  <Select
                    size="small"
                    fullWidth
                    data-testid="polestarStacksSelect"
                    value={team.polestarStacks}
                    onChange={(e) =>
                      setTeam({ polestarStacks: Number(e.target.value) })
                    }
                  >
                    <MenuItem value={-1}>{t('polestarOff')}</MenuItem>
                    {Array.from({ length: 13 }, (_, stack) => (
                      <MenuItem key={stack} value={stack}>
                        {stack}
                        {stack === 0 ? ` (${t('polestarStack0Note')})` : ''}
                      </MenuItem>
                    ))}
                  </Select>
                </Box>
                <FormControlLabel
                  control={
                    <Checkbox
                      data-testid="superconductTick"
                      checked={team.superconduct}
                      onChange={(e) =>
                        setTeam({ superconduct: e.target.checked })
                      }
                    />
                  }
                  label={t('superconductLabel')}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      data-testid="oppInsidePoleTick"
                      checked={team.oppInsidePole}
                      onChange={(e) =>
                        setTeam({ oppInsidePole: e.target.checked })
                      }
                    />
                  }
                  label={
                    <span
                      style={
                        team.superconduct
                          ? { textDecoration: 'line-through' }
                          : undefined
                      }
                    >
                      {t('oppInsidePoleLabel')}
                    </span>
                  }
                />
              </Stack>
            )}
            <Stack spacing={0.5}>
              <Typography variant="subtitle2">{t('beta7350Label')}</Typography>
              <Box sx={{ maxWidth: '24em' }}>
                <Beta7350SelectorView
                  beta7350={team.beta7350}
                  onChange={(beta7350) => setTeam({ beta7350 })}
                />
              </Box>
            </Stack>
          </Stack>
        </CardContent>
      </CardThemed>
      <Stack spacing={1}>
        <Typography variant="subtitle1">{t('enemyStats')}</Typography>
        <EnemyStatsSection
          characterKey={
            team.members.find((k): k is CharacterKey => !!k) ??
            fallbackCharacterKey
          }
          pandoTeam={team}
          showReactions={false}
          writer={{
            set: (patch) => setTeam(patch),
            setEnemyRes: (ele, value) => {
              const fresh = teams.get(team.id)
              if (fresh)
                setTeam({ enemyRes: { ...fresh.enemyRes, [ele]: value } })
            },
          }}
        />
      </Stack>
    </Stack>
  )
}
