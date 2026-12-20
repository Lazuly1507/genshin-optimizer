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
import { Button, Grid, Stack, ToggleButton, Typography } from '@mui/material'
import { Suspense, useContext, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

  return (
    <Stack
      sx={{
        gap: 1,
      }}
    >
      <OnFieldSelector />
      <ResonanceTicksSection />
      <Grid container spacing={1} columns={{ xs: 1, md: 3 }}>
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
        {pandoTeammateMembers.map((member, slot) => (
          <TeammateSlotColumn
            key={member}
            member={member}
            teammateKey={pandoTeam.teammates[slot] ?? ''}
            onPick={() => setPickingSlot(slot as 0 | 1 | 2)}
            onClear={() =>
              database.pandoTeams.setTeammate(
                character.key,
                slot as 0 | 1 | 2,
                ''
              )
            }
            addLabel={t('addTeammate', { n: slot + 1 })}
          />
        ))}
      </Grid>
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
  addLabel,
}: {
  member: (typeof pandoTeammateMembers)[number]
  teammateKey: CharacterKey | ''
  onPick: () => void
  onClear: () => void
  addLabel: string
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  return (
    <Grid size={1}>
      <Stack
        sx={{
          gap: 1,
          height: '100%',
        }}
      >
        <Button
          fullWidth
          color={teammateKey ? 'success' : 'primary'}
          onClick={onPick}
        >
          {teammateKey ? (
            <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
          ) : (
            addLabel
          )}
        </Button>
        {teammateKey ? (
          <>
            <Button color="error" variant="outlined" onClick={onClear}>
              {t('removeTeammate')}
            </Button>
            <TeammateBuffs member={member} teammateKey={teammateKey} />
          </>
        ) : null}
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
