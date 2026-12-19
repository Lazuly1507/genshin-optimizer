import { CardThemed, SqBadge, StarsDisplay } from '@genshin-optimizer/common/ui'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import {
  allArtifactSlotKeys,
  getCharMaxLevel,
} from '@genshin-optimizer/gi/consts'
import {
  useArtifacts,
  useCharacter,
  useCharMeta,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import { getCharEle, getCharStat } from '@genshin-optimizer/gi/stats'
import FavoriteIcon from '@mui/icons-material/Favorite'
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder'
import {
  Box,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Skeleton,
  Typography,
} from '@mui/material'
import { Suspense } from 'react'
import { ArtifactCardPico } from '../artifact/ArtifactCardPico'
import type { RollColorKey } from '../artifact/util'
import { WeaponCardPico } from '../weapon/WeaponCardPico'
import {
  CharacterCardHeader,
  HeaderContentNew,
} from './card/CharacterCardHeader'
import { CharacterName } from './Trans'

/**
 * Sheets-free character card (header + equipped weapon/artifacts), used for
 * the character-selection tooltip. It mirrors the legacy
 * `CharacterCard hideStats` rendering using only gi/db, gi/stats, gi/assets
 * and localization, so libs/gi/sheets (WR) stays out of Pando bundles.
 * Differences from the legacy card: talent chips show the stored talent
 * levels (same as the Pando CharacterCard) instead of WR-computed totals,
 * so constellation +3 boosts are not highlighted in this tooltip, and there
 * is no computed-stats section (the legacy tooltip hid stats anyway).
 * Beta characters render like any other: name/element/rarity come from
 * gi/stats + localization and art from gi/assets, with no sheet lookup.
 */
export function CharacterCardLite({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const database = useDatabase()
  const character = useCharacter(characterKey)
  const { favorite } = useCharMeta(characterKey)
  return (
    <Suspense
      fallback={<Skeleton variant="rectangular" width="100%" height={300} />}
    >
      <CardThemed
        bgt="light"
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid rgba(200,200,200,0.3)',
          ':hover': {
            border: '1px solid rgba(200,200,200,0.8)',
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
            onClick={(_) =>
              database.charMeta.set(characterKey, { favorite: !favorite })
            }
          >
            {favorite ? <FavoriteIcon /> : <FavoriteBorderIcon />}
          </IconButton>
        </Box>
        {character ? (
          <>
            <CharacterCardHeader characterKey={characterKey}>
              <HeaderContentLite characterKey={characterKey} />
            </CharacterCardHeader>
            <Box
              sx={{
                p: 1,
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                flexGrow: 1,
              }}
            >
              <EquipmentRowLite characterKey={characterKey} />
            </Box>
          </>
        ) : (
          <>
            <CharacterCardHeader characterKey={characterKey}>
              <HeaderContentNew characterKey={characterKey} />
            </CharacterCardHeader>
            <CardContent
              sx={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                flexGrow: 1,
                height: '100%',
              }}
            />
          </>
        )}
      </CardThemed>
    </Suspense>
  )
}

function HeaderContentLite({ characterKey }: { characterKey: CharacterKey }) {
  const { gender } = useDBMeta()
  const character = useCharacter(characterKey)
  const charStat = getCharStat(characterKey)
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
        color={getCharEle(characterKey)}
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
            sx={{ whiteSpace: 'nowrap' }}
          >
            Lv. {level}
          </Typography>
          <Typography
            component="span"
            variant="h6"
            sx={{ color: 'text.secondary' }}
          >
            /{getCharMaxLevel(level, ascension)}
          </Typography>
        </Box>
        <Typography
          component="span"
          sx={{ whiteSpace: 'nowrap', opacity: 0.85 }}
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
      <Box sx={{ display: 'flex', gap: 1, opacity: 0.85 }}>
        <Chip
          size="small"
          color="secondary"
          label={<strong>{talent.auto}</strong>}
        />
        <Chip
          size="small"
          color="secondary"
          label={<strong>{talent.skill}</strong>}
        />
        <Chip
          size="small"
          color="secondary"
          label={<strong>{talent.burst}</strong>}
        />
      </Box>
      <Typography variant="h6" sx={{ lineHeight: 1 }}>
        <StarsDisplay stars={charStat.rarity} colored inline />
      </Typography>
    </>
  )
}

function EquipmentRowLite({ characterKey }: { characterKey: CharacterKey }) {
  const character = useCharacter(characterKey)
  const arts = useArtifacts(character?.equippedArtifacts)
  if (!character) return null
  return (
    <Box>
      <Grid container columns={6} spacing={0.5}>
        <Grid size={1} sx={{ height: '100%' }}>
          <WeaponCardPico weaponId={character.equippedWeapon} />
        </Grid>
        {allArtifactSlotKeys.map((slotKey) => (
          <Grid key={slotKey} size={1}>
            <ArtifactCardPico artifactObj={arts[slotKey]} slotKey={slotKey} />
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
