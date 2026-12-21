import { SolidToggleButtonGroup } from '@genshin-optimizer/common/ui'
import { TagContext } from '@genshin-optimizer/game-opt/formula-ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { charKeyToLocGenderedCharKey } from '@genshin-optimizer/gi/consts'
import type { PandoMember } from '@genshin-optimizer/gi/db'
import {
  pandoMembers,
  pandoTeammateMembers,
  pandoTeamSrcKeys,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  useCharacter,
  useDatabase,
  useDBMeta,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { isMember, resolveActiveMember } from '@genshin-optimizer/gi/formula'
import { TeammateBuffSheetDisplay } from '@genshin-optimizer/gi/formula-ui'
import {
  CharacterName,
  CharacterSingleSelectionModal,
} from '@genshin-optimizer/gi/ui'
import EditIcon from '@mui/icons-material/Edit'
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
import { Suspense, useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useOptimizePage } from './context/OptimizePageContext'
import {
  EquippedConditionals,
  MemberConditionalProvider,
} from './MemberConditionals'
import { ResonanceTicksSection } from './ResonanceTicks'

export function TeammatesSection() {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
  const pandoTeam = useRequiredPandoTeam()
  const [pickingSlot, setPickingSlot] = useState<0 | 1 | 2>()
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
      <OnFieldSelector />
      <ResonanceTicksSection />
      <Suspense fallback={false}>
        <CharacterSingleSelectionModal
          show={pickingSlot !== undefined}
          onHide={() => setPickingSlot(undefined)}
          onSelect={(ck) => {
            if (pickingSlot === undefined) return
            database.chars.getWithInitWeapon(ck)
            database.pandoTeams.setTeammate(character.key, pickingSlot, ck)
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
              onClear={() =>
                database.pandoTeams.setTeammate(
                  character.key,
                  slot as 0 | 1 | 2,
                  ''
                )
              }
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
  const database = useDatabase()
  const { character } = useContext(CharacterContext)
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
          database.pandoTeams.setActiveMember(character.key, value)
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
}: {
  member: (typeof pandoTeammateMembers)[number]
  teammateKey: CharacterKey
  onPick: () => void
  onClear: () => void
}) {
  const { t, i18n } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const { character } = useContext(CharacterContext)
  const { openBuildEditor } = useOptimizePage()
  const teammate = useCharacter(teammateKey)
  // Only a real, distinct teammate record can be edited: a slot whose
  // shared record was deleted, or a duplicate of the main character (the
  // calc skips those entries), gets no button rather than a dead modal.
  const editable = !!teammate && teammateKey !== character.key
  const editLabel = t('editTeammate', {
    name: i18n.t(
      `charNames_gen:${charKeyToLocGenderedCharKey(teammateKey, gender ?? 'F')}`,
      { defaultValue: teammateKey }
    ),
  })
  return (
    <Grid size={1}>
      <Stack sx={{ gap: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', gap: 1, minWidth: 0 }}>
          <Button
            color="success"
            onClick={onPick}
            sx={{ flex: 1, minWidth: 0 }}
          >
            <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
          </Button>
          {editable && (
            <Tooltip title={editLabel}>
              <IconButton
                size="small"
                aria-label={editLabel}
                data-testid={`editTeammate-${teammateKey}`}
                onClick={() => openBuildEditor(teammateKey)}
                sx={{ flexShrink: 0, alignSelf: 'center' }}
              >
                <EditIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Button
            color="error"
            variant="outlined"
            onClick={onClear}
            sx={{ flexShrink: 0 }}
          >
            {t('removeTeammate')}
          </Button>
        </Box>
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
              <EquippedConditionals character={teammate} layout="stack" />
            </>
          ) : null}
        </Stack>
      </TagContext.Provider>
    </MemberConditionalProvider>
  )
}
