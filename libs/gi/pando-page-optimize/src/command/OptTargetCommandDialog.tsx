import { ModalWrapper } from '@genshin-optimizer/common/ui'
import {
  CharacterContext,
  usePandoTeam,
  usePandoTeamWriter,
} from '@genshin-optimizer/gi/db-ui'
import type { FormulaRef } from '@genshin-optimizer/gi/formula'
import { sameFormula } from '@genshin-optimizer/gi/formula'
import type { CatalogJoinedRow } from '@genshin-optimizer/gi/formula-ui'
import {
  catalogJoinedRowSearchFields,
  OptFormulaSections,
  OptTargetSelectedLabel,
  refFromJoinedRow,
  useCharCatalogRows,
  useGiCalcContext,
  useResolvedOptTarget,
} from '@genshin-optimizer/gi/formula-ui'
import SearchIcon from '@mui/icons-material/Search'
import {
  Box,
  Divider,
  InputAdornment,
  MenuList,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import {
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { CritModeSelector } from '../OptTargetRow/CritModeSelector'
import { DimensionSelector } from '../OptTargetRow/DimensionSelector'
import { commandTargetAction } from '../OptTargetRow/multiOptRow'
import { OptTargetFieldMenuItem } from '../OptTargetRow/OptTargetFieldMenuItem'
import {
  commandSearchInputProps,
  matchesCommandSearchAny,
  normalizeCommandSearch,
} from './commandSearch'

function rowMatchesSearch(
  row: CatalogJoinedRow,
  search: string,
  i18n: Parameters<typeof catalogJoinedRowSearchFields>[1]
): boolean {
  if (!refFromJoinedRow(row)) return false
  return matchesCommandSearchAny(
    catalogJoinedRowSearchFields(row, i18n),
    search
  )
}

function filterRows(
  rows: CatalogJoinedRow[],
  search: string,
  i18n: Parameters<typeof catalogJoinedRowSearchFields>[1]
) {
  if (!search) return rows
  return rows.filter((row) => rowMatchesSearch(row, search, i18n))
}

export function OptTargetCommandDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { character: charForNs } = useContext(CharacterContext)
  const { t, i18n } = useTranslation([
    'page_optimize',
    'sheet',
    ...(charForNs?.key ? [`char_${charForNs.key}`] : []),
  ])
  const character = charForNs
  const characterKey = character?.key
  const writer = usePandoTeamWriter(characterKey)
  const calc = useGiCalcContext()
  const { ref: currentRef, tag } = useResolvedOptTarget()
  const team = usePandoTeam(characterKey)
  const multiOpt = team?.multiOpt
  const addingRow = !!multiOpt?.enabled
  const { statRows, categorySections, otherRows } = useCharCatalogRows(
    characterKey,
    calc
  )
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(normalizeCommandSearch(search))
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) {
      setSearch('')
      return
    }
    const id = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(id)
  }, [open])

  const filteredStatRows = useMemo(
    () => filterRows(statRows, deferredSearch, i18n),
    [statRows, deferredSearch, i18n]
  )
  const filteredOtherRows = useMemo(
    () => filterRows(otherRows, deferredSearch, i18n),
    [otherRows, deferredSearch, i18n]
  )
  const filteredCategorySections = useMemo(
    () =>
      categorySections
        .map((section) => ({
          ...section,
          rows: filterRows(section.rows, deferredSearch, i18n),
        }))
        .filter((section) => section.rows.length > 0),
    [categorySections, deferredSearch, i18n]
  )

  const hasResults =
    filteredStatRows.length > 0 ||
    filteredOtherRows.length > 0 ||
    filteredCategorySections.length > 0

  if (!characterKey) return null

  // M2.5d: with Multi-Opt on this dialog ADDS a row (weight 1, team
  // context) and never rewrites the single target; off, the old pick.
  // Ctrl+K itself still switches character -- this dialog is Ctrl+Shift+K.
  const onSelectRef = (formulaRef: FormulaRef) => {
    const action = commandTargetAction(multiOpt, formulaRef)
    if (action.kind === 'addRow') writer.setMultiOpt(action.multiOpt)
    else writer.set({ ref: action.ref })
    onClose()
  }

  return (
    <ModalWrapper open={open} onClose={onClose}>
      <Box
        sx={{
          bgcolor: 'background.paper',
          borderRadius: 1,
          maxWidth: 640,
          width: '100%',
          mx: 'auto',
          p: 2,
          maxHeight: 'min(85vh, 640px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
        }}
      >
        <Box>
          <Typography variant="subtitle1" data-testid="commandTargetTitle">
            {t(addingRow ? 'commandAddMultiOptRow' : 'commandPickTarget')}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              color: 'text.secondary',
            }}
          >
            {t('commandShortcutTarget')}
          </Typography>
          {addingRow && (
            <Typography
              variant="caption"
              data-testid="commandAddMultiOptRowHint"
              sx={{ color: 'text.secondary', display: 'block' }}
            >
              {t('commandAddMultiOptRowHint')}
            </Typography>
          )}
        </Box>

        <Stack
          direction="row"
          sx={{
            flexWrap: 'wrap',
            gap: 1,
            alignItems: 'center',
            width: '100%',
          }}
        >
          <Box sx={{ flex: '1 1 200px', minWidth: 0 }}>
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                display: 'block',
              }}
            >
              {t('optTarget')}
            </Typography>
            <Typography variant="body2" noWrap>
              {addingRow ? (
                t('multiOptSummary', { count: multiOpt.rows.length })
              ) : currentRef && tag ? (
                <OptTargetSelectedLabel formulaRef={currentRef} />
              ) : (
                <Typography
                  component="span"
                  variant="body2"
                  sx={{
                    color: 'text.secondary',
                  }}
                >
                  {t('selectOptTarget')}
                </Typography>
              )}
            </Typography>
          </Box>
          {/* The dimension selector edits the single ref; a new row takes
              the catalog dimension and is adjusted in the panel. */}
          {!addingRow && <DimensionSelector />}
          <CritModeSelector />
        </Stack>

        <Divider />

        <TextField
          inputRef={inputRef}
          size="small"
          fullWidth
          placeholder={t('commandSearchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },

            htmlInput: commandSearchInputProps,
          }}
        />

        <Box sx={{ overflow: 'auto', flex: 1, minHeight: 0, mx: -0.5 }}>
          {hasResults ? (
            <MenuList dense disablePadding>
              <OptFormulaSections
                characterKey={characterKey}
                statRows={filteredStatRows}
                otherRows={filteredOtherRows}
                categorySections={filteredCategorySections}
                renderRow={(row) => {
                  const formulaRef = refFromJoinedRow(row)
                  if (!formulaRef) return null
                  return (
                    <OptTargetFieldMenuItem
                      key={`${formulaRef.sheet}:${formulaRef.name}:${formulaRef.dim}`}
                      formulaRef={formulaRef}
                      selected={
                        !addingRow && sameFormula(currentRef, formulaRef)
                      }
                      onSelect={() => onSelectRef(formulaRef)}
                    />
                  )
                }}
              />
            </MenuList>
          ) : (
            <Typography
              variant="body2"
              sx={{
                color: 'text.secondary',
                py: 2,
                px: 1,
              }}
            >
              {t('commandSearchNoResults')}
            </Typography>
          )}
        </Box>
      </Box>
    </ModalWrapper>
  )
}
