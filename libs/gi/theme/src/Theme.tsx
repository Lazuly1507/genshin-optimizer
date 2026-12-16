import {
  glassTheme as commonGlassTheme,
  theme as commonTheme,
} from '@genshin-optimizer/common/ui'
import { createTheme } from '@mui/material'

declare module '@mui/material/styles' {
  interface Palette {
    geo: Palette['primary']
    dendro: Palette['primary']
    pyro: Palette['primary']
    hydro: Palette['primary']
    cryo: Palette['primary']
    electro: Palette['primary']
    anemo: Palette['primary']
    physical: Palette['primary']

    vaporize: Palette['primary']
    melt: Palette['primary']
    spread: Palette['primary']
    aggravate: Palette['primary']
    overloaded: Palette['primary']
    superconduct: Palette['primary']
    electrocharged: Palette['primary']
    lunarcharged: Palette['primary']
    shattered: Palette['primary']
    swirl: Palette['primary']
    burning: Palette['primary']
    crystallize: Palette['primary']
    heal: Palette['primary']
    bloom: Palette['primary']
    burgeon: Palette['primary']
    hyperbloom: Palette['primary']
    lunarbloom: Palette['primary']
    lunarcrystallize: Palette['primary']
    stellarconduct: Palette['primary']
    stellarcryo: Palette['primary']
    stellarswirl: Palette['primary']
  }

  interface PaletteOptions {
    geo?: PaletteOptions['primary']
    dendro?: PaletteOptions['primary']
    pyro?: PaletteOptions['primary']
    hydro?: PaletteOptions['primary']
    cryo?: PaletteOptions['primary']
    electro?: PaletteOptions['primary']
    anemo?: PaletteOptions['primary']
    physical?: PaletteOptions['primary']

    vaporize?: PaletteOptions['primary']
    melt?: PaletteOptions['primary']
    spread?: PaletteOptions['primary']
    aggravate?: PaletteOptions['primary']
    overloaded?: PaletteOptions['primary']
    superconduct?: PaletteOptions['primary']
    electrocharged?: PaletteOptions['primary']
    lunarcharged?: PaletteOptions['primary']
    shattered?: PaletteOptions['primary']
    swirl?: PaletteOptions['primary']
    burning?: PaletteOptions['primary']
    crystallize?: PaletteOptions['primary']
    heal?: PaletteOptions['primary']
    bloom?: PaletteOptions['primary']
    burgeon?: PaletteOptions['primary']
    hyperbloom?: PaletteOptions['primary']
    lunarbloom?: PaletteOptions['primary']
    lunarcrystallize?: PaletteOptions['primary']
    stellarconduct?: PaletteOptions['primary']
    stellarcryo?: PaletteOptions['primary']
    stellarswirl?: PaletteOptions['primary']
  }
}

declare module '@mui/material/Button' {
  interface ButtonPropsColorOverrides {
    geo: true
    dendro: true
    pyro: true
    hydro: true
    cryo: true
    electro: true
    anemo: true
    physical: true

    vaporize: true
    melt: true
    spread: true
    aggravate: true
    overloaded: true
    superconduct: true
    electrocharged: true
    lunarcharged: true
    shattered: true
    swirl: true
    burning: true
    crystallize: true
    heal: true
    bloom: true
    burgeon: true
    hyperbloom: true
    lunarbloom: true
    lunarcrystallize: true
    stellarconduct: true
    stellarcryo: true
    stellarswirl: true
  }
}

declare module '@mui/material/Chip' {
  interface ChipPropsColorOverrides {
    geo: true
    dendro: true
    pyro: true
    hydro: true
    cryo: true
    electro: true
    anemo: true
    physical: true

    vaporize: true
    melt: true
    spread: true
    aggravate: true
    overloaded: true
    superconduct: true
    electrocharged: true
    lunarcharged: true
    shattered: true
    swirl: true
    burning: true
    crystallize: true
    heal: true
    bloom: true
    burgeon: true
    hyperbloom: true
    lunarbloom: true
    lunarcrystallize: true
    stellarconduct: true
    stellarcryo: true
    stellarswirl: true
  }
}

declare module '@mui/material/InputBase' {
  interface InputBasePropsColorOverrides {
    geo: true
    dendro: true
    pyro: true
    hydro: true
    cryo: true
    electro: true
    anemo: true
    physical: true

    vaporize: true
    melt: true
  }
}

declare module '@mui/material/SvgIcon' {
  interface SvgIconPropsColorOverrides {
    geo: true
    dendro: true
    pyro: true
    hydro: true
    cryo: true
    electro: true
    anemo: true
    physical: true

    vaporize: true
    melt: true
    spread: true
    aggravate: true
    overloaded: true
    superconduct: true
    electrocharged: true
    lunarcharged: true
    shattered: true
    swirl: true
    burning: true
    crystallize: true
    heal: true
    bloom: true
    burgeon: true
    hyperbloom: true
    lunarbloom: true
    lunarcrystallize: true
    stellarconduct: true
    stellarcryo: true
    stellarswirl: true
  }
}

const elementPalette = (base: typeof commonTheme) => ({
  palette: {
    ...base.palette,
    geo: base.palette.augmentColor({
      color: { main: '#f8ba4e', contrastText: '#222' },
      name: 'geo',
    }),
    dendro: base.palette.augmentColor({
      color: { main: '#a5c83b', contrastText: '#222' },
      name: 'dendro',
    }),
    pyro: base.palette.augmentColor({
      color: { main: '#FF3C32' },
      name: 'pyro',
    }),
    hydro: base.palette.augmentColor({
      color: { main: '#5680ff' },
      name: 'hydro',
    }),
    cryo: base.palette.augmentColor({
      color: { main: '#77a2e6', contrastText: '#fff' },
      name: 'cryo',
    }),
    electro: base.palette.augmentColor({
      color: { main: '#b25dcd' },
      name: 'electro',
    }),
    anemo: base.palette.augmentColor({
      color: { main: '#61dbbb', contrastText: '#fff' },
      name: 'anemo',
    }),
    physical: base.palette.augmentColor({
      color: { main: '#aaaaaa' },
      name: 'physical',
    }),
    vaporize: base.palette.augmentColor({
      color: { main: '#ffcb65' },
      name: 'vaporize',
    }),
    melt: base.palette.augmentColor({
      color: { main: '#ffcb65' },
      name: 'melt',
    }),
    spread: base.palette.augmentColor({
      color: { main: '#3bc8a7', contrastText: '#fff' },
      name: 'spread',
    }),
    aggravate: base.palette.augmentColor({
      color: { main: '#3ba0c8', contrastText: '#fff' },
      name: 'aggravate',
    }),
    overloaded: base.palette.augmentColor({
      color: { main: '#ff7e9a' },
      name: 'overloaded',
    }),
    superconduct: base.palette.augmentColor({
      color: { main: '#b7b1ff' },
      name: 'superconduct',
    }),
    electrocharged: base.palette.augmentColor({
      color: { main: '#e299fd' },
      name: 'electrocharged',
    }),
    lunarcharged: base.palette.augmentColor({
      color: { main: '#ecb8ff' },
      name: 'lunarcharged',
    }),
    shattered: base.palette.augmentColor({
      color: { main: '#98fffd' },
      name: 'shattered',
    }),
    swirl: base.palette.augmentColor({
      color: { main: '#66ffcb' },
      name: 'swirl',
    }),
    burning: base.palette.augmentColor({
      color: { main: '#bf2818' },
      name: 'burning',
    }),
    crystallize: base.palette.augmentColor({
      color: { main: '#f8ba4e' },
      name: 'crystallize',
    }),
    heal: base.palette.augmentColor({
      color: { main: '#c0e86c' },
      name: 'heal',
    }),
    bloom: base.palette.augmentColor({
      color: { main: '#47c83b', contrastText: '#222' },
      name: 'bloom',
    }),
    burgeon: base.palette.augmentColor({
      color: { main: '#c8b33b', contrastText: '#fff' },
      name: 'burgeon',
    }),
    hyperbloom: base.palette.augmentColor({
      color: { main: '#3b8dc8', contrastText: '#fff' },
      name: 'hyperbloom',
    }),
    lunarbloom: base.palette.augmentColor({
      color: { main: '#c8efc4', contrastText: '#222' },
      name: 'lunarbloom',
    }),
    lunarcrystallize: base.palette.augmentColor({
      color: { main: '#fff2baff', contrastText: '#222' },
      name: 'lunarcrystallize',
    }),
    stellarconduct: base.palette.augmentColor({
      color: { main: '#e4d1ff', contrastText: '#222' },
      name: 'stellarconduct',
    }),
    stellarcryo: base.palette.augmentColor({
      color: { main: '#abf7ff', contrastText: '#222' },
      name: 'stellarconduct_cryo',
    }),
    stellarswirl: base.palette.augmentColor({
      color: { main: '#a1facc', contrastText: '#222' },
      name: 'stellarswirl',
    }),
  },
})

export const theme = createTheme({
  ...commonTheme,
  ...elementPalette(commonTheme),
})
export const glassTheme = createTheme({
  ...commonGlassTheme,
  ...elementPalette(commonGlassTheme),
})
// Darker element/reaction text colors for contrast on light glass.
const glassEle = (main: string) =>
  commonGlassTheme.palette.augmentColor({
    color: { main, light: main, dark: main, contrastText: '#ffffff' },
  })
Object.assign(glassTheme.palette, {
  geo: glassEle('#8a5a00'),
  dendro: glassEle('#4e7a1e'),
  pyro: glassEle('#d32f2f'),
  hydro: glassEle('#2456c8'),
  cryo: glassEle('#1565c0'),
  electro: glassEle('#7b1fa2'),
  anemo: glassEle('#00796b'),
  physical: glassEle('#455a64'),
  vaporize: glassEle('#9a5b00'),
  melt: glassEle('#9a5b00'),
  shattered: glassEle('#00838f'),
  swirl: glassEle('#00796b'),
  heal: glassEle('#558b2f'),
  superconduct: glassEle('#5e35b1'),
  electrocharged: glassEle('#8e24aa'),
  lunarcharged: glassEle('#8e24aa'),
})
export type ThemeMode = 'glass' | 'classic'
export const themeModeStorageKey = 'go-theme-mode'
export function getStoredThemeMode(): ThemeMode {
  try {
    return localStorage.getItem(themeModeStorageKey) === 'classic'
      ? 'classic'
      : 'glass'
  } catch {
    return 'glass'
  }
}
