import { AnvilIcon } from '@genshin-optimizer/common/svgicons'
import { shouldShowDevComponents } from '@genshin-optimizer/common/util'
import { useDBMeta } from '@genshin-optimizer/gi/db-ui'
import { FlowerIcon } from '@genshin-optimizer/gi/svgicons'
import { SillyContext } from '@genshin-optimizer/gi/ui'
import ConstructionIcon from '@mui/icons-material/Construction'
import MenuIcon from '@mui/icons-material/Menu'
import PeopleIcon from '@mui/icons-material/People'
import ScannerIcon from '@mui/icons-material/Scanner'
import SettingsIcon from '@mui/icons-material/Settings'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  Skeleton,
  Tab,
  Tabs,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import type { ReactElement, ReactNode } from 'react'
import { Suspense, useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, useMatch } from 'react-router-dom'
import go_icon from './go_icon.png'
import silly_icon from './silly_icon.png'

/**
 * M3.5a: logo and nav icons are the original apps/frontend set, not
 * lookalikes. Artifacts FlowerIcon (libs/gi/svgicons), Weapons
 * AnvilIcon (libs/common/svgicons), Characters PeopleIcon, Tools
 * ConstructionIcon, Scanner ScannerIcon, Settings SettingsIcon and
 * the GO/silly Avatar + pageTitle are verbatim from
 * apps/frontend/src/app/Header.tsx (go_icon.png / silly_icon.png copied
 * next to this file; both svgicon packages are pure SVG, 0 sheets).
 * The original has no Optimize header tab (the logo is home); our
 * /optimize tab uses TrendingUpIcon, the icon the original gives its
 * Optimize tab in libs/gi/page-team CharacterDisplay/Content.tsx.
 * Characters therefore stays PeopleIcon: that IS the original icon.
 * Original tally chips (artifact/weapon/character counts) are not
 * ported here; only the database chip this header already had.
 */
type ITab = {
  i18Key: string
  icon: ReactNode
  to: string
  value: string
  textSuffix?: ReactNode
}

const optimize: ITab = {
  i18Key: 'tabs.optimize',
  icon: <TrendingUpIcon />,
  to: '/optimize',
  value: 'optimize',
}

const settings: ITab = {
  i18Key: 'tabs.setting',
  icon: <SettingsIcon />,
  to: '/settings',
  value: 'settings',
  textSuffix: <DBChip />,
}

function DBChip() {
  const { name } = useDBMeta()
  return <Chip label={name} />
}

// Tools stays: PageTools still has 6 non-OCR cards (GOOD, scanners,
// manual entry, backup, beta, optimize).
const tab = (value: string, icon: ReactNode): ITab => ({
  i18Key: `tabs.${value}`,
  icon,
  to: `/${value}`,
  value,
})
const maincontent = [
  optimize,
  tab('artifacts', <FlowerIcon />),
  tab('weapons', <AnvilIcon />),
  tab('characters', <PeopleIcon />),
  tab('tools', <ConstructionIcon />),
  tab('scanner', <ScannerIcon />),
  settings,
] as const

export default function Header({ anchor }: { anchor: string }) {
  return (
    <Suspense fallback={<Skeleton variant="rectangular" height={56} />}>
      <HeaderContent anchor={anchor} />
    </Suspense>
  )
}

function HeaderContent({ anchor }: { anchor: string }) {
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('md'))
  const {
    params: { currentTab },
  } = useMatch({ path: '/:currentTab', end: false }) ?? {
    params: { currentTab: '' },
  }
  const validTab = maincontent.some(({ value }) => value === currentTab)
    ? currentTab
    : ''
  if (isMobile)
    return <MobileHeader anchor={anchor} currentTab={validTab ?? ''} />
  return <DesktopHeader anchor={anchor} currentTab={validTab ?? ''} />
}

function GoLogo() {
  const { silly } = useContext(SillyContext)
  return (
    <Avatar
      src={silly ? silly_icon : go_icon}
      variant="rounded"
      sx={(theme) => ({
        height: '24px',
        width: '24px',
        boxShadow: `0 0 10px 1px ${theme.palette.brand500.main}`,
      })}
    />
  )
}

function usePageTitle() {
  const { t } = useTranslation('ui')
  const { silly } = useContext(SillyContext)
  return t(silly ? 'sillyPageTitle' : 'pageTitle')
}

function DesktopHeader({
  anchor,
  currentTab,
}: {
  anchor: string
  currentTab: string
}) {
  const theme = useTheme()
  const isXL = useMediaQuery(theme.breakpoints.up('xl'))
  const { t } = useTranslation('ui')
  const pageTitle = usePageTitle()
  return (
    <AppBar
      position="static"
      sx={{ bgcolor: 'neutral900.main' }}
      elevation={0}
      id={anchor}
    >
      <Tabs
        value={currentTab}
        sx={(themeSx) => ({
          '& .MuiTab-root': {
            p: 1,
            minWidth: 'auto',
            minHeight: 'auto',
          },
          '& .MuiTab-root:hover': {
            transition: 'background-color 0.5s ease',
            backgroundColor: 'rgba(255,255,255,0.1)',
          },
          '& .Mui-selected': {
            backgroundImage: `linear-gradient(to top, ${themeSx.palette.brand500.main}, ${themeSx.palette.neutral700.main})`,
            color: `${themeSx.palette.neutral100.main} !important`,
          },
        })}
      >
        <Tab
          value=""
          component={RouterLink}
          nativeButton={false}
          to="/optimize"
          label={
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <GoLogo />
              <Typography variant="h6" sx={{ px: 1, fontWeight: 'Normal' }}>
                {pageTitle}
              </Typography>
              {shouldShowDevComponents && (
                <Typography variant="body1">(Dev Mode)</Typography>
              )}
            </Box>
          }
        />
        {maincontent.map(({ i18Key, value, to, icon, textSuffix }) => {
          const tooltipIcon = isXL ? (
            icon
          ) : (
            <Tooltip arrow title={t(i18Key)}>
              {icon as ReactElement}
            </Tooltip>
          )
          return (
            <Tab
              key={value}
              value={value}
              component={RouterLink}
              nativeButton={false}
              to={to}
              icon={tooltipIcon as ReactElement}
              iconPosition="start"
              label={
                isXL || textSuffix ? (
                  <Box
                    sx={{
                      display: 'flex',
                      gap: 0.5,
                      alignItems: 'center',
                    }}
                  >
                    {isXL && <span>{t(i18Key)}</span>}
                    {textSuffix}
                  </Box>
                ) : undefined
              }
              sx={{ ml: value === 'settings' ? 'auto' : undefined }}
            />
          )
        })}
      </Tabs>
    </AppBar>
  )
}

function MobileHeader({
  anchor,
  currentTab,
}: {
  anchor: string
  currentTab: string
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { t } = useTranslation('ui')
  const pageTitle = usePageTitle()
  const toggle = () => setMobileOpen(!mobileOpen)
  return (
    <>
      <AppBar
        position="fixed"
        sx={{ bgcolor: 'neutral900.main' }}
        elevation={0}
      >
        <Drawer
          anchor="right"
          variant="temporary"
          open={mobileOpen}
          onClose={toggle}
          ModalProps={{ keepMounted: true }}
          slotProps={{
            paper: {
              sx: (theme) => ({
                backgroundImage: `linear-gradient(to right, ${theme.palette.neutral700.main}, ${theme.palette.neutral700.main})`,
              }),
            },
          }}
        >
          <Tabs
            value={currentTab}
            orientation="vertical"
            variant="scrollable"
            scrollButtons={false}
            sx={(theme) => ({
              '& .Mui-selected': {
                backgroundImage: `linear-gradient(to right, ${theme.palette.brand500.main}, ${theme.palette.neutral700.main})`,
                color: `${theme.palette.neutral100.main} !important`,
              },
            })}
            slotProps={{ indicator: { sx: { left: 0, width: '4px' } } }}
          >
            <Tab
              value=""
              component={RouterLink}
              nativeButton={false}
              to="/optimize"
              onClick={toggle}
              icon={<GoLogo />}
              iconPosition="start"
              label={<Typography>{pageTitle}</Typography>}
            />
            {maincontent.map(({ i18Key, value, to, icon, textSuffix }) => (
              <Tab
                key={value}
                value={value}
                component={RouterLink}
                nativeButton={false}
                to={to}
                onClick={toggle}
                icon={icon as ReactElement}
                iconPosition="start"
                label={
                  <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                    <Typography>{t(i18Key)}</Typography>
                    {textSuffix}
                  </Box>
                }
                sx={{ justifyContent: 'flex-start' }}
              />
            ))}
          </Tabs>
        </Drawer>
        <Toolbar>
          <Button
            variant="text"
            sx={(theme) => ({
              color: `${theme.palette.neutral200.main} !important`,
            })}
            component={RouterLink}
            nativeButton={false}
            to="/optimize"
            startIcon={<GoLogo />}
          >
            <Typography variant="h6" noWrap component="div" sx={{ px: 1 }}>
              {pageTitle}
            </Typography>
            {shouldShowDevComponents && (
              <Typography variant="body1">(Dev Mode)</Typography>
            )}
          </Button>
          <Box sx={{ flexGrow: 1 }} />
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="end"
            onClick={toggle}
            size="large"
          >
            <MenuIcon />
          </IconButton>
        </Toolbar>
      </AppBar>
      {/* blank toolbar keeps space and provides a scroll anchor */}
      <Toolbar id={anchor} />
    </>
  )
}
