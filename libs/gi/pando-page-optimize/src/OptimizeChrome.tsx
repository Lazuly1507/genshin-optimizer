import { ImgIcon } from '@genshin-optimizer/common/ui'
import { characterAsset } from '@genshin-optimizer/gi/assets'
import type { CharacterKey } from '@genshin-optimizer/gi/consts'
import { pandoTeamSrcKeys } from '@genshin-optimizer/gi/db'
import {
  CharacterContext,
  useDBMeta,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import { isMember, resolveActiveMember } from '@genshin-optimizer/gi/formula'
import {
  OptTargetSelectedLabel,
  useResolvedOptTarget,
} from '@genshin-optimizer/gi/formula-ui'
import { CharacterName } from '@genshin-optimizer/gi/ui'
import TuneIcon from '@mui/icons-material/Tune'
import {
  Box,
  Button,
  Collapse,
  Drawer,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CompactBuildEquipGrid } from './CompactBuildEquipGrid'
import { useOptimizePage } from './context/OptimizePageContext'
import {
  MOBILE_APP_BAR_OFFSET_PX,
  MOBILE_STICKY_CHROME_TABS_ONLY_PX,
  TEAM_HEADER_HEIGHT_PX,
  useReportTeamHeaderHeight,
} from './context/TeamHeaderHeightContext'
import { DesktopDashboardHeader } from './DesktopDashboardHeader'
import { useRevealOnScrollUp } from './hooks/useRevealOnScrollUp'
import { MobileSectionTabs } from './nav/SectionRail'
import { OptimizeReadinessBadge } from './readiness/OptimizeReadinessBadge'

export function OptimizeChrome({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const [contextDrawerOpen, setContextDrawerOpen] = useState(false)
  const contextBarVisible = useRevealOnScrollUp({
    enabled: isMobile && !contextDrawerOpen,
  })

  useReportTeamHeaderHeight(
    isMobile
      ? contextBarVisible
        ? TEAM_HEADER_HEIGHT_PX
        : MOBILE_STICKY_CHROME_TABS_ONLY_PX
      : TEAM_HEADER_HEIGHT_PX
  )

  return (
    <Box
      sx={{
        position: 'sticky',
        top: { xs: MOBILE_APP_BAR_OFFSET_PX, md: 0 },
        zIndex: 110,
        bgcolor: 'background.paper',
        boxShadow: (theme) => theme.shadows[1],
        py: { xs: 0.5, md: 0.5 },
        px: { xs: 0.5, sm: 1 },
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
      }}
    >
      {isMobile ? (
        <>
          <Collapse in={contextBarVisible} unmountOnExit>
            <Stack spacing={0.5}>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <OptimizeReadinessBadge />
              </Box>
              <MobileContextTrigger
                characterKey={characterKey}
                onOpen={() => setContextDrawerOpen(true)}
              />
            </Stack>
          </Collapse>
          <MobileSectionTabs />
          <Drawer
            anchor="bottom"
            open={contextDrawerOpen}
            onClose={() => setContextDrawerOpen(false)}
            slotProps={{
              paper: { sx: { maxHeight: '85vh' } },
            }}
          >
            <OptimizeContextControls
              characterKey={characterKey}
              layout="column"
              onNavigate={() => setContextDrawerOpen(false)}
            />
          </Drawer>
        </>
      ) : (
        <DesktopDashboardHeader characterKey={characterKey} />
      )}
    </Box>
  )
}

function MobileContextTrigger({
  characterKey,
  onOpen,
}: {
  characterKey: CharacterKey
  onOpen: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const { tag } = useResolvedOptTarget()
  return (
    <Button
      variant="outlined"
      size="small"
      fullWidth
      onClick={onOpen}
      startIcon={
        <ImgIcon
          size={1.5}
          src={characterAsset(characterKey, 'icon', gender ?? 'F')}
        />
      }
      endIcon={<TuneIcon fontSize="small" />}
      sx={{ justifyContent: 'flex-start', textTransform: 'none' }}
    >
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Typography variant="body2" noWrap>
          <CharacterName characterKey={characterKey} gender={gender ?? 'F'} />
        </Typography>
        <Typography
          variant="caption"
          noWrap
          sx={{
            color: 'text.secondary',
            display: 'block',
          }}
        >
          {tag ? t('mobileContextHasTarget') : t('mobileContextNoTarget')}
        </Typography>
      </Box>
    </Button>
  )
}

function OptimizeContextControls({
  characterKey,
  layout,
  onNavigate,
}: {
  characterKey: CharacterKey
  layout: 'row' | 'column'
  onNavigate?: () => void
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const { openCharPicker, openBuildEditor, openTargetPicker } =
    useOptimizePage()
  const { character } = useContext(CharacterContext)
  const { ref: currentRef, tag } = useResolvedOptTarget()
  const pandoTeam = useRequiredPandoTeam()
  const hitModeLabel = t(`critMode_${pandoTeam.critMode}`)
  // Team management lives in the team bar + Team Setup tab; the drawer
  // only keeps the on-field indicator (same derivation as the desktop
  // sticky header), never a second avatar/add/remove cluster.
  const activeMember = resolveActiveMember(
    pandoTeamSrcKeys(pandoTeam.teammates).filter(isMember),
    pandoTeam.activeMember
  )
  const onFieldKey =
    activeMember === '0'
      ? characterKey
      : pandoTeam.teammates[+activeMember - 1] || characterKey
  const isColumn = layout === 'column'
  const wrap = () => onNavigate?.()

  const run = (fn: () => void) => () => {
    fn()
    wrap()
  }

  return (
    <Stack
      direction={isColumn ? 'column' : 'row'}
      spacing={0.5}
      useFlexGap
      sx={{
        flexWrap: isColumn ? 'nowrap' : 'wrap',
        alignItems: 'stretch',
        p: isColumn ? 2 : 0,
        width: '100%',
      }}
    >
      {isColumn && (
        <Typography variant="subtitle1" sx={{ mb: 0.5 }}>
          {t('mobileContextTitle')}
        </Typography>
      )}
      <ContextChip
        label={t('contextCharacter')}
        onClick={run(openCharPicker)}
        startIcon={
          <ImgIcon
            size={1.5}
            src={characterAsset(characterKey, 'icon', gender ?? 'F')}
          />
        }
        fullWidth={isColumn}
      >
        <CharacterName characterKey={characterKey} gender={gender ?? 'F'} />
      </ContextChip>
      <ContextChip
        label={t('contextBuild')}
        onClick={run(() => character && openBuildEditor(character.key))}
        fullWidth={isColumn}
        sx={
          isColumn
            ? { maxWidth: '100%' }
            : {
                flex: { xs: '1 1 100%', sm: '0 1 auto' },
                maxWidth: { xs: '100%', sm: 300 },
              }
        }
      >
        {character ? (
          <CompactBuildEquipGrid
            weaponId={character.equippedWeapon}
            artIds={character.equippedArtifacts}
          />
        ) : null}
      </ContextChip>
      <Tooltip title={t('commandShortcutTarget')}>
        <Box sx={{ width: isColumn ? '100%' : undefined }}>
          <ContextChip
            label={t('optimizeTarget')}
            onClick={run(openTargetPicker)}
            color={tag || pandoTeam.multiOpt.enabled ? 'success' : 'warning'}
            fullWidth={isColumn}
            sx={
              isColumn
                ? { maxWidth: '100%' }
                : {
                    flex: { xs: '1 1 45%', sm: '0 1 auto' },
                    maxWidth: { xs: '100%', sm: 320 },
                  }
            }
          >
            <Stack spacing={0} sx={{ minWidth: 0, width: '100%' }}>
              {pandoTeam.multiOpt.enabled || (currentRef && tag) ? (
                <Typography variant="body2" sx={{ overflowWrap: "break-word" }}>
                  {pandoTeam.multiOpt.enabled ? (
                    t('multiOptSummary', {
                      count: pandoTeam.multiOpt.rows.length,
                    })
                  ) : currentRef ? (
                    <OptTargetSelectedLabel formulaRef={currentRef} />
                  ) : null}
                </Typography>
              ) : (
                <Typography
                  variant="body2"
                  noWrap
                  sx={{
                    color: 'text.secondary',
                  }}
                >
                  {t('selectOptTarget')}
                </Typography>
              )}
              <Typography
                variant="caption"
                noWrap
                sx={{
                  color: 'text.secondary',
                }}
              >
                {t('hitModeLine', { mode: hitModeLabel })}
              </Typography>
            </Stack>
          </ContextChip>
        </Box>
      </Tooltip>
      <Typography
        variant="caption"
        data-testid="drawerOnField"
        sx={{ color: 'success.main', px: 0.5 }}
      >
        {t('onField')}:{' '}
        <CharacterName characterKey={onFieldKey} gender={gender ?? 'F'} />
      </Typography>
    </Stack>
  )
}

function ContextChip({
  label,
  onClick,
  startIcon,
  children,
  color,
  sx,
  fullWidth,
}: {
  label: string
  onClick: () => void
  startIcon?: React.ReactNode
  children: React.ReactNode
  color?: 'success' | 'warning'
  sx?: object
  fullWidth?: boolean
}) {
  return (
    <Button
      variant="outlined"
      size="small"
      color={color}
      onClick={onClick}
      fullWidth={fullWidth}
      sx={{
        justifyContent: 'flex-start',
        textAlign: 'left',
        minWidth: 0,
        maxWidth: fullWidth ? '100%' : { xs: '100%', sm: 220 },
        flex: fullWidth ? undefined : { xs: '1 1 45%', sm: '0 1 auto' },
        ...sx,
      }}
    >
      <Stack
        spacing={0}
        sx={{
          alignItems: 'flex-start',
          minWidth: 0,
        }}
      >
        <Typography
          variant="caption"
          sx={{
            color: 'text.secondary',
          }}
        >
          {label}
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            minWidth: 0,
          }}
        >
          {startIcon}
          {children}
        </Box>
      </Stack>
    </Button>
  )
}
