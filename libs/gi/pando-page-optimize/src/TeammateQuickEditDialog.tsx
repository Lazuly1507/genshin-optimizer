import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { allTravelerKeys, talentLimits } from '@genshin-optimizer/gi/consts'
import {
  useCharacter,
  useDatabase,
  useDBMeta,
} from '@genshin-optimizer/gi/db-ui'
import { displayedTalent } from '@genshin-optimizer/gi/pando-page-characters/talentBoosts'
import { CharacterLevelSelect, CharacterName } from '@genshin-optimizer/gi/ui'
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
  InputLabel,
  MenuItem,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import { useEffect } from 'react'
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
        <CharacterLevelSelect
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
          {t('openTeammateTab')}
          <Box component="span" sx={{ ml: 0.5 }}>
            <CharacterName characterKey={teammateKey} gender={gender ?? 'F'} />
          </Box>
        </Button>
        <Button variant="contained" onClick={onClose}>
          {t('close')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
