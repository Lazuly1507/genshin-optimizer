import { CardThemed, ModalWrapper } from '@genshin-optimizer/common/ui'
import { artifactAsset } from '@genshin-optimizer/gi/assets'
import type {
  ArtifactRarity,
  ArtifactSetKey,
  ArtifactSlotKey,
  MainStatKey,
  SubstatKey,
} from '@genshin-optimizer/gi/consts'
import {
  allSubstatKeys,
  artMaxLevel,
  artSlotMainKeys,
} from '@genshin-optimizer/gi/consts'
import { useDatabase } from '@genshin-optimizer/gi/db-ui'
import { getArtSetStat } from '@genshin-optimizer/gi/stats'
import { getMainStatDisplayStr } from '@genshin-optimizer/gi/util'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import {
  Alert,
  Box,
  Button,
  CardContent,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArtifactSetAutocomplete } from '../ArtifactSetAutocomplete'
import { ArtifactStatWithUnit } from '../ArtifactStatKeyDisplay'
import type { QuickPiece } from './quickCreate'
import {
  defaultQuickPieces,
  quickPiecesToArtifacts,
  validateQuickPiece,
} from './quickCreate'

export type QuickCreateArtifactSetProps = {
  open: boolean
  onClose: () => void
  /** Called with the new artifact ids by slot when "save and equip" is used. */
  onEquip?: (ids: Record<ArtifactSlotKey, string>) => void
  initialSetKey?: ArtifactSetKey
}

export function QuickCreateArtifactSet({
  open,
  onClose,
  onEquip,
  initialSetKey = 'EmblemOfSeveredFate',
}: QuickCreateArtifactSetProps) {
  const { t } = useTranslation(['artifact', 'statKey_gen'])
  const database = useDatabase()
  const [setKey, setSetKey] = useState<ArtifactSetKey>(initialSetKey)
  const [rarity, setRarity] = useState<ArtifactRarity>(5)
  const [level, setLevel] = useState(20)
  const [pieces, setPieces] = useState<QuickPiece[]>(defaultQuickPieces)
  const [saved, setSaved] = useState(false)

  const setStat = getArtSetStat(setKey)
  const errorsBySlot = useMemo(
    () =>
      Object.fromEntries(
        pieces.map((piece) => [
          piece.slotKey,
          validateQuickPiece(piece, setKey, rarity, level),
        ])
      ) as Record<ArtifactSlotKey, ReturnType<typeof validateQuickPiece>>,
    [pieces, setKey, rarity, level]
  )
  const hasErrors = Object.values(errorsBySlot).some((e) => e.length)

  const updatePiece = (slotKey: ArtifactSlotKey, patch: Partial<QuickPiece>) =>
    setPieces((prev) =>
      prev.map((p) => (p.slotKey === slotKey ? { ...p, ...patch } : p))
    )
  const updateSubstat = (
    slotKey: ArtifactSlotKey,
    index: number,
    patch: Partial<QuickPiece['substats'][number]>
  ) =>
    setPieces((prev) =>
      prev.map((p) =>
        p.slotKey === slotKey
          ? {
              ...p,
              substats: p.substats.map((s, i) =>
                i === index ? { ...s, ...patch } : s
              ),
            }
          : p
      )
    )

  const changeSet = (key: ArtifactSetKey | '') => {
    if (!key) return
    setSetKey(key)
    const stat = getArtSetStat(key)
    const maxRarity = Math.max(...stat.rarities) as ArtifactRarity
    setRarity(maxRarity)
    setLevel(artMaxLevel[maxRarity])
    setSaved(false)
  }

  const save = (equip: boolean) => {
    if (hasErrors) return
    const artifacts = quickPiecesToArtifacts(pieces, setKey, rarity, level)
    const ids = {} as Record<ArtifactSlotKey, string>
    for (const artifact of artifacts)
      ids[artifact.slotKey] = database.arts.new(artifact)
    if (equip && onEquip) onEquip(ids)
    setSaved(true)
    onClose()
  }

  return (
    <ModalWrapper
      open={open}
      onClose={onClose}
      containerProps={{ maxWidth: false, sx: { p: { xs: 1, md: 2 } } }}
    >
      <CardThemed>
        <CardContent
          sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 0 }}
        >
          <Typography variant="h6">{t('quickCreate.title')}</Typography>
          <IconButton onClick={onClose} sx={{ ml: 'auto' }}>
            <CloseIcon />
          </IconButton>
        </CardContent>
        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography>{t('quickCreate.desc')}</Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <ArtifactSetAutocomplete
              size="small"
              artSetKey={setKey}
              setArtSetKey={changeSet}
              label={t('quickCreate.set')}
              sx={{ flexGrow: 1, minWidth: 260 }}
              getOptionDisabled={({ key }) => !key || key.includes('Prayers')}
            />
            <FormControl size="small" sx={{ minWidth: 110 }}>
              <InputLabel>{t('quickCreate.rarity')}</InputLabel>
              <Select
                label={t('quickCreate.rarity')}
                value={rarity}
                onChange={(e) => {
                  const r = e.target.value as ArtifactRarity
                  setRarity(r)
                  setLevel(artMaxLevel[r])
                }}
              >
                {setStat.rarities
                  .filter((r) => r >= 3)
                  .map((r) => (
                    <MenuItem key={r} value={r}>
                      {r}★
                    </MenuItem>
                  ))}
              </Select>
            </FormControl>
            <TextField
              size="small"
              type="number"
              label={t('quickCreate.level')}
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
              slotProps={{ htmlInput: { min: 0, max: artMaxLevel[rarity] } }}
              sx={{ width: 110 }}
            />
          </Box>
          {saved && <Alert severity="success">{t('quickCreate.saved')}</Alert>}
          <Grid container spacing={1} columns={{ xs: 1, sm: 2, lg: 5 }}>
            {pieces.map((piece) => {
              const errors = errorsBySlot[piece.slotKey]
              const mainOptions = artSlotMainKeys[piece.slotKey]
              return (
                <Grid key={piece.slotKey} size={1}>
                  <CardThemed
                    bgt="light"
                    sx={{
                      height: '100%',
                      outline: errors.length
                        ? '1px solid var(--mui-palette-error-main, #d32f2f)'
                        : undefined,
                    }}
                  >
                    <CardContent
                      sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                        }}
                      >
                        <Box
                          component="img"
                          src={artifactAsset(setKey, piece.slotKey)}
                          sx={{ height: 48, width: 48 }}
                        />
                        <Typography variant="subtitle1">
                          <strong>
                            {t(`slotName.${piece.slotKey}`)}
                          </strong>
                        </Typography>
                      </Box>
                      <FormControl size="small" fullWidth>
                        <InputLabel>{t('quickCreate.mainStat')}</InputLabel>
                        <Select
                          label={t('quickCreate.mainStat')}
                          value={piece.mainStatKey}
                          disabled={mainOptions.length === 1}
                          onChange={(e) =>
                            updatePiece(piece.slotKey, {
                              mainStatKey: e.target.value as MainStatKey,
                            })
                          }
                        >
                          {mainOptions.map((key) => (
                            <MenuItem key={key} value={key}>
                              <ArtifactStatWithUnit statKey={key} />
                              {' · '}
                              {getMainStatDisplayStr(key, rarity, level)}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                      <Divider />
                      {piece.substats.map((sub, i) => (
                        <Box
                          key={i}
                          sx={{ display: 'flex', gap: 0.5 }}
                        >
                          <FormControl size="small" sx={{ flexGrow: 1 }}>
                            <InputLabel>
                              {t('quickCreate.substat', { index: i + 1 })}
                            </InputLabel>
                            <Select
                              label={t('quickCreate.substat', {
                                index: i + 1,
                              })}
                              value={sub.key}
                              onChange={(e) =>
                                updateSubstat(piece.slotKey, i, {
                                  key: e.target.value as SubstatKey | '',
                                })
                              }
                            >
                              <MenuItem value="">
                                {t('quickCreate.emptySubstat')}
                              </MenuItem>
                              {allSubstatKeys.map((key) => (
                                <MenuItem key={key} value={key}>
                                  <ArtifactStatWithUnit statKey={key} />
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          <TextField
                            size="small"
                            type="number"
                            label={t('quickCreate.value')}
                            value={sub.key ? sub.value : ''}
                            disabled={!sub.key}
                            onChange={(e) =>
                              updateSubstat(piece.slotKey, i, {
                                value: Number(e.target.value),
                              })
                            }
                            slotProps={{ htmlInput: { step: 'any', min: 0 } }}
                            sx={{ width: 96 }}
                          />
                        </Box>
                      ))}
                      {!!errors.length && (
                        <Alert severity="error" sx={{ py: 0 }}>
                          {errors.map((e, i) => (
                            <div key={i}>
                              {t(`quickCreate.error.${e.code}`, e.params)}
                            </div>
                          ))}
                        </Alert>
                      )}
                    </CardContent>
                  </CardThemed>
                </Grid>
              )
            })}
          </Grid>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              color="success"
              startIcon={<AddIcon />}
              disabled={hasErrors}
              onClick={() => save(false)}
            >
              {t('quickCreate.save')}
            </Button>
            {onEquip && (
              <Button
                variant="contained"
                color="info"
                startIcon={<AddIcon />}
                disabled={hasErrors}
                onClick={() => save(true)}
              >
                {t('quickCreate.saveEquip')}
              </Button>
            )}
            <Button color="error" onClick={onClose}>
              {t('quickCreate.cancel')}
            </Button>
          </Box>
        </CardContent>
      </CardThemed>
    </ModalWrapper>
  )
}
