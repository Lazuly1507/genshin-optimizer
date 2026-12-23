import { SolidToggleButtonGroup } from '@genshin-optimizer/common/ui'
import { TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import type { PandoMember } from '@genshin-optimizer/gi/db'
import {
  pandoMembers,
  pandoTeammateMembers,
  pandoTeamSrcKeys,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  PandoTeamProjectionContext,
  useCharacter,
  useDatabase,
  useDBMeta,
  usePandoTeamWriter,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { isMember, resolveActiveMember } from '@genshin-optimizer/gi/formula'
import { TeammateBuffSheetDisplay } from '@genshin-optimizer/gi/formula-ui'
import {
  CharacterName,
  CharacterSingleSelectionModal,
} from '@genshin-optimizer/gi/ui'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import {
  Box,
  Button,
  Grid,
  IconButton,
  Stack,
  ToggleButton,
  Tooltip,
  Typography,
} from '@mui/material'
import { Suspense, useCallback, useContext, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useResolvedMemberGear } from './hooks/useResolvedMemberGear'
import { MemberLoadoutBar, TeamLoadoutConflictAlert } from './LoadoutPicker'
import {
  EquippedConditionals,
  MemberConditionalProvider,
} from './MemberConditionals'
import { ResonanceTicksSection } from './ResonanceTicks'
import { TeammateQuickEditDialog } from './TeammateQuickEditDialog'

export function TeammatesSection() {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const writer = usePandoTeamWriter(character.key)
  const pandoTeam = useRequiredPandoTeam()
  const [pickingSlot, setPickingSlot] = useState<0 | 1 | 2>()
  const [editKey, setEditKey] = useState<CharacterKey>()
  const navigate = useNavigate()
  const projection = useContext(PandoTeamProjectionContext)
  // Same tab jump as TeamSwitcher's onSelectTab (b2f5013b): same teamId,
  // replace, no new route.
  const openTab = useCallback(
    (ck: CharacterKey) => {
      const teamId = projection?.teamId
      database.dbMeta.set({
        optCharKey: ck,
        ...(teamId ? { optTeamId: teamId } : {}),
      })
      navigate(`/optimize/${ck}${teamId ? `?team=${teamId}` : ''}`, {
        replace: true,
      })
    },
    [database.dbMeta, navigate, projection?.teamId]
  )
  // Dialog lifecycle: close if the edited teammate leaves the team.
  const editValid =
    editKey && pandoTeam.teammates.includes(editKey) ? editKey : undefined
  const slots = pandoTeammateMembers.map((member, slot) => ({
    member,
    slot,
    teammateKey: pandoTeam.teammates[slot] ?? '',
  }))
  const occupied = slots.filter(
    (x): x is typeof x & { teammateKey: CharacterKey } => !!x.teammateKey
  )
  const empty = slots.filter((x) => !x.teammateKey)

  return (
    <Stack
      sx={{
        gap: 1,
      }}
    >
      <TeammateQuickEditDialog
        teammateKey={editValid}
        onClose={() => setEditKey(undefined)}
        onOpenTab={openTab}
      />
      <OnFieldSelector />
      <ResonanceTicksSection />
      <TeamLoadoutConflictAlert />
      <Suspense fallback={false}>
        <CharacterSingleSelectionModal
          show={pickingSlot !== undefined}
          onHide={() => setPickingSlot(undefined)}
          onSelect={(ck) => {
            if (pickingSlot === undefined) return
            database.chars.getWithInitWeapon(ck)
            writer.setTeammate(pickingSlot, ck)
            setPickingSlot(undefined)
          }}
        />
      </Suspense>
      {/* M1.5b: occupied slots share the full row (1 teammate = full
          width, 2 = halves, 3 = thirds) instead of always pinning one
          teammate into a third with two empty columns; empty slots are
          just add buttons in a row below. */}
      {occupied.length > 0 && (
        <Grid
          container
          spacing={1}
          columns={{ xs: 1, md: occupied.length }}
          sx={{ alignItems: 'flex-start' }}
        >
          {occupied.map(({ member, slot, teammateKey }) => (
            <TeammateSlotColumn
              key={member}
              member={member}
              teammateKey={teammateKey}
              onPick={() => setPickingSlot(slot as 0 | 1 | 2)}
              onClear={() => writer.setTeammate(slot as 0 | 1 | 2, '')}
              onQuickEdit={() => setEditKey(teammateKey)}
              onOpenTab={() => openTab(teammateKey)}
            />
          ))}
        </Grid>
      )}
      {empty.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {empty.map(({ slot }) => (
            <Button
              key={slot}
              color="primary"
              variant="outlined"
              onClick={() => setPickingSlot(slot as 0 | 1 | 2)}
              sx={{ flex: { xs: '1 1 100%', sm: '0 1 auto' } }}
            >
              {t('addTeammate', { n: slot + 1 })}
            </Button>
          ))}
        </Box>
      )}
    </Stack>
  )
}

function OnFieldSelector() {
  const { t } = useTranslation('page_optimize')
  const { character } = useContext(CharacterContext)
  const writer = usePandoTeamWriter(character.key)
  const pandoTeam = useRequiredPandoTeam()
  const { gender } = useDBMeta()
  const activeMember = resolveActiveMember(
    pandoTeamSrcKeys(pandoTeam.teammates).filter(isMember),
    pandoTeam.activeMember
  )
  return (
    <Stack
      sx={{
        gap: 0.5,
      }}
    >
      <Typography variant="subtitle2">{t('onField')}</Typography>
      <SolidToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={activeMember}
        onChange={(_, value: PandoMember | null) => {
          if (!value) return
          writer.setActiveMember(value)
        }}
      >
        {pandoMembers.map((member) => {
          const teammateKey =
            member === '0'
              ? character.key
              : (pandoTeam.teammates[+member - 1] ?? '')
          return (
            <ToggleButton key={member} value={member} disabled={!teammateKey}>
              {teammateKey ? (
                <CharacterName
                  characterKey={teammateKey}
                  gender={gender ?? 'F'}
                />
              ) : (
                t('teammateSlot', { n: +member })
              )}
            </ToggleButton>
          )
        })}
      </SolidToggleButtonGroup>
    </Stack>
  )
}

function TeammateSlotColumn({
  member,
  teammateKey,
  onPick,
  onClear,
  onQuickEdit,
  onOpenTab,
}: {
  member: (typeof pandoTeammateMembers)[number]
  teammateKey: CharacterKey
  onPick: () => void
  onClear: () => void
  onQuickEdit: () => void
  onOpenTab: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const database = useDatabase()
  const inDb = !!database.chars.get(teammateKey)
  return (
    <Grid size={1}>
      <Stack sx={{ gap: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
          <Button
            color="success"
            onClick={onPick}
            sx={{ flex: 1, minWidth: 0 }}
          >
            <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
          </Button>
          {inDb && (
            <>
              <Tooltip title={t('quickEditTeammate')}>
                <IconButton
                  size="small"
                  aria-label={t('quickEditTeammate')}
                  onClick={onQuickEdit}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={t('openTeammateTab')}>
                <IconButton
                  size="small"
                  aria-label={t('openTeammateTab')}
                  onClick={onOpenTab}
                >
                  <OpenInNewIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
          <Button color="error" variant="outlined" onClick={onClear}>
            {t('removeTeammate')}
          </Button>
        </Box>
        {inDb && <MemberLoadoutBar characterKey={teammateKey} />}
        <TeammateBuffs member={member} teammateKey={teammateKey} />
      </Stack>
    </Grid>
  )
}

function TeammateBuffs({
  member,
  teammateKey,
}: {
  member: (typeof pandoTeammateMembers)[number]
  teammateKey: CharacterKey
}) {
  const { t } = useTranslation('page_optimize')
  const teammate = useCharacter(teammateKey)
  // Tick cards follow the resolved loadout gear the calc uses (M5),
  // resolved by the teammate's original characterKey.
  const gear = useResolvedMemberGear(teammateKey)
  const tag = useMemo(
    () => ({ src: member, dst: '0' as const, preset: 'preset0' as const }),
    [member]
  )
  return (
    <MemberConditionalProvider member={member} characterKey={teammateKey}>
      <TagContext.Provider value={tag}>
        <Stack sx={{ gap: 1 }}>
          <TeammateBuffSheetDisplay characterKey={teammateKey} />
          {/* M1a: the calc always loaded the teammate's weapon/artifacts
              and any stored conditional; this is the missing tick UI for
              them (Noblesse/VV/Tenacity 4pc, Thrilling Tales, ...), stored
              with this member as `src` in the existing team conditionals. */}
          {teammate ? (
            <>
              <Typography variant="subtitle2">
                {t('teammateEquipment')}
              </Typography>
              <EquippedConditionals
                character={teammate}
                layout="stack"
                gear={gear}
              />
            </>
          ) : null}
        </Stack>
      </TagContext.Provider>
    </MemberConditionalProvider>
  )
}
