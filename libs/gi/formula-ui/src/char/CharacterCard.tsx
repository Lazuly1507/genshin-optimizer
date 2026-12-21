import {
  CardThemed,
  ConditionalWrapper,
  SqBadge,
  StarsDisplay,
} from '@genshin-optimizer/common/ui'
import {
  allArtifactSlotKeys,
  type CharacterKey,
  getCharMaxLevel,
} from '@genshin-optimizer/gi/consts'
import {
  useArtifacts,
  useCharacter,
  useCharMeta,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
// Leaf module (a type import from gi/consts only, 0 sheets, no page
// chunk): the one C3/C5 +3 table /characters uses, kept honest against
// the Pando formula source by talentBoosts.test.ts. Imported by subpath
// so the characters page itself never enters the /optimize bundle.
import { displayedTalent } from '@genshin-optimizer/gi/pando-page-characters/talentBoosts'
import { getCharEle, getCharStat } from '@genshin-optimizer/gi/stats'
import {
  ArtifactCardPico,
  CharacterCardHeader,
  CharacterName,
  type RollColorKey,
  WeaponCardPico,
} from '@genshin-optimizer/gi/ui'
import FavoriteIcon from '@mui/icons-material/Favorite'
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder'
import {
  Box,
  CardActionArea,
  Chip,
  Grid,
  IconButton,
  Skeleton,
  Typography,
} from '@mui/material'
import type { ReactNode } from 'react'
import { Suspense, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { pandoCardSx } from '../pandoCardSx'

export function CharacterCard({
  characterKey,
  onClick,
}: {
  characterKey: CharacterKey
  onClick?: (characterKey: CharacterKey) => void
}) {
  const database = useDatabase()
  const character = useCharacter(characterKey)
  const { favorite } = useCharMeta(characterKey)
  const onClickHandler = useCallback(
    () => characterKey && onClick?.(characterKey),
    [characterKey, onClick]
  )
  const actionWrapperFunc = useCallback(
    (children: ReactNode) => (
      <CardActionArea onClick={onClickHandler} sx={{ height: 'auto' }}>
        {children}
      </CardActionArea>
    ),
    [onClickHandler]
  )

  return (
    <Suspense
      fallback={<Skeleton variant="rectangular" width="100%" height={180} />}
    >
      <CardThemed
        bgt="light"
        sx={{
          position: 'relative',
          width: '100%',
          ...pandoCardSx,
          ':hover': {
            borderColor: 'rgba(200,200,200,0.8)',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            position: 'absolute',
            zIndex: 2,
            opacity: 0.7,
          }}
        >
          <IconButton
            sx={{ p: 0.5 }}
            onClick={() =>
              database.charMeta.set(characterKey, { favorite: !favorite })
            }
          >
            {favorite ? <FavoriteIcon /> : <FavoriteBorderIcon />}
          </IconButton>
        </Box>
        <ConditionalWrapper condition={!!onClick} wrapper={actionWrapperFunc}>
          {character ? (
            <>
              <CharacterCardHeader characterKey={characterKey}>
                <CharacterCardHeaderContent characterKey={characterKey} />
              </CharacterCardHeader>
              <Box sx={{ p: 1, width: '100%' }}>
                <CharacterCardEquipmentRow characterKey={characterKey} />
              </Box>
            </>
          ) : (
            <Skeleton variant="rectangular" width="100%" height={300} />
          )}
        </ConditionalWrapper>
      </CardThemed>
    </Suspense>
  )
}

export function CharacterCardHeaderContent({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const { t } = useTranslation('page_character')
  const { gender } = useDBMeta()
  const character = useCharacter(characterKey)
  const charStat = getCharStat(characterKey)
  const characterEle = getCharEle(characterKey)
  if (!character) return null
  const { level, ascension, constellation, talent } = character

  return (
    <>
      <Chip
        label={
          <Typography variant="subtitle1">
            <CharacterName characterKey={characterKey} gender={gender} />
          </Typography>
        }
        size="small"
        color={characterEle}
        sx={{ opacity: 0.85 }}
      />
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          alignItems: 'center',
          textShadow: '0 0 5px gray',
        }}
      >
        <Box>
          <Typography
            component="span"
            variant="h6"
            sx={{
              whiteSpace: 'nowrap',
            }}
          >
            Lv. {level}
          </Typography>
          <Typography
            component="span"
            variant="h6"
            sx={{
              color: 'text.secondary',
            }}
          >
            /{getCharMaxLevel(level, ascension)}
          </Typography>
        </Box>
        <Typography
          component="span"
          sx={{
            whiteSpace: 'nowrap',
            opacity: 0.85,
          }}
        >
          <SqBadge
            color={
              `roll${constellation < 3 ? 3 : constellation}` as RollColorKey
            }
            sx={{ color: '#FFF' }}
          >
            <strong>C{constellation}</strong>
          </SqBadge>
        </Typography>
      </Box>
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          opacity: 0.85,
        }}
      >
        {(['auto', 'skill', 'burst'] as const).map((talentKey) => {
          // Same display as /characters: the DB keeps the base level, the
          // chip shows base + C3/C5 +3 (the number the solver applies),
          // boosted chips in `info` with the base level in the tooltip.
          // /optimize used to paint the raw base levels here.
          const shown = displayedTalent(
            characterKey,
            constellation,
            talentKey,
            talent[talentKey]
          )
          return (
            <Chip
              key={talentKey}
              size="small"
              color={shown.boost ? 'info' : 'secondary'}
              data-talent={talentKey}
              data-boost={shown.boost || undefined}
              title={
                shown.boost
                  ? t('pando.talentBoosted', {
                      base: shown.base,
                      c: shown.from,
                    })
                  : undefined
              }
              label={<strong>{shown.total}</strong>}
            />
          )
        })}
      </Box>
      <Typography
        variant="h6"
        sx={{
          lineHeight: 1,
        }}
      >
        <StarsDisplay stars={charStat.rarity} colored inline />
      </Typography>
    </>
  )
}

function CharacterCardEquipmentRow({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const character = useCharacter(characterKey)
  const arts = useArtifacts(character?.equippedArtifacts)
  const artifacts = useMemo(
    () =>
      allArtifactSlotKeys.map((slotKey) => [slotKey, arts[slotKey]] as const),
    [arts]
  )
  if (!character) return null
  return (
    <Box>
      <Grid container columns={6} spacing={0.5}>
        <Grid
          size={1}
          sx={{
            height: '100%',
          }}
        >
          <WeaponCardPico weaponId={character.equippedWeapon} />
        </Grid>
        {artifacts.map(([slotKey, art]) => (
          <Grid key={slotKey} size={1}>
            <ArtifactCardPico artifactObj={art} slotKey={slotKey} />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
