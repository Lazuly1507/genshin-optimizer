import {
  CardThemed,
  ColorText,
  DropdownButton,
  NumberInputLazy,
} from '@genshin-optimizer/common/ui'
import { isPercentStat, type UnArray } from '@genshin-optimizer/common/util'
import type { ElementWithPhyKey } from '@genshin-optimizer/gi/consts'
import { allElementWithPhyKeys } from '@genshin-optimizer/gi/consts'
import type {
  PandoStatFilterMoveKey,
  PandoStatFilterReactionKey,
  PandoStatFilters,
  PandoStatFilterTag,
} from '@genshin-optimizer/gi/db'
import {
  newPandoStatFilterTag,
  type PandoStatFilterStatKey,
  pandoStatFilterMoveKeys,
  pandoStatFilterReactionKeys,
  pandoStatFilterStatKeys,
  pandoStatFilterStatQtKeys,
} from '@genshin-optimizer/gi/db'
import { PandoOptConfigContext, useDatabase } from '@genshin-optimizer/gi/db-ui'
import { pandoCardSx, TagDisplay } from '@genshin-optimizer/gi/formula-ui'
import type { StatKey } from '@genshin-optimizer/gi/keymap'
import { StatFilterTagToTag } from '@genshin-optimizer/gi/pando-solver'
import { StatWithUnit } from '@genshin-optimizer/gi/ui'
import {
  CheckBox,
  CheckBoxOutlineBlank,
  DeleteForever,
} from '@mui/icons-material'
import {
  Box,
  Button,
  CardContent,
  Divider,
  IconButton,
  InputAdornment,
  MenuItem,
  Typography,
} from '@mui/material'
import { useCallback, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { ForceOnFieldContextNote } from './ForceOnFieldContextNote'

const qtMap: Record<(typeof pandoStatFilterStatQtKeys)[number], string> = {
  final: 'Final',
  premod: 'Premod',
  base: 'Base',
}

const statFilterLabelKeys: Partial<Record<PandoStatFilterStatKey, string>> = {
  heal_: 'statFilterHeal',
  shield_: 'statFilterShield',
  atkSPD_: 'statFilterAtkSpd',
  incHeal_: 'statFilterIncHeal',
  moveSPD_: 'statFilterMoveSpd',
  cdRed_: 'statFilterCdRed',
  // The character's own RES; the element dropdown beside it scopes
  // it. Never the enemy RES shred (that lives in the enemy editor).
  res_: 'statFilterCharRes',
  reaction_dmg_: 'bonusGroupRxnDmg',
}

function StatFilterStatLabel({ statKey }: { statKey: PandoStatFilterStatKey }) {
  const { t } = useTranslation('page_optimize')
  const labelKey = statFilterLabelKeys[statKey]
  if (labelKey) return <span>{t(labelKey)}%</span>
  return <StatWithUnit statKey={statKey as StatKey} />
}

export function StatFilterCard({ disabled = false }: { disabled?: boolean }) {
  const { t } = useTranslation('page_optimize')
  const {
    optConfigId,
    optConfig: { statFilters },
  } = useContext(PandoOptConfigContext)

  const database = useDatabase()

  const setStatFilters = useCallback(
    (statFilters: PandoStatFilters) =>
      database.pandoOptConfigs.set(optConfigId, { statFilters }),
    [database, optConfigId]
  )
  return (
    <CardThemed bgt="light" sx={pandoCardSx}>
      <CardContent
        sx={{
          display: 'flex',
          gap: 1,
          justifyContent: 'space-between',
          flexDirection: 'column',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <Typography sx={{ fontWeight: 'bold' }}>{t('statFilter')}</Typography>
        </Box>
        {/* Stat filters follow forceOnField, unlike the stats table. */}
        <ForceOnFieldContextNote variant="statFilter" />
      </CardContent>
      <Divider />
      <CardContent>
        <StatFilterDisplay
          statFilters={statFilters}
          setStatFilters={setStatFilters}
          disabled={disabled}
        />
      </CardContent>
    </CardThemed>
  )
}

export function StatFilterDisplay({
  statFilters,
  setStatFilters,
  disabled = false,
}: {
  statFilters: PandoStatFilters
  setStatFilters: (statFilters: PandoStatFilters) => void
  disabled: boolean
}) {
  const setTarget = useCallback(
    (tag: PandoStatFilterTag, oldIndex?: number) => {
      const statFilters_ = structuredClone(statFilters)
      if (typeof oldIndex === 'undefined')
        statFilters_.push({
          tag,
          value: 0,
          isMax: false,
          disabled: false,
        })
      else statFilters_[oldIndex].tag = tag
      setStatFilters(statFilters_)
    },
    [setStatFilters, statFilters]
  )

  const delTarget = useCallback(
    (index: number) => {
      const statFilters_ = structuredClone(statFilters)
      statFilters_.splice(index, 1)
      setStatFilters(statFilters_)
    },
    [setStatFilters, statFilters]
  )
  const setTargetValue = useCallback(
    (index: number, value: number) => {
      const statFilters_ = structuredClone(statFilters)
      statFilters_[index].value = value
      setStatFilters(statFilters_)
    },
    [setStatFilters, statFilters]
  )
  const setTargetisMax = useCallback(
    (index: number, isMax: boolean) => {
      const statFilters_ = structuredClone(statFilters)
      statFilters_[index].isMax = isMax
      setStatFilters(statFilters_)
    },
    [setStatFilters, statFilters]
  )
  const setTargetDisabled = useCallback(
    (index: number, disabled: boolean) => {
      const statFilters_ = structuredClone(statFilters)
      statFilters_[index].disabled = disabled
      setStatFilters(statFilters_)
    },
    [setStatFilters, statFilters]
  )
  const newTarget = (q: PandoStatFilterStatKey) =>
    setTarget(newPandoStatFilterTag(q))

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
      }}
    >
      {statFilters.map((statFilter, i) => (
        <StatFilterItem
          statFilter={statFilter}
          delTarget={() => delTarget(i)}
          setTarget={(tag) => setTarget(tag, i)}
          setTargetValue={(val) => setTargetValue(i, val)}
          setTargetisMax={(isMax) => setTargetisMax(i, isMax)}
          setDisabled={(disabled) => setTargetDisabled(i, disabled)}
          disabled={disabled}
          key={i + JSON.stringify(statFilter)}
        />
      ))}
      <InitialStatDropdown onSelect={newTarget} />
    </Box>
  )
}

function InitialStatDropdown({
  onSelect,
}: {
  onSelect: (key: PandoStatFilterStatKey) => void
}) {
  const { t } = useTranslation('page_optimize')
  return (
    <DropdownButton title={t('addStatFilter')}>
      {pandoStatFilterStatKeys
        .filter((k) => k !== 'atkSPD_')
        .map((statKey) => (
          <MenuItem key={statKey} onClick={() => onSelect(statKey)}>
            <StatFilterStatLabel statKey={statKey} />
          </MenuItem>
        ))}
      <Divider />
      <MenuItem onClick={() => onSelect('atkSPD_')}>
        <StatFilterStatLabel statKey="atkSPD_" />
      </MenuItem>
    </DropdownButton>
  )
}

function StatFilterItem({
  statFilter,
  delTarget,
  setTarget,
  setTargetValue,
  setTargetisMax,
  setDisabled,
  disabled,
}: {
  statFilter: UnArray<PandoStatFilters>
  delTarget: () => void
  setTarget: (tag: PandoStatFilterTag) => void
  setTargetValue: (value: number) => void
  setTargetisMax: (isMax: boolean) => void
  setDisabled: (disabled: boolean) => void
  disabled: boolean
}) {
  const { tag, value, isMax, disabled: valueDisabled } = statFilter

  const isPercent = isPercentStat(tag.q ?? '')
  return (
    <CardThemed>
      <CardContent
        sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Button
          color={valueDisabled ? 'secondary' : 'success'}
          onClick={() => setDisabled(!valueDisabled)}
          disabled={disabled}
          size="small"
        >
          {valueDisabled ? <CheckBoxOutlineBlank /> : <CheckBox />}
        </Button>
        <Typography>
          {statFilterLabelKeys[tag.q] ? (
            <StatFilterStatLabel statKey={tag.q} />
          ) : (
            <TagDisplay tag={StatFilterTagToTag(tag)} />
          )}
        </Typography>
        <QtDropdown
          q={tag.q}
          qt={tag.qt}
          setQt={(qt) => setTarget({ ...tag, qt })}
        />
        {tag.q === 'dmg_' && (
          <MoveDropdown
            tag={tag}
            setMove={(move) => {
              const { move: _move, ...rest } = tag
              setTarget(move ? { ...rest, move } : rest)
            }}
          />
        )}
        {tag.q === 'dmg_' && (
          <EleDropdown
            tag={tag}
            setEle={(ele) => {
              const { ele: _ele, ...rest } = tag
              setTarget(ele ? { ...rest, ele } : rest)
            }}
          />
        )}
        {tag.q === 'res_' && (
          <EleDropdown
            tag={tag}
            allowNone={false}
            setEle={(ele) => ele && setTarget({ ...tag, ele })}
          />
        )}
        {tag.q === 'reaction_dmg_' && (
          <ReactionDropdown
            tag={tag}
            setReaction={(reaction) => setTarget({ ...tag, reaction })}
          />
        )}
        <Button onClick={() => setTargetisMax(!isMax)} size="small">
          <strong>{isMax ? 'MAX' : 'MIN'}</strong>
        </Button>

        <NumberInputLazy
          float
          value={value}
          sx={{ flexBasis: 150, flexGrow: 1, height: '100%' }}
          disabled={disabled}
          onChange={setTargetValue}
          placeholder="Stat Value"
          size="small"
          slotProps={{
            htmlInput: { sx: { textAlign: 'right' } },
            input: {
              endAdornment: (
                <InputAdornment position="end" sx={{ ml: 0 }}>
                  {isPercent ? '%' : undefined}{' '}
                  <IconButton
                    aria-label="Delete Stat Constraint"
                    onClick={delTarget}
                    edge="end"
                  >
                    <DeleteForever fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
      </CardContent>
    </CardThemed>
  )
}

function EleDropdown({
  tag,
  setEle,
  allowNone = true,
}: {
  tag: PandoStatFilterTag
  setEle: (ele: ElementWithPhyKey | null) => void
  /** res_ always carries an element; dmg_ may stay unscoped. */
  allowNone?: boolean
}) {
  const { t } = useTranslation(['page_optimize', 'sheet'])
  const eleLabel = (ele: ElementWithPhyKey) =>
    t(`sheet:elementBadge.${ele}`, { defaultValue: ele })
  return (
    <DropdownButton
      title={
        tag.ele ? (
          <Box
            component="span"
            sx={{
              bgcolor: 'rgba(0,0,0,0.45)',
              color: '#fff',
              borderRadius: '1em',
              px: 1,
              py: 0.25,
            }}
          >
            {eleLabel(tag.ele)}
          </Box>
        ) : (
          t('noEle')
        )
      }
    >
      {allowNone && (
        <MenuItem onClick={() => setEle(null)}>{t('noEle')}</MenuItem>
      )}
      {allElementWithPhyKeys.map((ele) => (
        <MenuItem key={ele} onClick={() => setEle(ele)}>
          <ColorText color={ele}>{eleLabel(ele)}</ColorText>
        </MenuItem>
      ))}
    </DropdownButton>
  )
}

function MoveDropdown({
  tag,
  setMove,
}: {
  tag: PandoStatFilterTag
  setMove: (move: PandoStatFilterMoveKey | null) => void
}) {
  const { t } = useTranslation(['page_optimize', 'sheet'])
  const moveLabel = (move: PandoStatFilterMoveKey) =>
    t(`sheet:moveBadge.${move}`, { defaultValue: move })
  return (
    <DropdownButton title={tag.move ? moveLabel(tag.move) : t('noMove')}>
      <MenuItem onClick={() => setMove(null)}>{t('noMove')}</MenuItem>
      {pandoStatFilterMoveKeys.map((move) => (
        <MenuItem key={move} onClick={() => setMove(move)}>
          {moveLabel(move)}
        </MenuItem>
      ))}
    </DropdownButton>
  )
}

function ReactionDropdown({
  tag,
  setReaction,
}: {
  tag: PandoStatFilterTag
  setReaction: (reaction: PandoStatFilterReactionKey) => void
}) {
  const { t } = useTranslation('page_optimize')
  const reactionLabel = (reaction: PandoStatFilterReactionKey) =>
    t(`reaction_${reaction}`, { defaultValue: reaction })
  return (
    <DropdownButton
      title={tag.reaction ? reactionLabel(tag.reaction) : undefined}
    >
      {pandoStatFilterReactionKeys.map((reaction) => (
        <MenuItem key={reaction} onClick={() => setReaction(reaction)}>
          {reactionLabel(reaction)}
        </MenuItem>
      ))}
    </DropdownButton>
  )
}

function QtDropdown({
  q: statQ,
  qt,
  setQt,
}: {
  q: PandoStatFilterTag['q']
  qt: PandoStatFilterTag['qt']
  setQt: (qt: (typeof pandoStatFilterStatQtKeys)[number]) => void
}) {
  // shield_/atkSPD_ are premod-only; heal_/dmg_ and the group B keys
  // have no meaningful base, so base is never offered for them.
  const allowed =
    statQ === 'shield_' || statQ === 'atkSPD_'
      ? (['premod'] as const)
      : statQ === 'heal_' ||
          statQ === 'dmg_' ||
          statQ === 'incHeal_' ||
          statQ === 'moveSPD_' ||
          statQ === 'cdRed_' ||
          statQ === 'res_' ||
          statQ === 'reaction_dmg_'
        ? (['final', 'premod'] as const)
        : pandoStatFilterStatQtKeys
  // A single allowed qt is not a choice; hide the dead control
  // (also keeps the row inside a 390px viewport).
  if (allowed.length < 2) return null
  return (
    <DropdownButton title={qt && qtMap[qt]}>
      {allowed.map((q) => (
        <MenuItem
          key={q}
          onClick={() => setQt(q)}
          selected={qt === q}
          disabled={qt === q}
        >
          {qtMap[q]}
        </MenuItem>
      ))}
    </DropdownButton>
  )
}
