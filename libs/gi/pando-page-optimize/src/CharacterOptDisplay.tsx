import {
  CharacterContext,
  useRequiredPandoTeam,
} from '@genshin-optimizer/gi/db-ui'
import {
  CharacterCard,
  CharacterEditor,
  CharSheetDisplay,
  CharStatsDisplay,
  EquippedGrid,
} from '@genshin-optimizer/gi/formula-ui'
import { Box, Grid, Stack, useMediaQuery, useTheme } from '@mui/material'
import { type ReactNode, useCallback, useContext } from 'react'
import { BonusStatsSection } from './BonusStats'
import { useOptimizePage } from './context/OptimizePageContext'
import { useResolvedMemberGear } from './hooks/useResolvedMemberGear'
import { MemberLoadoutBar } from './LoadoutPicker'
import {
  STATS_STICKY_PAD_PX,
  TeamHeaderHeightContext,
} from './context/TeamHeaderHeightContext'
import { EnemyStatsSection } from './EnemyStats'
import {
  MemberConditionalProvider,
  EquippedConditionals as MemberEquippedConditionals,
} from './MemberConditionals'
import { OPT_SECTION_IDS } from './nav/optimizeSections'
import { SectionAnchor } from './nav/SectionAnchor'
import { DesktopSectionRail } from './nav/SectionRail'
import Optimize from './Optimize'
import { BuildActionsProvider } from './Optimize/buildActions'
import { ForceOnFieldContextNote } from './Optimize/ForceOnFieldContextNote'
import GeneratedBuildsDisplay from './Optimize/GeneratedBuildsDisplay'
import {
  MobileOptimizeBar,
  MobileOptimizeBarSpacer,
} from './Optimize/MobileOptimizeBar'
import SavedBuildsDisplay from './Optimize/SavedBuildsDisplay'
import { OptTargetHero } from './OptTargetHero'
import { OptTargetRow } from './OptTargetRow'
import { TeammatesSection } from './Teammates'

export function CharacterOptDisplay() {
  const { editorKey, closeBuildEditor } = useOptimizePage()
  const theme = useTheme()
  const isLg = useMediaQuery(theme.breakpoints.up('lg'))
  const trailing = (
    <>
      <SectionAnchor sectionId={OPT_SECTION_IDS.opt}>
        <Optimize />
      </SectionAnchor>
      <SectionAnchor sectionId={OPT_SECTION_IDS.builds}>
        <BuildActionsProvider>
          <GeneratedBuildsDisplay />
          <SavedBuildsDisplay />
        </BuildActionsProvider>
      </SectionAnchor>
    </>
  )

  return (
    <Stack
      sx={{
        gap: 1,
        pb: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0 }}>
        <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
          {/* M1.6b: on lg+ Optimize + Builds live in the right column,
              so the stats column (and its sticky table) runs the whole
              page instead of releasing at the end of the overview --
              measured top=-612 at the page bottom, only the table tail
              left beside Các Build. Below lg the right column is too
              narrow for the optimizer, so they stay full-width under
              the overview as before. Crossing lg remounts Optimize. */}
          <CharacterOverview trailing={isLg ? trailing : undefined} />
          {!isLg && trailing}
        </Stack>
        <DesktopSectionRail />
      </Box>
      <MobileOptimizeBar />
      <MobileOptimizeBarSpacer />
      <CharacterEditor characterKey={editorKey} onClose={closeBuildEditor} />
    </Stack>
  )
}

function CharacterOverview({ trailing }: { trailing?: ReactNode }) {
  const { character } = useContext(CharacterContext)
  const { key: characterKey } = character
  const pandoTeam = useRequiredPandoTeam()
  const headerHeight = useContext(TeamHeaderHeightContext)
  const { openBuildEditor } = useOptimizePage()
  const onClick = useCallback(() => {
    openBuildEditor(characterKey)
  }, [characterKey, openBuildEditor])
  const theme = useTheme()
  const isNotXs = useMediaQuery(theme.breakpoints.up('sm'))

  return (
    <Box sx={{ display: 'flex', gap: 1, overflow: 'visible' }}>
      <Grid
        container
        spacing={2}
        sx={{ flexWrap: 'wrap', overflow: 'visible' }}
      >
        <Grid
          sx={
            isNotXs
              ? {
                  overflow: 'visible',
                  display: 'flex',
                  flexDirection: 'column',
                }
              : { overflow: 'visible' }
          }
          size={{
            xs: 12,
            sm: 7,
            md: 5,
            lg: 4,
            xl: 3,
          }}
        >
          {/* M1.5b: the whole chain Grid item -> anchor -> stack must
              stretch to the row height, otherwise the sticky stats box
              has zero travel room (measured: anchor 1196px in a 6376px
              row, sticky parent exactly the table height). */}
          <SectionAnchor
            sectionId={OPT_SECTION_IDS.character}
            sx={
              isNotXs
                ? {
                    flex: 1,
                    minHeight: 0,
                    display: 'flex',
                    flexDirection: 'column',
                  }
                : undefined
            }
          >
            <Stack
              spacing={1}
              sx={isNotXs ? { flex: 1, minHeight: 0 } : undefined}
            >
              <CharacterCard characterKey={characterKey} onClick={onClick} />
              <Box sx={{ flexGrow: 1 }}>
                <Box
                  sx={
                    isNotXs
                      ? {
                          position: 'sticky',
                          // Desktop chrome measures ~100px while
                          // headerHeight reports 88; +16 clears it
                          // without the old dead 44px title offset.
                          top: headerHeight + STATS_STICKY_PAD_PX + 16,
                          // Table is ~900px: cap to the viewport and
                          // scroll inside instead of clipping the tail.
                          maxHeight: `calc(100vh - ${
                            headerHeight + STATS_STICKY_PAD_PX + 24
                          }px)`,
                          overflowY: 'auto',
                        }
                      : undefined
                  }
                >
                  {/* Inside the sticky box so the note scrolls with the
                      table it describes; renders null unless forceOnField
                      is effective, leaving the table exactly as before. */}
                  <Box
                    sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
                  >
                    <ForceOnFieldContextNote variant="stickyStats" />
                    <CharStatsDisplay characterKey={characterKey} />
                  </Box>
                </Box>
              </Box>
            </Stack>
          </SectionAnchor>
        </Grid>
        <Grid
          size={{
            xs: 12,
            sm: 5,
            md: 7,
            lg: 8,
            xl: 9,
          }}
        >
          <Stack spacing={3}>
            <SectionAnchor sectionId={OPT_SECTION_IDS.optTarget}>
              <Stack spacing={1}>
                <OptTargetHero />
                <OptTargetRow />
              </Stack>
            </SectionAnchor>
            <SectionAnchor sectionId={OPT_SECTION_IDS.eq}>
              <Stack spacing={1}>
                {/* Loadout chip + picker above the equipped grid; the
                    grid itself keeps showing/editing equipped gear
                    and the bar's note says so when a loadout is on. */}
                <MemberLoadoutBar characterKey={characterKey} variant="main" />
                <EquippedGrid />
              </Stack>
            </SectionAnchor>
            <SectionAnchor sectionId={OPT_SECTION_IDS.playstyle}>
              <EquippedConditionals />
            </SectionAnchor>
            <SectionAnchor sectionId={OPT_SECTION_IDS.teammates}>
              <TeammatesSection />
            </SectionAnchor>
            {/* M1c manual bonus stats, next to the enemy editor: both are
                calc-context inputs, not gear or conditionals. */}
            <BonusStatsSection
              characterKey={characterKey}
              pandoTeam={pandoTeam}
            />
            <SectionAnchor sectionId={OPT_SECTION_IDS.enemy}>
              <EnemyStatsSection
                characterKey={characterKey}
                pandoTeam={pandoTeam}
              />
            </SectionAnchor>
            <SectionAnchor sectionId={OPT_SECTION_IDS.mechanics}>
              <CharSheetDisplay characterKey={characterKey} />
            </SectionAnchor>
            {trailing}
          </Stack>
        </Grid>
      </Grid>
    </Box>
  )
}

function EquippedConditionals() {
  const { character } = useContext(CharacterContext)
  // Tick cards follow the resolved loadout gear the calc uses (M5).
  const gear = useResolvedMemberGear(character.key)
  // Scoped to member `0`: a teammate wearing the same set/weapon has their
  // own tick (M1a), which must not surface here as the main character's.
  return (
    <MemberConditionalProvider member="0">
      <MemberEquippedConditionals
        character={character}
        layout="grid"
        gear={gear}
      />
    </MemberConditionalProvider>
  )
}
