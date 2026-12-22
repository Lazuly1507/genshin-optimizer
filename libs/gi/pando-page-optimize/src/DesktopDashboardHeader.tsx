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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import PersonSearchIcon from '@mui/icons-material/PersonSearch'
import TrackChangesIcon from '@mui/icons-material/TrackChanges'
import {
  Box,
  ButtonBase,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CompactBuildEquipGrid } from './CompactBuildEquipGrid'
import { useOptimizePage } from './context/OptimizePageContext'
import { OPT_SECTION_IDS } from './nav/optimizeSections'
import { OptimizeReadinessBadge } from './readiness/OptimizeReadinessBadge'

const PORTRAIT_PX = 44

export function DesktopDashboardHeader({
  characterKey,
}: {
  characterKey: CharacterKey
}) {
  const { t } = useTranslation('page_optimize')
  const { gender } = useDBMeta()
  const { openCharPicker, openBuildEditor, openTargetPicker, scrollToSection } =
    useOptimizePage()
  const { character } = useContext(CharacterContext)
  const { ref: currentRef, tag } = useResolvedOptTarget()
  const pandoTeam = useRequiredPandoTeam()
  // The sticky header is the only on-field indicator left once the team
  // tab bar scrolls away, so keep one line here -- naming the projected
  // active member, who need not be the character being optimized.
  const activeMember = resolveActiveMember(
    pandoTeamSrcKeys(pandoTeam.teammates).filter(isMember),
    pandoTeam.activeMember
  )
  const onFieldKey =
    activeMember === '0'
      ? characterKey
      : pandoTeam.teammates[+activeMember - 1] || characterKey
  const hitModeLabel = t(`critMode_${pandoTeam.critMode}`)
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null)

  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{
        alignItems: 'center',
        width: '100%',
        minWidth: 0,
      }}
    >
      <OptimizeReadinessBadge />
      <Paper
        elevation={0}
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'stretch',
          borderRadius: 2,
          bgcolor: 'action.hover',
          overflow: 'hidden',
        }}
      >
        <DashboardRegion
          onClick={openCharPicker}
          ariaLabel={t('contextCharacter')}
          sx={{ flex: '0 1 auto', maxWidth: { md: 220, lg: 280 } }}
        >
          <Stack
            direction="row"
            spacing={1.5}
            sx={{
              alignItems: 'center',
              minWidth: 0,
            }}
          >
            <Box
              component="img"
              src={characterAsset(characterKey, 'icon', gender ?? 'F')}
              alt=""
              sx={{
                width: PORTRAIT_PX,
                height: PORTRAIT_PX,
                borderRadius: 1.5,
                flexShrink: 0,
              }}
            />
            <Box sx={{ minWidth: 0, textAlign: 'left' }}>
              <Typography
                variant="subtitle1"
                noWrap
                sx={{
                  fontWeight: 600,
                }}
              >
                <CharacterName
                  characterKey={characterKey}
                  gender={gender ?? 'F'}
                />
              </Typography>
              <Typography
                variant="caption"
                noWrap
                sx={{
                  color: 'text.secondary',
                  display: 'block',
                }}
              >
                {t('commandShortcutCharacter')}
              </Typography>
              <Typography
                variant="caption"
                noWrap
                data-testid="headerOnField"
                sx={{ color: 'success.main', display: 'block' }}
              >
                {t('onField')}:{' '}
                <CharacterName
                  characterKey={onFieldKey}
                  gender={gender ?? 'F'}
                />
              </Typography>
            </Box>
          </Stack>
        </DashboardRegion>

        <Divider orientation="vertical" flexItem />

        <DashboardRegion
          onClick={openTargetPicker}
          ariaLabel={t('optimizeTarget')}
          sx={{ flex: '1 1 200px', minWidth: 0 }}
        >
          <Stack
            spacing={0.25}
            sx={{ minWidth: 0, width: '100%', textAlign: 'left' }}
          >
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
              }}
            >
              {t('optimizeTarget')}
            </Typography>
            {pandoTeam.multiOpt.enabled || (currentRef && tag) ? (
              <Typography
                variant="body2"
                noWrap
                sx={{
                  fontWeight: 500,
                }}
              >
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
        </DashboardRegion>

        <Divider orientation="vertical" flexItem />

        <DashboardRegion
          onClick={() => character && openBuildEditor(character.key)}
          ariaLabel={t('contextBuild')}
          sx={{ flex: '0 1 auto', px: 1.5 }}
        >
          <Typography
            variant="caption"
            sx={{
              color: 'text.secondary',
              display: 'block',
              mb: 0.5,
              textAlign: 'left',
            }}
          >
            {t('contextBuild')}
          </Typography>
          {character ? (
            <CompactBuildEquipGrid
              weaponId={character.equippedWeapon}
              artIds={character.equippedArtifacts}
            />
          ) : null}
        </DashboardRegion>

        <Divider orientation="vertical" flexItem />

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            px: 0.5,
            flexShrink: 0,
          }}
        >
          <Tooltip title={t('chromeMoreActions')}>
            <IconButton
              aria-label={t('chromeMoreActions')}
              onClick={(e) => setMenuAnchor(e.currentTarget)}
              size="small"
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          >
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                openCharPicker()
              }}
            >
              <ListItemIcon>
                <PersonSearchIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('commandPickCharacter')}
                secondary={t('commandShortcutCharacter')}
              />
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                openTargetPicker()
              }}
            >
              <ListItemIcon>
                <TrackChangesIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={t('commandPickTarget')}
                secondary={t('commandShortcutTarget')}
              />
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                character && openBuildEditor(character.key)
              }}
            >
              <ListItemIcon>
                <EditOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={t('contextBuildHint')} />
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null)
                scrollToSection(OPT_SECTION_IDS.teammates)
              }}
            >
              <ListItemIcon>
                <GroupsOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary={t('teammates')} />
            </MenuItem>
          </Menu>
        </Box>
      </Paper>
    </Stack>
  )
}

function DashboardRegion({
  children,
  onClick,
  ariaLabel,
  sx,
}: {
  children: React.ReactNode
  onClick: () => void
  ariaLabel: string
  sx?: object
}) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-label={ariaLabel}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'stretch',
        px: 1.5,
        py: 0.75,
        minWidth: 0,
        textAlign: 'left',
        '&:hover': { bgcolor: 'action.selected' },
        ...sx,
      }}
    >
      {children}
    </ButtonBase>
  )
}
