import { DropdownButton } from '@genshin-optimizer/common/ui'
import { valueString } from '@genshin-optimizer/common/util'
import type {
  PandoCritModeKey,
  PandoMultiOptField,
  PandoMultiOptInfusion,
  PandoMultiOptReaction,
  PandoMultiOptRow,
} from '@genshin-optimizer/gi/db'
import {
  pandoCritModeKeys,
  pandoMultiOptFields,
  pandoMultiOptInfusions,
  pandoMultiOptReactions,
} from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  usePandoTeamWriter,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import type { FormulaRef } from '@genshin-optimizer/gi/formula'
import {
  lookupFormulaRef,
  rowCritModeApplies,
  rowInfusionApplies,
  rowReactionApplies,
  sameFormula,
  validateFormulaRef,
  withDim,
} from '@genshin-optimizer/gi/formula'
import type { EquippedOptTargetRow } from '@genshin-optimizer/gi/formula-ui'
import {
  OptFormulaSections,
  OptTargetSelectedLabel,
  pandoTeamAlreadyOnField,
  refFromJoinedRow,
  useCharCatalogRows,
  useDimLabel,
  useEquippedOptTargetRows,
  useGiCalcContext,
  useResolvedOptTarget,
} from '@genshin-optimizer/gi/formula-ui'
import AddIcon from '@mui/icons-material/Add'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined'
import {
  Alert,
  Box,
  Button,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material'
import { type ReactNode, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { newMultiOptRowId as newRowId } from './multiOptRow'
import { OptTargetFieldMenuItem } from './OptTargetFieldMenuItem'

export function deltaString(value: number, base: number | undefined): string {
  if (base === undefined) return ''
  const delta = value - base
  // Same build computed through two paths differs by float noise
  // (~1e-13); that must read as exactly zero, not `-4.5e-13 (-0.0%)`.
  if (Math.abs(delta) <= Math.max(1e-9, Math.abs(base) * 1e-12))
    return base !== 0 ? '+0 (+0.0%)' : '+0'
  const sign = delta >= 0 ? '+' : '-'
  const pct =
    base !== 0 ? ` (${sign}${valueString(Math.abs(delta / base), '%', 1)})` : ''
  return `${sign}${valueString(Math.abs(delta), '')}${pct}`
}

/** The single-target formula menu, reused verbatim for every row and for
 * adding one: same clean labels, same sections, no second listing. */
function RowRefMenu({
  title,
  current,
  onSelect,
  testId,
  fullWidth,
}: {
  title: ReactNode
  current?: FormulaRef
  onSelect: (ref: FormulaRef) => void
  testId: string
  fullWidth?: boolean
}) {
  const { character } = useContext(CharacterContext)
  const calc = useGiCalcContext()
  const { statRows, categorySections, otherRows } = useCharCatalogRows(
    character?.key,
    calc
  )
  return (
    <DropdownButton
      title={title}
      variant="outlined"
      size="small"
      data-testid={testId}
      sx={{
        minWidth: 0,
        width: fullWidth ? '100%' : undefined,
        maxWidth: '100%',
        justifyContent: 'flex-start',
        // Long target names (Flins Lunar-Charged) wrap to two lines
        // instead of ellipsizing early in the row.
        textWrap: 'wrap',
        whiteSpace: 'normal',
        textAlign: 'left',
        lineHeight: 1.35,
        overflow: 'hidden',
      }}
    >
      {character?.key && (
        <OptFormulaSections
          characterKey={character.key}
          statRows={statRows}
          otherRows={otherRows}
          categorySections={categorySections}
          renderRow={(row) => {
            const formulaRef = refFromJoinedRow(row)
            if (!formulaRef) return null
            return (
              <OptTargetFieldMenuItem
                key={`${formulaRef.sheet}:${formulaRef.name}`}
                formulaRef={formulaRef}
                selected={sameFormula(current, formulaRef)}
                onSelect={() => onSelect(formulaRef)}
              />
            )
          }}
        />
      )}
    </DropdownButton>
  )
}

function WeightField({
  weight,
  onWeight,
  testId,
}: {
  weight: number
  onWeight: (weight: number) => void
  testId: string
}) {
  const { t } = useTranslation('page_optimize')
  // Local text so "2." and "" are typeable; only a finite >= 0 number is
  // ever stored, so the saved config cannot become the malformed shape the
  // DB schema has to sanitise. An uncommitted text shows as a field error.
  const [text, setText] = useState<string | undefined>(undefined)
  const shown = text ?? String(weight)
  const parsed = shown.trim() === '' ? Number.NaN : Number(shown)
  const valid = Number.isFinite(parsed) && parsed >= 0
  return (
    <TextField
      size="small"
      type="number"
      label={t('multiOptWeight')}
      value={shown}
      error={!valid}
      helperText={valid ? undefined : t('multiOptWeightError')}
      slotProps={{
        htmlInput: { min: 0, step: 0.1, 'data-testid': testId },
      }}
      onChange={(e) => {
        setText(e.target.value)
        const next =
          e.target.value.trim() === '' ? Number.NaN : Number(e.target.value)
        if (Number.isFinite(next) && next >= 0) onWeight(next)
      }}
      onBlur={() => setText(undefined)}
      sx={{ width: 104, flexShrink: 0 }}
    />
  )
}

/**
 * Multi-Opt panel (M2c). Everything shown -- per-row value, contribution,
 * weighted total, the warning that disables Generate -- comes from the one
 * derivation the solver frames come from (`useEquippedOptTargetRows`), so
 * the preview is the objective, not a parallel calculation.
 */
export function MultiOptPanel() {
  const { t } = useTranslation('page_optimize')
  const team = useRequiredPandoTeam()
  const { character } = useContext(CharacterContext)
  const writer = usePandoTeamWriter(character.key)
  const { ref: singleRef } = useResolvedOptTarget()
  const { derivation, rows: preview, total } = useEquippedOptTargetRows()
  const dimLabel = useDimLabel()
  const { rows } = team.multiOpt
  const alreadyOnField = pandoTeamAlreadyOnField(team)
  const setRows = (next: PandoMultiOptRow[]) =>
    writer.setMultiOpt({
      enabled: true,
      rows: next,
    })
  const patch = (i: number, over: Partial<PandoMultiOptRow>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...over } : r)))
  const move = (i: number, by: number) => {
    const next = [...rows]
    const [row] = next.splice(i, 1)
    next.splice(i + by, 0, row!)
    setRows(next)
  }

  return (
    <Stack spacing={1} data-testid="multiOptPanel">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('multiOptNote')}
      </Typography>
      <Typography
        variant="caption"
        data-testid="multiOptOffFieldNote"
        sx={{ color: 'text.secondary' }}
      >
        {t('multiOptOffFieldNote')}
      </Typography>
      {rows.map((row, i) => {
        const ref = validateFormulaRef(row.ref)
        const looked = ref ? lookupFormulaRef(ref) : undefined
        const entry = looked?.entry
        // Selectors only where the catalog tag really reads them
        // (rowReactionApplies / rowCritModeApplies in gi/formula): a
        // special/trans/heal/shield row gets no reaction knob, a
        // heal/shield/param/stat row no crit knob. A stored override on
        // such a row stays inert in the graph, never wrong.
        const showReaction = !!looked && rowReactionApplies(looked.tag)
        const showCrit = !!looked && rowCritModeApplies(looked.tag)
        const showInfusion = !!looked && rowInfusionApplies(looked.tag)
        const dims = entry ? Object.keys(entry.dims) : []
        const seen = preview.find((r) => r.index === i)
        return (
          <Box
            key={row.id ?? i}
            data-testid={`multiOptRow-${i}`}
            sx={{
              display: 'flex',
              gap: 1,
              flexWrap: 'wrap',
              alignItems: 'center',
              minWidth: 0,
            }}
          >
            <Box
              sx={{
                flex: `1 1 ${showReaction || showCrit || showInfusion ? 200 : 320}px`,
                minWidth: 0,
              }}
            >
              <RowRefMenu
                testId={`multiOptRef-${i}`}
                fullWidth
                current={ref}
                title={
                  ref ? (
                    <OptTargetSelectedLabel formulaRef={ref} />
                  ) : (
                    t('multiOptInvalidRow')
                  )
                }
                onSelect={(next) => patch(i, { ref: next })}
              />
            </Box>
            {ref && dims.length >= 2 && (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={ref.dim}
                onChange={(_, dim: string | null) => {
                  if (!dim) return
                  const next = withDim(ref, dim)
                  if (next) patch(i, { ref: next })
                }}
              >
                {dims.map((dim) => (
                  <ToggleButton key={dim} value={dim}>
                    {dimLabel(dim)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            )}
            <WeightField
              weight={row.weight}
              testId={`multiOptWeight-${i}`}
              onWeight={(weight) => patch(i, { weight })}
            />
            <Tooltip
              title={t(
                alreadyOnField ? 'multiOptFieldAlreadyTip' : 'multiOptFieldTip'
              )}
            >
              <ToggleButtonGroup
                exclusive
                size="small"
                value={row.field}
                data-testid={`multiOptField-${i}`}
                onChange={(_, field: PandoMultiOptField | null) => {
                  if (field) patch(i, { field })
                }}
                sx={{
                  flexShrink: 0,
                  '& .MuiToggleButton-root': {
                    px: 0.75,
                    py: 0.5,
                    fontSize: '0.75rem',
                    lineHeight: 1.4,
                    textWrap: 'nowrap',
                  },
                }}
              >
                {pandoMultiOptFields.map((field) => (
                  <ToggleButton
                    key={field}
                    value={field}
                    data-testid={`multiOptField-${i}-${field}`}
                    sx={{
                      // On the button itself, like the old chip: a group
                      // descendant selector loses to MUI's own selected
                      // style and the chosen context was barely visible
                      // (16% white, caught in M2.5 DOM QA).
                      '&.Mui-selected': {
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        '&:hover': { bgcolor: 'primary.dark' },
                      },
                    }}
                  >
                    {t(
                      field === 'team'
                        ? 'multiOptFieldTeam'
                        : field === 'onField'
                          ? 'multiOptOnField'
                          : 'multiOptFieldOff'
                    )}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Tooltip>
            {/* disableInteractive: the tooltip otherwise sits over the open
                select menu and eats its clicks (M4a DOM QA). */}
            {showReaction && (
              <Tooltip title={t('multiOptReactionTip')} disableInteractive>
                <TextField
                  select
                  size="small"
                  label={t('multiOptReaction')}
                  value={row.reaction}
                  data-testid={`multiOptReaction-${i}`}
                  onChange={(e) =>
                    patch(i, {
                      reaction: e.target.value as PandoMultiOptReaction,
                    })
                  }
                  sx={{ width: 132, flexShrink: 0 }}
                >
                  {pandoMultiOptReactions.map((reaction) => (
                    <MenuItem
                      key={reaction}
                      value={reaction}
                      data-testid={`multiOptReaction-${i}-${reaction}`}
                    >
                      {reaction === 'team'
                        ? t('multiOptFieldTeam')
                        : reaction === 'none'
                          ? t('enemyReactionNone')
                          : t(`reaction_${reaction}`)}
                    </MenuItem>
                  ))}
                </TextField>
              </Tooltip>
            )}
            {showCrit && (
              <Tooltip title={t('multiOptCritModeTip')} disableInteractive>
                <TextField
                  select
                  size="small"
                  label={t('multiOptCritMode')}
                  value={row.critMode ?? 'team'}
                  data-testid={`multiOptCritMode-${i}`}
                  onChange={(e) =>
                    patch(i, {
                      critMode:
                        e.target.value === 'team'
                          ? undefined
                          : (e.target.value as PandoCritModeKey),
                    })
                  }
                  sx={{ width: 148, flexShrink: 0 }}
                >
                  <MenuItem
                    value="team"
                    data-testid={`multiOptCritMode-${i}-team`}
                  >
                    {t('multiOptFieldTeam')}
                  </MenuItem>
                  {pandoCritModeKeys.map((mode) => (
                    <MenuItem
                      key={mode}
                      value={mode}
                      data-testid={`multiOptCritMode-${i}-${mode}`}
                    >
                      {t(`critMode_${mode}`)}
                    </MenuItem>
                  ))}
                </TextField>
              </Tooltip>
            )}
            {showInfusion && (
              <Tooltip title={t('multiOptInfusionTip')} disableInteractive>
                <TextField
                  select
                  size="small"
                  label={t('multiOptInfusion')}
                  value={row.infusion ?? 'team'}
                  data-testid={`multiOptInfusion-${i}`}
                  onChange={(e) =>
                    patch(i, {
                      infusion:
                        e.target.value === 'team'
                          ? undefined
                          : (e.target.value as PandoMultiOptInfusion),
                    })
                  }
                  sx={{ width: 132, flexShrink: 0 }}
                >
                  <MenuItem value="team" data-testid={`multiOptInfusion-${i}-team`}>
                    {t('multiOptFieldTeam')}
                  </MenuItem>
                  {pandoMultiOptInfusions.map((infusion) => (
                    <MenuItem
                      key={infusion}
                      value={infusion}
                      data-testid={`multiOptInfusion-${i}-${infusion}`}
                    >
                      {t(`element_${infusion}`)}
                    </MenuItem>
                  ))}
                </TextField>
              </Tooltip>
            )}
            {seen && (
              <Typography
                variant="body2"
                data-testid={`multiOptPreview-${i}`}
                sx={{ textWrap: 'nowrap' }}
              >
                {t('multiOptRowPreview', {
                  value: valueString(seen.value, ''),
                  weight: String(seen.weight),
                  contribution: valueString(seen.contribution, ''),
                })}
              </Typography>
            )}
            <Box sx={{ display: 'flex', ml: 'auto' }}>
              <IconButton
                size="small"
                aria-label={t('multiOptMoveUp')}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUpwardIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={t('multiOptMoveDown')}
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDownwardIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={t('multiOptDuplicate')}
                data-testid={`multiOptDuplicate-${i}`}
                onClick={() =>
                  setRows([
                    ...rows.slice(0, i + 1),
                    { ...row, id: newRowId() },
                    ...rows.slice(i + 1),
                  ])
                }
              >
                <ContentCopyIcon fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={t('multiOptDelete')}
                data-testid={`multiOptDelete-${i}`}
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Box>
          </Box>
        )
      })}
      {derivation.error && (
        <Alert severity="warning" data-testid="multiOptError">
          {t(
            derivation.error === 'zeroWeight'
              ? 'multiOptZeroWeight'
              : 'multiOptEmpty'
          )}
        </Alert>
      )}
      {derivation.invalidCount > 0 && !derivation.error && (
        <Alert severity="warning" data-testid="multiOptInvalid">
          {t('multiOptInvalidRows', { count: derivation.invalidCount })}
        </Alert>
      )}
      <Box
        sx={{
          display: 'flex',
          gap: 1,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <RowRefMenu
          testId="multiOptAddRow"
          title={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <AddIcon fontSize="small" />
              {t('multiOptAddRow')}
            </Box>
          }
          onSelect={(ref) =>
            setRows([
              ...rows,
              {
                id: newRowId(),
                ref,
                weight: 1,
                field: 'team',
                reaction: 'team',
              },
            ])
          }
        />
        {singleRef && (
          <Button
            size="small"
            variant="outlined"
            data-testid="multiOptLoadSingle"
            onClick={() =>
              setRows([
                ...rows,
                {
                  id: newRowId(),
                  ref: singleRef,
                  weight: 1,
                  field: team.forceOnField ? 'onField' : 'team',
                  reaction: 'team',
                },
              ])
            }
          >
            {t('multiOptLoadSingle')}
          </Button>
        )}
        {total !== undefined && (
          <Typography
            variant="subtitle2"
            data-testid="multiOptTotal"
            sx={{ ml: 'auto', textWrap: 'nowrap' }}
          >
            {t('multiOptTotal', { value: valueString(total, '') })}
          </Typography>
        )}
      </Box>
    </Stack>
  )
}

/**
 * Per-row breakdown inside one generated build. Rendered under that build's
 * `CharCalcProvider`, so the same hook that previews the equipped build
 * evaluates this build's rows in their own field contexts; `base` is the
 * equipped rows captured outside the provider. Contribution deltas sum to
 * the total delta in the builds table.
 */
export function MultiOptBuildRows({ base }: { base: EquippedOptTargetRow[] }) {
  const { t } = useTranslation('page_optimize')
  const { derivation, rows, total } = useEquippedOptTargetRows()
  if (!derivation.enabled || derivation.error || !rows.length) return null
  const baseTotal = base.reduce((s, r) => s + r.contribution, 0)
  return (
    <Stack spacing={0.5} data-testid="multiOptBuildRows" sx={{ mb: 1 }}>
      <Typography variant="subtitle2">{t('multiOptBuildRowsTitle')}</Typography>
      {rows.map((row) => (
        <Box
          key={row.index}
          data-testid={`multiOptBuildRow-${row.index}`}
          sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', minWidth: 0 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <OptTargetSelectedLabel formulaRef={row.ref} />
          </Box>
          <Typography variant="body2" sx={{ ml: 'auto', textWrap: 'nowrap' }}>
            {t('multiOptRowPreview', {
              value: valueString(row.value, ''),
              weight: String(row.weight),
              contribution: valueString(row.contribution, ''),
            })}{' '}
            {deltaString(
              row.contribution,
              base.find((r) => r.index === row.index)?.contribution
            )}
          </Typography>
        </Box>
      ))}
      {total !== undefined && (
        <Typography variant="subtitle2" data-testid="multiOptBuildTotal">
          {t('multiOptTotalLabel')}: {valueString(total, '')}{' '}
          {deltaString(total, base.length ? baseTotal : undefined)}
        </Typography>
      )}
    </Stack>
  )
}
