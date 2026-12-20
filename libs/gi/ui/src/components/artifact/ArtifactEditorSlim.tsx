import { CardThemed, ModalWrapper } from '@genshin-optimizer/common/ui'
import type {
  ArtifactRarity,
  ArtifactSetKey,
  ArtifactSlotKey,
  MainStatKey,
  SubstatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allArtifactSlotKeys,
  allSubstatKeys,
  artMaxLevel,
  artSlotMainKeys,
} from '@genshin-optimizer/gi/consts'
import {
  artifactEditorDraft,
  reconcileArtifactEditorDraft,
  validateArtifactDraft,
} from '@genshin-optimizer/gi/db'
import { useDatabase } from '@genshin-optimizer/gi/db-ui'
import type { IArtifact } from '@genshin-optimizer/gi/good'
import { getArtSetStat } from '@genshin-optimizer/gi/stats'
import {
  Alert,
  Box,
  Button,
  CardContent,
  Checkbox,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArtifactSetAutocomplete } from './ArtifactSetAutocomplete'

/**
 * Slim Pando editor (M3b; moved to gi/ui in M3e so /optimize and the
 * artifacts page share it). The legacy `ArtifactEditor` statically
 * imports `gi/art-scanner` + `tesseract.js` (OCR) and its upload
 * images, which used to ride into the /optimize first load; in-browser
 * OCR was removed entirely in M3.5a (/scanner links external tools).
 * Location changes stay on the card, where `gi/db`
 * swaps the previously equipped piece safely.
 */
function initialDraft(): IArtifact {
  return {
    setKey: 'EmblemOfSeveredFate',
    rarity: 5,
    level: 20,
    slotKey: 'flower',
    mainStatKey: 'hp',
    substats: [
      { key: 'critRate_', value: 7 },
      { key: 'critDMG_', value: 14 },
      { key: 'atk_', value: 10.5 },
      { key: 'enerRech_', value: 11 },
    ],
    location: '',
    lock: false,
  }
}

export function ArtifactEditorSlim({
  artifactId,
  onClose,
  fixedSlotKey,
  onSaved,
}: {
  /** undefined = closed, 'new' = create, otherwise edit that id */
  artifactId?: string
  onClose: () => void
  /** Create-only: preset and lock the slot (swap modal). */
  fixedSlotKey?: ArtifactSlotKey
  onSaved?: (id: string) => void
}) {
  const database = useDatabase()
  if (!artifactId) return null
  const existing =
    artifactId === 'new' ? undefined : database.arts.get(artifactId)
  return (
    <EditorForm
      key={artifactId}
      artifactId={artifactId}
      fixedSlotKey={existing ? undefined : fixedSlotKey}
      onSaved={onSaved}
      initial={
        existing
          ? // Carries unactivatedSubstats/astralMark/elixirCrafted/
            // totalRolls/initialValue through untouched (M3.5b)
            artifactEditorDraft(existing)
          : fixedSlotKey
            ? {
                ...initialDraft(),
                slotKey: fixedSlotKey,
                mainStatKey: artSlotMainKeys[fixedSlotKey][0],
                // default subs must not collide with the main stat
                substats: initialDraft().substats.filter(
                  (sub) => sub.key !== artSlotMainKeys[fixedSlotKey][0]
                ),
              }
            : initialDraft()
      }
      onClose={onClose}
    />
  )
}

function EditorForm({
  artifactId,
  initial,
  onClose,
  fixedSlotKey,
  onSaved,
}: {
  artifactId: string
  initial: IArtifact
  onClose: () => void
  fixedSlotKey?: ArtifactSlotKey
  onSaved?: (id: string) => void
}) {
  const { t } = useTranslation(['artifact', 'statKey_gen'])
  const database = useDatabase()
  const [draft, setDraft] = useState<IArtifact>(initial)
  const [error, setError] = useState(false)
  const stat = getArtSetStat(draft.setKey)
  const patch = (p: Partial<IArtifact>) => {
    setError(false)
    setDraft((d) => ({ ...d, ...p }))
  }
  const changeSlot = (slotKey: ArtifactSlotKey) =>
    patch({ slotKey, mainStatKey: artSlotMainKeys[slotKey][0] })
  const save = () => {
    const valid = validateArtifactDraft(
      artifactId === 'new'
        ? draft
        : reconcileArtifactEditorDraft(initial, draft)
    )
    if (!valid) return setError(true)
    if (artifactId === 'new') onSaved?.(database.arts.new(valid))
    else
      database.arts.set(artifactId, {
        ...valid,
        // Changing slot while equipped would corrupt the equipped map;
        // unequip and let the card re-equip (db swap) explicitly.
        location: valid.slotKey === initial.slotKey ? valid.location : '',
      })
    if (artifactId !== 'new') onSaved?.(artifactId)
    onClose()
  }
  return (
    <ModalWrapper open onClose={onClose}>
      <CardThemed>
        <CardContent
          sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}
        >
          <Typography variant="h6">
            {t('artifact:pando.editorTitle')}
          </Typography>
          <ArtifactSetAutocomplete
            artSetKey={draft.setKey}
            setArtSetKey={(key: ArtifactSetKey | '') => {
              if (!key) return
              const s = getArtSetStat(key)
              const rarity = Math.max(...s.rarities) as ArtifactRarity
              const slotKey = fixedSlotKey
                ? fixedSlotKey
                : s.slots.includes(draft.slotKey)
                  ? draft.slotKey
                  : s.slots[0]
              patch({
                setKey: key,
                rarity,
                level: Math.min(draft.level, artMaxLevel[rarity]),
                slotKey,
                mainStatKey: artSlotMainKeys[slotKey].includes(
                  draft.mainStatKey
                )
                  ? draft.mainStatKey
                  : artSlotMainKeys[slotKey][0],
              })
            }}
          />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>{t('artifact:pando.sort.slot')}</InputLabel>
              <Select
                label={t('artifact:pando.sort.slot')}
                value={draft.slotKey}
                disabled={!!fixedSlotKey}
                onChange={(e) => changeSlot(e.target.value as ArtifactSlotKey)}
              >
                {allArtifactSlotKeys
                  .filter((s) => stat.slots.includes(s) || s === draft.slotKey)
                  .map((s) => (
                    <MenuItem key={s} value={s}>
                      {t(`artifact:pando.slotName.${s}`)}
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 110 }}>
              <InputLabel>{t('artifact:pando.sort.rarity')}</InputLabel>
              <Select
                label={t('artifact:pando.sort.rarity')}
                value={draft.rarity}
                onChange={(e) => {
                  const rarity = Number(e.target.value) as ArtifactRarity
                  patch({
                    rarity,
                    level: Math.min(draft.level, artMaxLevel[rarity]),
                  })
                }}
              >
                {stat.rarities.map((r) => (
                  <MenuItem key={r} value={r}>
                    {r}★
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              type="number"
              label={t('artifact:pando.sort.level')}
              value={draft.level}
              onChange={(e) => patch({ level: Number(e.target.value) })}
              sx={{ width: 110 }}
            />
            <FormControl size="small" sx={{ minWidth: 180, flexGrow: 1 }}>
              <InputLabel>{t('artifact:quickCreate.mainStat')}</InputLabel>
              <Select
                label={t('artifact:quickCreate.mainStat')}
                value={draft.mainStatKey}
                onChange={(e) =>
                  patch({ mainStatKey: e.target.value as MainStatKey })
                }
              >
                {artSlotMainKeys[draft.slotKey].map((k) => (
                  <MenuItem key={k} value={k}>
                    {t(`statKey_gen:${k}`)}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          {draft.substats.map((sub, i) => (
            <Box key={i} sx={{ display: 'flex', gap: 1 }}>
              <FormControl size="small" sx={{ flexGrow: 1 }}>
                <InputLabel>
                  {t('artifact:quickCreate.substat', { index: i + 1 })}
                </InputLabel>
                <Select
                  label={t('artifact:quickCreate.substat', { index: i + 1 })}
                  value={sub.key}
                  onChange={(e) =>
                    patch({
                      substats: draft.substats.map((s, j) =>
                        j === i
                          ? { ...s, key: e.target.value as SubstatKey | '' }
                          : s
                      ),
                    })
                  }
                >
                  <MenuItem value="">
                    {t('artifact:quickCreate.emptySubstat')}
                  </MenuItem>
                  {allSubstatKeys.map((k) => (
                    <MenuItem key={k} value={k}>
                      {t(`statKey_gen:${k}`)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                size="small"
                type="number"
                label={t('artifact:quickCreate.value')}
                value={sub.value || ''}
                disabled={!sub.key}
                onChange={(e) =>
                  patch({
                    substats: draft.substats.map((s, j) =>
                      j === i ? { ...s, value: Number(e.target.value) } : s
                    ),
                  })
                }
                sx={{ width: 130 }}
              />
            </Box>
          ))}
          {(initial.unactivatedSubstats?.some((sub) => sub.key) ||
            initial.astralMark ||
            initial.elixirCrafted) && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[
                ...(initial.unactivatedSubstats ?? [])
                  .filter((sub) => sub.key)
                  .map(
                    (sub) =>
                      `${t('artifact:pando.unactivated')}: ${t(`statKey_gen:${sub.key}`)} ${sub.value}${sub.key.endsWith('_') ? '%' : ''}`
                  ),
                ...(initial.astralMark ? [t('artifact:pando.astralMark')] : []),
                ...(initial.elixirCrafted
                  ? [t('artifact:pando.elixirCrafted')]
                  : []),
              ].join(' · ')}{' '}
              — {t('artifact:pando.advancedKept')}
            </Typography>
          )}
          <FormControlLabel
            control={
              <Checkbox
                checked={draft.lock}
                onChange={(e) => patch({ lock: e.target.checked })}
              />
            }
            label={t('artifact:pando.lock')}
          />
          {error && (
            <Alert severity="error">{t('artifact:pando.invalid')}</Alert>
          )}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button color="success" onClick={save}>
              {t('artifact:pando.save')}
            </Button>
            <Button color="secondary" onClick={onClose}>
              {t('artifact:pando.cancel')}
            </Button>
          </Box>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}
