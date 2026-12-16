import { createTheme } from '@mui/material'

declare module '@mui/material/styles' {
  interface Palette {
    warning: Palette['primary']
    contentNormal: Palette['primary']
    contentDark: Palette['primary']
    contentLight: Palette['primary']

    white: Palette['primary']
    red: Palette['primary']

    discord: Palette['primary']
    patreon: Palette['primary']
    twitch: Palette['primary']
    twitter: Palette['primary']
    paypal: Palette['primary']
    keqing: Palette['primary']

    brand500: Palette['primary']
    neutral100: Palette['primary']
    neutral200: Palette['primary']
    neutral300: Palette['primary']
    neutral400: Palette['primary']
    neutral500: Palette['primary']
    neutral600: Palette['primary']
    neutral700: Palette['primary']
    neutral800: Palette['primary']
    neutral900: Palette['primary']

    roll1: Palette['primary']
    roll2: Palette['primary']
    roll3: Palette['primary']
    roll4: Palette['primary']
    roll5: Palette['primary']
    roll6: Palette['primary']

    rarity1: Palette['primary']
    rarity2: Palette['primary']
    rarity3: Palette['primary']
    rarity4: Palette['primary']
    rarity5: Palette['primary']
  }

  interface PaletteOptions {
    warning?: PaletteOptions['primary']
    contentNormal?: PaletteOptions['primary']
    contentDark?: PaletteOptions['primary']
    contentLight?: PaletteOptions['primary']
    white?: PaletteOptions['primary']
    red?: PaletteOptions['primary']

    discord?: PaletteOptions['primary']
    patreon?: PaletteOptions['primary']
    twitch?: PaletteOptions['primary']
    twitter?: PaletteOptions['primary']
    paypal?: PaletteOptions['primary']
    keqing?: PaletteOptions['primary']

    brand500?: Palette['primary']
    neutral100?: Palette['primary']
    neutral200?: Palette['primary']
    neutral300?: Palette['primary']
    neutral400?: Palette['primary']
    neutral500?: Palette['primary']
    neutral600?: Palette['primary']
    neutral700?: Palette['primary']
    neutral800?: Palette['primary']
    neutral900?: Palette['primary']

    roll1?: PaletteOptions['primary']
    roll2?: PaletteOptions['primary']
    roll3?: PaletteOptions['primary']
    roll4?: PaletteOptions['primary']
    roll5?: PaletteOptions['primary']
    roll6?: PaletteOptions['primary']

    rarity1?: PaletteOptions['primary']
    rarity2?: PaletteOptions['primary']
    rarity3?: PaletteOptions['primary']
    rarity4?: PaletteOptions['primary']
    rarity5?: PaletteOptions['primary']
  }
}

declare module '@mui/material/Button' {
  interface ButtonPropsColorOverrides {
    warning: true
    white: true
    red: true

    discord: true
    patreon: true
    twitch: true
    twitter: true
    paypal: true
    keqing: true

    roll1: true
    roll2: true
    roll3: true
    roll4: true
    roll5: true
    roll6: true

    neutral100: true
    neutral200: true
    neutral300: true
    neutral400: true
    neutral500: true
    neutral600: true
    neutral700: true
    neutral800: true
    neutral900: true
  }
}

declare module '@mui/material/Typography' {
  interface TypographyPropsColorOverrides {
    roll1: true
    roll2: true
    roll3: true
    roll4: true
    roll5: true
    roll6: true
  }
}

declare module '@mui/material/Chip' {
  interface ChipPropsColorOverrides {
    warning: true
    roll1: true
    roll2: true
    roll3: true
    roll4: true
    roll5: true
    roll6: true
  }
}

declare module '@mui/material/InputBase' {
  interface InputBasePropsColorOverrides {
    warning: true
    roll1: true
    roll2: true
    roll3: true
    roll4: true
    roll5: true
    roll6: true
  }
}

declare module '@mui/material/TextField' {
  interface TextFieldPropsColorOverrides {
    roll1: true
    roll2: true
    roll3: true
    roll4: true
    roll5: true
    roll6: true
  }
}

const defaultTheme = createTheme({
  palette: {
    tonalOffset: 0.1,
    mode: 'dark',
  },
})
export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: defaultTheme.palette.augmentColor({
      color: { main: '#1e78c8' },
      name: 'primary',
    }),
    secondary: defaultTheme.palette.augmentColor({
      color: { main: '#6c757d' },
      name: 'secondary',
    }),
    success: defaultTheme.palette.augmentColor({
      color: { main: '#46a046' },
      name: 'success',
    }),
    warning: defaultTheme.palette.augmentColor({
      color: { main: '#ffc107' },
      name: 'warning',
    }),
    error: defaultTheme.palette.augmentColor({
      color: { main: '#c83c3c' },
      name: 'error',
    }),
    background: {
      default: '#0C1020',
      paper: '#0C1020',
    },
    info: defaultTheme.palette.augmentColor({
      color: { main: '#17a2b8' },
      name: 'info',
    }),
    text: {
      primary: 'rgba(255,255,255,0.9)',
    },
    contentNormal: defaultTheme.palette.augmentColor({
      color: { main: '#1b263b' },
      name: 'contentNormal',
    }),
    contentDark: defaultTheme.palette.augmentColor({
      color: { main: '#172032' },
      name: 'contentDark',
    }),
    contentLight: defaultTheme.palette.augmentColor({
      color: { main: '#2a364d' },
      name: 'contentLight',
    }),

    white: defaultTheme.palette.augmentColor({
      color: { main: '#FFFFFF' },
      name: 'white',
    }),
    red: defaultTheme.palette.augmentColor({
      color: { main: '#ff0000' },
      name: 'red',
    }),

    discord: defaultTheme.palette.augmentColor({
      color: { main: '#5663F7' },
      name: 'discord',
    }),
    patreon: defaultTheme.palette.augmentColor({
      color: { main: '#f96854', contrastText: '#ffffff' },
      name: 'patreon',
    }),
    twitch: defaultTheme.palette.augmentColor({
      color: { main: '#6441a5' },
      name: 'twitch',
    }),
    twitter: defaultTheme.palette.augmentColor({
      color: { main: '#55acee', contrastText: '#ffffff' },
      name: 'twitter',
    }),
    paypal: defaultTheme.palette.augmentColor({
      color: { main: '#00457C' },
      name: 'paypal',
    }),
    keqing: defaultTheme.palette.augmentColor({
      color: { main: '#584862' },
      name: 'keqing',
    }),

    brand500: defaultTheme.palette.augmentColor({
      color: { main: '#324599' },
      name: 'primary',
    }),
    neutral100: defaultTheme.palette.augmentColor({
      color: { main: '#E9EBF5' },
    }),
    neutral200: defaultTheme.palette.augmentColor({
      color: { main: '#CBCFE1' },
    }),
    neutral300: defaultTheme.palette.augmentColor({
      color: { main: '#A2A6BB' },
    }),
    neutral400: defaultTheme.palette.augmentColor({
      color: { main: '#777B8E' },
    }),
    neutral500: defaultTheme.palette.augmentColor({
      color: { main: '#393C4F' },
    }),
    neutral600: defaultTheme.palette.augmentColor({
      color: { main: '#222533' },
    }),
    neutral700: defaultTheme.palette.augmentColor({
      color: { main: '#191C2B' },
      name: 'primary',
    }),
    neutral800: defaultTheme.palette.augmentColor({
      color: { main: '#0C0F1A' },
      name: 'primary',
    }),
    neutral900: defaultTheme.palette.augmentColor({
      color: { main: '#020515' },
      name: 'primary',
    }),

    roll1: defaultTheme.palette.augmentColor({
      color: { main: '#a3a7a9' },
      name: 'roll1',
    }),
    roll2: defaultTheme.palette.augmentColor({
      color: { main: '#6fa376' },
      name: 'roll2',
    }),
    roll3: defaultTheme.palette.augmentColor({
      color: { main: '#8eea83' },
      name: 'roll3',
    }),
    roll4: defaultTheme.palette.augmentColor({
      color: { main: '#31e09d' },
      name: 'roll4',
    }),
    roll5: defaultTheme.palette.augmentColor({
      color: { main: '#27bbe4' },
      name: 'roll5',
    }),
    roll6: defaultTheme.palette.augmentColor({
      color: { main: '#de79f0' },
      name: 'roll6',
    }),

    rarity1: defaultTheme.palette.augmentColor({
      color: { main: '#838f99', contrastText: '#fff' },
      name: 'rarity1',
    }),
    rarity2: defaultTheme.palette.augmentColor({
      color: { main: '#5e966c', contrastText: '#fff' },
      name: 'rarity2',
    }),
    rarity3: defaultTheme.palette.augmentColor({
      color: { main: '#499fb3', contrastText: '#fff' },
      name: 'rarity3',
    }),
    rarity4: defaultTheme.palette.augmentColor({
      color: { main: '#b886ca', contrastText: '#fff' },
      name: 'rarity4',
    }),
    rarity5: defaultTheme.palette.augmentColor({
      color: { main: '#e6ac54', contrastText: '#fff' },
      name: 'rarity5',
    }),
  },
  typography: {
    button: {
      textTransform: 'none',
    },
  },
  components: {
    MuiAppBar: {
      defaultProps: {
        enableColorOnDark: true,
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
    },
    MuiButton: {
      defaultProps: {
        variant: 'contained',
      },
    },
    MuiButtonGroup: {
      defaultProps: {
        variant: 'contained',
      },
    },
    MuiList: {
      styleOverrides: {
        root: {
          padding: 0,
          marginTop: defaultTheme.spacing(1),
          marginBottom: defaultTheme.spacing(1),
        },
      },
    },
    MuiTypography: {
      styleOverrides: {
        root: {
          '& ul': {
            margin: 0,
            paddingLeft: defaultTheme.spacing(3),
          },
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          [defaultTheme.breakpoints.down('sm')]: {
            padding: defaultTheme.spacing(1),
            '&:last-child': {
              paddingBottom: defaultTheme.spacing(1),
            },
          },
          [defaultTheme.breakpoints.up('sm')]: {
            '&:last-child': {
              paddingBottom: defaultTheme.spacing(2),
            },
          },
        },
      },
    },
    MuiPopper: {
      styleOverrides: {
        root: {
          '&:has(> div[style*="opacity: 0"])': {
            pointerEvents: 'none',
          },
        },
      },
    },
    MuiModal: {
      styleOverrides: {
        root: {
          '&:has(> div[style*="opacity: 0"])': {
            pointerEvents: 'none',
          },
        },
      },
    },
  },
})

// ---------------------------------------------------------------------------
// Liquid Glass (light white-blue) theme variant.
// Design direction (James): glass is light/subtle -- the priority is every
// content area living in a rounded box with a pale white-blue background and
// a clear border, instead of borderless square areas. High background
// opacity for readability, navy text, pill buttons/tabs, Chrome-158-style
// grouped rounded menus and Chrome Settings-style separated group cards.
// Classic dark theme above remains available via the theme setting.
// ---------------------------------------------------------------------------
const glassBase = createTheme({ palette: { mode: 'light', tonalOffset: 0.1 } })
const aug = (main: string, contrastText = '#ffffff') =>
  glassBase.palette.augmentColor({
    color: { main, light: main, dark: main, contrastText },
  })
export const glassTheme = createTheme({
  palette: {
    mode: 'light',
    primary: aug('#0b6bcb'),
    secondary: aug('#4f7191'),
    success: aug('#1e7d32'),
    warning: aug('#9a5b00'),
    error: aug('#c62828'),
    info: aug('#0277bd'),
    background: { default: '#e8f3fe', paper: 'rgba(255,255,255,0.88)' },
    text: {
      primary: '#102a43',
      secondary: '#3d5a73',
      disabled: 'rgba(16,42,67,0.45)',
    },
    divider: 'rgba(11,60,110,0.16)',
    contentNormal: aug('rgba(255,255,255,0.82)', '#102a43'),
    contentDark: aug('rgba(226,239,253,0.92)', '#102a43'),
    contentLight: aug('rgba(247,251,255,0.94)', '#102a43'),
    white: theme.palette.white,
    red: theme.palette.red,
    discord: theme.palette.discord,
    patreon: theme.palette.patreon,
    twitch: theme.palette.twitch,
    twitter: theme.palette.twitter,
    paypal: theme.palette.paypal,
    keqing: aug('#7a6a96'),
    brand500: aug('#0b6bcb'),
    neutral100: aug('#0a2a4a'),
    neutral200: aug('#274b6d'),
    neutral300: aug('#4a6b8a'),
    neutral400: aug('#7d9bb5'),
    neutral500: aug('#b9d4ec'),
    neutral600: aug('#d3e6f8'),
    neutral700: aug('#cfe6fc', '#102a43'),
    neutral800: aug('#dbeafe', '#102a43'),
    neutral900: aug('rgba(255,255,255,0.88)', '#102a43'),
    roll1: aug('#5f6b73'),
    roll2: aug('#2e7d4f'),
    roll3: aug('#1b8a3c'),
    roll4: aug('#00897b'),
    roll5: aug('#0277bd'),
    roll6: aug('#8e24aa'),
    rarity1: theme.palette.rarity1,
    rarity2: theme.palette.rarity2,
    rarity3: theme.palette.rarity3,
    rarity4: theme.palette.rarity4,
    rarity5: theme.palette.rarity5,
  },
  shape: { borderRadius: 16 },
  typography: { button: { textTransform: 'none', fontWeight: 600 } },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background:
            'linear-gradient(160deg, #f4faff 0%, #e2f0fe 45%, #cfe7fd 100%)',
          backgroundAttachment: 'fixed',
          color: '#102a43',
        },
        a: { color: '#0b5cad' },
        '*:focus-visible': {
          outline: '3px solid rgba(11,107,203,0.55)',
          outlineOffset: 2,
        },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            transitionDuration: '0.01ms !important',
          },
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderRadius: 20,
          border: '1px solid rgba(11,60,110,0.14)',
          boxShadow: '0 8px 28px rgba(31,90,160,0.10)',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 24,
          border: '1px solid rgba(11,60,110,0.14)',
          boxShadow: '0 8px 28px rgba(31,90,160,0.10)',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backdropFilter: 'blur(14px) saturate(1.2)',
          borderBottom: '1px solid rgba(11,60,110,0.14)',
          boxShadow: '0 6px 24px rgba(31,90,160,0.10)',
          color: '#102a43',
        },
      },
    },
    MuiButton: {
      defaultProps: { variant: 'contained' },
      styleOverrides: {
        root: { borderRadius: 999, minHeight: 40, paddingInline: 18 },
      },
    },
    MuiButtonGroup: {
      defaultProps: { variant: 'contained' },
      styleOverrides: {
        root: { borderRadius: 999, overflow: 'hidden' },
        grouped: { minHeight: 40 },
      },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 999 } } },
    MuiTab: {
      styleOverrides: {
        root: { borderRadius: 999, margin: 4, minHeight: 44 },
      },
    },
    MuiTabs: {
      styleOverrides: { indicator: { display: 'none' } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          backgroundColor: 'rgba(255,255,255,0.85)',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(11,60,110,0.28)',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 28,
          backgroundColor: 'rgba(250,253,255,0.96)',
          border: '1px solid rgba(11,60,110,0.16)',
          boxShadow: '0 24px 64px rgba(31,90,160,0.22)',
          backdropFilter: 'blur(16px) saturate(1.2)',
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          backgroundColor: 'rgba(250,253,255,0.97)',
          border: '1px solid rgba(11,60,110,0.16)',
          boxShadow: '0 18px 48px rgba(31,90,160,0.20)',
          padding: 6,
        },
        list: { padding: 0 },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { borderRadius: 14, minHeight: 44, marginBlock: 2 },
      },
    },
    MuiPopover: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          backgroundColor: 'rgba(250,253,255,0.97)',
          border: '1px solid rgba(11,60,110,0.16)',
          boxShadow: '0 18px 48px rgba(31,90,160,0.20)',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: '#102a43',
          color: '#ffffff',
          borderRadius: 12,
          fontSize: 13,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottomColor: 'rgba(11,60,110,0.14)' },
      },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: 'rgba(11,60,110,0.14)' } },
    },
    MuiSwitch: {
      styleOverrides: {
        switchBase: { '&.Mui-checked': { color: '#0b6bcb' } },
        track: { borderRadius: 999 },
      },
    },
    MuiList: {
      styleOverrides: {
        root: {
          padding: 0,
          marginTop: glassBase.spacing(1),
          marginBottom: glassBase.spacing(1),
        },
      },
    },
    MuiCardContent: theme.components?.MuiCardContent,
    MuiTypography: theme.components?.MuiTypography,
    MuiPopper: theme.components?.MuiPopper,
    MuiModal: theme.components?.MuiModal,
  },
})
