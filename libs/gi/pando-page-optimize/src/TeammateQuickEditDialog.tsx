import { DropdownButton, NumberInputLazy } from '@genshin-optimizer/common/ui'
import { clamp } from '@genshin-optimizer/common/util'
import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { AscensionKey, CharacterKey } from '@genshin-optimizer/gi/consts'
import {
  allTravelerKeys,
  ambiguousLevel,
  ascensionMaxLevel,
  charMaxLevel,
  getCharMaxLevel,
  milestoneLevels,
  talentLimits,
} from '@genshin-optimizer/gi/consts'
import {
  useCharacter,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import { displayedTalent } from '@genshin-optimizer/gi/pando-page-characters/talentBoosts'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormHelperText,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useCallback, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const talentKeys = ['auto', 'skill', 'burst'] as const

/**
 * Phương án B: quick-edit a teammate's level/ascension, constellation
 * and base talents in place, without remounting /optimize or retagging
 * calc. Writes go straight to the shared `database.chars` record (the
 * inline Alert says so); optSignature already watches teammates, so
 * stale flips on its own. Weapon/artifacts stay on the teammate's tab.
 */
export function TeammateQuickEditDialog({
  teammateKey,
  onClose,
  onOpenTab,
}: {
  teammateKey: CharacterKey | undefined
  onClose: () => void
  onOpenTab: (key: CharacterKey) => void
}) {
  const { t } = useTranslation('page_optimize')
  const database = useDatabase()
  const { gender } = useDBMeta()
  const character = useCharacter(teammateKey ?? ('' as CharacterKey))

  // Lifecycle: teammate removed from the slot / deleted from the DB
  // while the dialog is open -> close cleanly, never crash.
  useEffect(() => {
    if (teammateKey && !character) onClose()
  }, [teammateKey, character, onClose])

  if (!teammateKey || !character) return null
  const { level, ascension, constellation, talent } = character
  const talentMax = talentLimits[ascension]
  const setLevel = (data: { level?: number; ascension?: typeof ascension }) => {
    // Traveler elements share level/ascension, like the full editor.
    if ((allTravelerKeys as readonly string[]).includes(teammateKey))
      allTravelerKeys.forEach((key) => {
        if (database.chars.get(key)) database.chars.set(key, data)
      })
    else database.chars.set(teammateKey, data)
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box
          component="img"
          src={characterAsset(teammateKey, 'icon', gender ?? 'F')}
          alt=""
          sx={{ width: 48, height: 48 }}
        />
        <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
      </DialogTitle>
      <DialogContent
        sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 1 }}
      >
        <Alert severity="info" sx={{ py: 0 }}>
          {t('teammateSharedDbNote')}
        </Alert>
        <TeammateLevelSelect
          level={level}
          ascension={ascension}
          setBoth={setLevel}
        />
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
            {t('constellation')}
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={constellation}
            onChange={(_, value: number | null) => {
              if (value === null) return
              database.chars.set(teammateKey, {
                constellation: Math.min(6, Math.max(0, value)),
              })
            }}
            aria-label={t('constellation')}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((c) => (
              <ToggleButton key={c} value={c} aria-label={`C${c}`}>
                C{c}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {talentKeys.map((talentKey) => {
            const shown = displayedTalent(
              teammateKey,
              constellation,
              talentKey,
              talent[talentKey]
            )
            const label = t(
              talentKey === 'auto'
                ? 'talentAuto'
                : talentKey === 'skill'
                  ? 'talentSkill'
                  : 'talentBurst'
            )
            return (
              <FormControl
                key={talentKey}
                size="small"
                sx={{ flex: '1 1 140px' }}
              >
                <InputLabel>{label}</InputLabel>
                <Select
                  label={label}
                  value={Math.min(Math.max(talent[talentKey], 1), talentMax)}
                  onChange={(e) =>
                    database.chars.set(teammateKey, {
                      talent: {
                        ...talent,
                        [talentKey]: Math.min(
                          10,
                          Math.max(1, Number(e.target.value))
                        ),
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
                    {t('talentBoostNote', {
                      c: shown.from,
                      total: shown.total,
                    })}
                  </FormHelperText>
                )}
              </FormControl>
            )
          })}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            onClose()
            onOpenTab(teammateKey)
          }}
        >
          <span>
            {t('openTeammateTab')}{' '}
            <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
          </span>
        </Button>
        <Button variant="contained" onClick={onClose}>
          {t('close')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/**
 * Copied from the original app's `CharacterLevelSelect`
 * (libs/gi/ui) — same layout/helpers — with the level label
 * localized via the existing `ui:sortMap.level` key and the
 * "Select Level" dropdown kept on one line at 390px. Kept local
 * because this batch may not edit the shared gi/ui component.
 */
function TeammateLevelSelect({
  level,
  ascension,
  setBoth,
}: {
  level: number
  ascension: AscensionKey
  setBoth: (action: { level?: number; ascension?: AscensionKey }) => void
}) {
  const { t } = useTranslation('ui')
  const setLevel = useCallback(
    (level = 1) => {
      level = clamp(level, 1, charMaxLevel)
      const ascensionIndex = ascensionMaxLevel.findIndex(
        (ascenML) => level <= ascenML
      )
      // Levels 91..charMaxLevel exceed every ascension cap: keep the
      // highest ascension instead of findIndex's -1.
      const ascension = (
        ascensionIndex === -1
          ? ascensionMaxLevel.length - 1
          : ascensionIndex
      ) as AscensionKey
      setBoth({ level, ascension })
    },
    [setBoth]
  )
  const setAscension = useCallback(() => {
    const lowerAscension = ascensionMaxLevel.findIndex(
      (ascenML) => level !== 90 && level === ascenML
    ) as AscensionKey
    if (ascension === lowerAscension)
      setBoth({ ascension: (ascension + 1) as AscensionKey })
    else setBoth({ ascension: lowerAscension })
  }, [setBoth, ascension, level])
  return (
    <Box sx={{ display: 'flex', flexWrap: 'nowrap', rowGap: '4px' }}>
      <NumberInputLazy
        variant="filled"
        value={level}
        onChange={(e) => {
          setLevel(e || 1)
        }}
        type="number"
        slotProps={{
          htmlInput: {
            min: 0,
            max: 100,
            sx: { width: '4em' },
          },
          input: {
            endAdornment: (
              <InputAdornment position="end" sx={{ width: '100%' }}>
                <Button
                  sx={{ ml: 'auto' }}
                  disabled={!ambiguousLevel(level, charMaxLevel)}
                  onClick={setAscension}
                >
                  <strong>/ {getCharMaxLevel(level, ascension)}</strong>
                </Button>
              </InputAdornment>
            ),
          },
        }}
        sx={{ height: '100%', mr: '4px', flexGrow: 1, minWidth: 0 }}
        label={t('sortMap.level')}
      />
      <DropdownButton
        title={t('selectlevel')}
        sx={{
          borderRadius: '4px',
          width: '100px',
          flexGrow: 1,
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }}
      >
        <MenuItem
          key="100"
          selected={100 === level && 6 === ascension}
          disabled={100 === level && 6 === ascension}
          onClick={() => setBoth({ level: 100, ascension: 6 })}
        >
          Lv. 100
        </MenuItem>
        <MenuItem
          key="95"
          selected={95 === level && 6 === ascension}
          disabled={95 === level && 6 === ascension}
          onClick={() => setBoth({ level: 95, ascension: 6 })}
        >
          Lv. 95
        </MenuItem>
        {[...milestoneLevels].map(([lv, as]) => {
          const selected = lv === level && as === ascension
          return (
            <MenuItem
              key={`${lv}/${as}`}
              selected={selected}
              disabled={selected}
              onClick={() => setBoth({ level: lv, ascension: as })}
            >
              {lv === ascensionMaxLevel[as]
                ? `Lv. ${lv}`
                : `Lv. ${lv}/${ascensionMaxLevel[as]}`}
            </MenuItem>
          )
        })}
      </DropdownButton>
    </Box>
  )
}
