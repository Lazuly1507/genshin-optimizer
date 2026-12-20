import { useDataManagerValues } from '@genshin-optimizer/common/database-ui'
import { CardThemed, ModalWrapper } from '@genshin-optimizer/common/ui'
import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import {
  allTravelerKeys,
  charKeyToLocCharKey,
  talentLimits,
} from '@genshin-optimizer/gi/consts'
import {
  useCharacter,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import { getCharStat, getWeaponStat } from '@genshin-optimizer/gi/stats'
import { CharacterLevelSelect, CharacterName } from '@genshin-optimizer/gi/ui'
import CloseIcon from '@mui/icons-material/Close'
import {
  Box,
  CardContent,
  FormControl,
  FormHelperText,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Typography,
} from '@mui/material'
import { Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { displayedTalent } from './talentBoosts'

/**
 * M3d slim character editor. The formula-ui `CharacterEditor` needs a
 * live calc context (stats display + compare-build equipment grid,
 * which also pulls the legacy OCR artifact editor), and gi/ui's
 * character editor/profile pieces import `libs/gi/sheets`, so neither
 * belongs on a lazy inventory route. This covers the quick edits —
 * level/ascension, constellation, A/E/Q talents (capped by ascension,
 * gi/db schema has the last word) and same-type weapon swap through
 * the db swap — and leaves artifact swapping to /artifacts and
 * /optimize, where the full filter UI already lives.
 */
export function CharacterEditorSlim({
  characterKey,
  onClose,
}: {
  characterKey: CharacterKey | undefined
  onClose: () => void
}) {
  return (
    <ModalWrapper open={!!characterKey} onClose={onClose}>
      <Suspense fallback={<Skeleton variant="rectangular" height={400} />}>
        {characterKey && (
          <Content
            key={characterKey}
            characterKey={characterKey}
            onClose={onClose}
          />
        )}
      </Suspense>
    </ModalWrapper>
  )
}

function Content({
  characterKey,
  onClose,
}: {
  characterKey: CharacterKey
  onClose: () => void
}) {
  const { t } = useTranslation([
    'page_character',
    'weaponNames_gen',
    'charNames_gen',
  ])
  const database = useDatabase()
  const { gender } = useDBMeta()
  const character = useCharacter(characterKey)
  const allWeapons = useDataManagerValues(database.weapons)
  const weaponType = getCharStat(characterKey).weaponType
  const weapons = useMemo(
    () =>
      allWeapons
        .filter((w) => getWeaponStat(w.key).weaponType === weaponType)
        .sort(
          (a, b) =>
            getWeaponStat(b.key).rarity - getWeaponStat(a.key).rarity ||
            b.level - a.level
        ),
    [allWeapons, weaponType]
  )
  if (!character) return null
  const { level, ascension, constellation, talent, equippedWeapon } = character
  const talentMax = talentLimits[ascension]
  const setLevel = (data: { level?: number; ascension?: typeof ascension }) => {
    // Traveler elements share level/ascension, like the Optimize editor.
    if ((allTravelerKeys as readonly string[]).includes(characterKey))
      allTravelerKeys.forEach((key) => {
        if (database.chars.get(key)) database.chars.set(key, data)
      })
    else database.chars.set(characterKey, data)
  }
  return (
    <CardThemed>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box
            component="img"
            src={characterAsset(characterKey, 'icon', gender)}
            alt={characterKey}
            sx={{ width: 64, height: 64 }}
          />
          <Typography variant="h6">
            <CharacterName characterKey={characterKey} gender={gender} />
          </Typography>
          <IconButton onClick={onClose} sx={{ ml: 'auto' }}>
            <CloseIcon />
          </IconButton>
        </Box>
        <CharacterLevelSelect
          level={level}
          ascension={ascension}
          setBoth={setLevel}
        />
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel>{t('page_character:pando.constellation')}</InputLabel>
            <Select
              label={t('page_character:pando.constellation')}
              value={constellation}
              onChange={(e) =>
                database.chars.set(characterKey, {
                  constellation: Number(e.target.value),
                })
              }
            >
              {[0, 1, 2, 3, 4, 5, 6].map((c) => (
                <MenuItem key={c} value={c}>
                  C{c}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {(['auto', 'skill', 'burst'] as const).map((talentKey) => {
            const shown = displayedTalent(
              characterKey,
              constellation,
              talentKey,
              talent[talentKey]
            )
            return (
              <FormControl key={talentKey} size="small" sx={{ minWidth: 170 }}>
                <InputLabel>
                  {t(`page_character:pando.talentFull.${talentKey}`)}
                </InputLabel>
                <Select
                  label={t(`page_character:pando.talentFull.${talentKey}`)}
                  value={Math.min(talent[talentKey], talentMax)}
                  onChange={(e) =>
                    database.chars.set(characterKey, {
                      talent: {
                        ...talent,
                        [talentKey]: Number(e.target.value),
                      },
                    })
                  }
                >
                  {Array.from({ length: talentMax }, (_, i) => i + 1).map(
                    (n) => (
                      <MenuItem key={n} value={n}>
                        {n}
                      </MenuItem>
                    )
                  )}
                </Select>
                {!!shown.boost && (
                  <FormHelperText>
                    {t('page_character:pando.talentBaseNote', {
                      c: shown.from,
                      total: shown.total,
                    })}
                  </FormHelperText>
                )}
              </FormControl>
            )
          })}
        </Box>
        <FormControl size="small" fullWidth>
          <InputLabel>{t('page_character:pando.weapon')}</InputLabel>
          <Select
            label={t('page_character:pando.weapon')}
            value={
              weapons.some((w) => w.id === equippedWeapon) ? equippedWeapon : ''
            }
            onChange={(e) =>
              e.target.value &&
              database.weapons.set(e.target.value, {
                location: charKeyToLocCharKey(characterKey),
              })
            }
          >
            {weapons.map((w) => (
              <MenuItem key={w.id} value={w.id}>
                {t(`weaponNames_gen:${w.key}`)} · Lv. {w.level} · R
                {w.refinement}
                {w.location && w.id !== equippedWeapon
                  ? ` · ${t('page_character:pando.heldBy', { value: t(`charNames_gen:${w.location === 'Traveler' ? 'TravelerF' : w.location}`) })}`
                  : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Typography variant="caption">
          {t('page_character:pando.artifactNote')}
        </Typography>
      </CardContent>
    </CardThemed>
  )
}
