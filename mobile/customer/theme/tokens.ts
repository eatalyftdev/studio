import { Easing } from 'react-native';

export const EataTokens = {
  colors: {
    // Primary Stitch Teal & Mint Accents
    primary: '#0F766E',
    primaryDark: '#115E59',
    primaryLight: '#80D5CB',
    primaryGlow: '#A3FAEF',
    primaryMuted: 'rgba(15, 118, 110, 0.16)',
    primarySoft: 'rgba(15, 118, 110, 0.16)',
    primaryBorder: 'rgba(128, 213, 203, 0.32)',

    // Secondary Warm Terracotta / Coral Accent
    accent: '#B94200',
    accentSoft: '#FFE5DC',

    // Stitch Dark & Neutral Surfaces
    bg: '#101414',
    background: '#101414',
    surface: '#181C1C',
    surfaceElevated: '#2D3130',
    surfaceInput: '#1F2524',
    lightBg: '#F7FAF8',
    lightCanvas: '#F7FAF8',
    lightSurface: '#FFFFFF',
    border: '#3E4947',
    borderLight: '#E0E3E1',
    borderSubtle: 'rgba(189, 201, 198, 0.14)',

    // Typography
    white: '#FFFFFF',
    textPrimary: '#FFFFFF',
    textSecondary: '#BDC9C6',
    textMuted: '#899390',
    textDark: '#101414',

    // Semantic Status
    success: '#10B981',
    successSoft: 'rgba(16, 185, 129, 0.16)',
    warning: '#F59E0B',
    error: '#93000A',
    errorSoft: '#FFDAD6',
    info: '#80D5CB',

    // Material-3 Dark & Light Token Groups (Stitch UI Components)
    dark: {
      primary: '#80D5CB',
      onPrimary: '#003733',
      surface: '#101414',
      surfaceContainer: '#181C1C',
      surfaceContainerHigh: '#2D3130',
      onSurface: '#E0E3E1',
      onSurfaceVariant: '#BDC9C6',
      outline: '#899390',
      outlineVariant: '#3E4947',
      error: '#FFB4AB',
      errorContainer: '#93000A',
      onErrorContainer: '#FFDAD6',
    },
    light: {
      primary: '#0F766E',
      onPrimary: '#FFFFFF',
      surface: '#F7FAF8',
      surfaceContainer: '#FFFFFF',
      onSurface: '#101414',
      onSurfaceVariant: '#3E4947',
      outline: '#6F7977',
      outlineVariant: '#BDC9C6',
      error: '#BA1A1A',
      errorContainer: '#FFDAD6',
      onErrorContainer: '#410002',
    },
  },
  typography: {
    fontFamily: {
      display: 'System',
      body: 'System',
      label: 'System',
    },
  },
  motion: {
    duration: {
      stateChange: 200,
      surfaceEnter: 320,
      modalTransition: 380,
    },
    easing: {
      stateChange: Easing.out(Easing.cubic),
      surfaceEnter: Easing.out(Easing.exp),
    },
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },
  radius: {
    sm: 10,
    md: 16,
    lg: 22,
    xl: 28,
    pill: 999,
  },
  radii: {
    sm: 10,
    md: 16,
    lg: 22,
    xl: 28,
    pill: 999,
  },
} as const;