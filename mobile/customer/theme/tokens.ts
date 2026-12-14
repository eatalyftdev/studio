/**
 * EataLyft - Stitch Design Tokens (Exact Match to Google Stitch Fintech Super App UI)
 * Source: design/stitch_fintech_super_app_ui/+/code.html Tailwind configs
 * All colors, spacing, radii, typography, transitions match Stitch 100%
 */

export const EataTokens = {
  // Color System (Exact Stitch Material 3 Palette)
  colors: {
    // Light Mode Palette
    light: {
      // Primary (Teal)
      primary: '#005C55',
      onPrimary: '#FFFFFF',
      primaryContainer: '#0F766E',
      onPrimaryContainer: '#A3FAEF',

      // Secondary (Teal-Green)
      secondary: '#466460',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#C5E6E1',
      onSecondaryContainer: '#4A6864',

      // Tertiary (Terracotta/Amber)
      tertiary: '#913200',
      onTertiary: '#FFFFFF',
      tertiaryContainer: '#B94200',
      onTertiaryContainer: '#FFE5DC',

      // Error (Red)
      error: '#BA1A1A',
      onError: '#FFFFFF',
      errorContainer: '#FFDAD6',
      onErrorContainer: '#93000A',

      // Success (Green)
      success: '#15803D',
      onSuccess: '#FFFFFF',
      successContainer: '#DCFCE7',
      onSuccessContainer: '#14532D',

      // Warning (Amber)
      warning: '#B45309',
      onWarning: '#FFFFFF',
      warningContainer: '#FEF3C7',
      onWarningContainer: '#78350F',

      // Background & Surface (Light)
      background: '#F7FAF8',
      onBackground: '#181C1C',
      surface: '#F7FAF8',
      surfaceDim: '#D7DBD9',
      surfaceBright: '#F7FAF8',
      surfaceContainerLowest: '#FFFFFF',
      surfaceContainerLow: '#F1F4F3',
      surfaceContainer: '#EBEFED',
      surfaceContainerHigh: '#E5E9E7',
      surfaceContainerHighest: '#E0E3E1',
      onSurface: '#181C1C',
      surfaceVariant: '#D9E5E2',
      onSurfaceVariant: '#3E4947',
      outline: '#6E7977',
      outlineVariant: '#BDC9C6',
      inverseSurface: '#2D3130',
      inverseOnSurface: '#EEF1F0',
      inversePrimary: '#80D5CB',
    },

    // Dark Mode Palette
    dark: {
      // Primary (Mint)
      primary: '#80D5CB',
      onPrimary: '#003733',
      primaryContainer: '#0F766E',
      onPrimaryContainer: '#A3FAEF',

      // Secondary (Muted Teal)
      secondary: '#ACCDC8',
      onSecondary: '#173532',
      secondaryContainer: '#304E4B',
      onSecondaryContainer: '#9EBFBA',

      // Tertiary (Amber/Orange)
      tertiary: '#FFB599',
      onTertiary: '#5A1C00',
      tertiaryContainer: '#B94200',
      onTertiaryContainer: '#FFE5DC',

      // Error (Red)
      error: '#FFB4AB',
      onError: '#690005',
      errorContainer: '#93000A',
      onErrorContainer: '#FFDAD6',

      // Success (Green)
      success: '#15803D',
      onSuccess: '#FFFFFF',
      successContainer: '#DCFCE7',
      onSuccessContainer: '#14532D',

      // Warning (Amber)
      warning: '#B45309',
      onWarning: '#FFFFFF',
      warningContainer: '#FEF3C7',
      onWarningContainer: '#78350F',

      // Background & Surface (Dark)
      background: '#101414',
      onBackground: '#E0E3E1',
      surface: '#101414',
      surfaceDim: '#101414',
      surfaceBright: '#363A39',
      surfaceContainerLowest: '#0B0F0E',
      surfaceContainerLow: '#181C1C',
      surfaceContainer: '#1C2020',
      surfaceContainerHigh: '#262B2A',
      surfaceContainerHighest: '#313635',
      onSurface: '#E0E3E1',
      surfaceVariant: '#3E4947',
      onSurfaceVariant: '#BDC9C6',
      outline: '#889391',
      outlineVariant: '#3E4947',
      inverseSurface: '#E0E3E1',
      inverseOnSurface: '#2D3130',
      inversePrimary: '#006A63',
    },

    // Semantic Aliases (for backward compatibility)
    primary: '#0F766E',
    primaryDark: '#005C55',
    primaryLight: '#80D5CB',
    primaryGlow: '#A3FAEF',
    primaryMuted: 'rgba(15, 118, 110, 0.16)',
    primarySoft: 'rgba(15, 118, 110, 0.16)',
    primaryBorder: 'rgba(128, 213, 203, 0.32)',

    accent: '#B94200',
    accentSoft: '#FFE5DC',

    bg: '#101414',
    background: '#101414',
    surface: '#1C2020',
    surfaceElevated: '#262B2A',
    surfaceInput: '#1C2020',
    lightBg: '#F7FAF8',
    lightCanvas: '#F7FAF8',
    lightSurface: '#FFFFFF',
    border: '#3E4947',
    borderLight: '#E0E3E1',
    borderSubtle: 'rgba(141, 147, 145, 0.14)',

    white: '#FFFFFF',
    textPrimary: '#E0E3E1',
    textSecondary: '#BDC9C6',
    textMuted: '#889391',
    textDark: '#101414',

    success: '#15803D',
    successSoft: 'rgba(21, 128, 61, 0.16)',
    warning: '#B45309',
    error: '#BA1A1A',
    errorSoft: '#FFDAD6',
    info: '#80D5CB',
  },

  spacing: {
    gutterXs: 4,
    gutterSm: 8,
    gutterMd: 12,
    gutterLg: 16,
    gutterXl: 24,
    section: 24,
    pageMargin: 16,
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },

  radius: {
    sm: 8,
    DEFAULT: 12,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
    pill: 9999,
  },

  radii: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    pill: 9999,
  },

  typography: {
    fontFamily: {
      display: '"Red Hat Display", sans-serif',
      headline: '"Red Hat Display", sans-serif',
      title: '"Red Hat Display", sans-serif',
      body: '"Radio Canada Big", sans-serif',
      label: '"Radio Canada Big", sans-serif',
      mono: '"Red Hat Mono", monospace',
    },
    fontSize: {
      displayLg: { size: 40, lineHeight: 46, letterSpacing: -0.5, weight: '700' },
      displayLgMobile: { size: 32, lineHeight: 38, letterSpacing: -0.4, weight: '700' },
      headlineLg: { size: 28, lineHeight: 34, letterSpacing: -0.25, weight: '700' },
      headlineLgMobile: { size: 24, lineHeight: 30, letterSpacing: -0.2, weight: '700' },
      headlineMd: { size: 20, lineHeight: 26, letterSpacing: -0.1, weight: '700' },
      titleMd: { size: 16, lineHeight: 22, letterSpacing: 0, weight: '600' },
      bodyMd: { size: 14, lineHeight: 20, letterSpacing: 0, weight: '400' },
      bodySm: { size: 12, lineHeight: 16, letterSpacing: 0.1, weight: '400' },
      labelLg: { size: 14, lineHeight: 20, letterSpacing: 0.1, weight: '600' },
      labelSm: { size: 11, lineHeight: 14, letterSpacing: 0.3, weight: '600' },
      monoMd: { size: 15, lineHeight: 20, letterSpacing: 0, weight: '600' },
    },
  },

  motion: {
    duration: {
      stateChange: 100,
      surfaceEnter: 220,
      surfaceExit: 150,
    },
    delay: {
      stateChange: 0,
      surfaceEnter: 0,
      surfaceExit: 0,
    },
    easing: {
      stateChange: 'ease-out',
      surfaceEnter: 'cubic-bezier(0.2, 0, 0, 1)',
      surfaceExit: 'cubic-bezier(0.3, 0, 1, 1)',
    },
  },

  breakpoints: {
    mobile: 390,
    tablet: 768,
    desktop: 1024,
  },

  zIndex: {
    base: 0,
    header: 10,
    modal: 100,
    toast: 200,
    tooltip: 300,
  },

  shadows: {
    sm: '0 1px 2px rgba(0,0,0,0.3)',
    md: '0 4px 8px rgba(0,0,0,0.3)',
    lg: '0 8px 16px rgba(0,0,0,0.4)',
    xl: '0 16px 24px rgba(0,0,0,0.4)',
    card: '0 2px 8px rgba(0,0,0,0.2)',
    cardHover: '0 8px 16px rgba(0,0,0,0.3)',
  },

  components: {
    button: {
      height: 48,
      borderRadius: 9999,
      paddingHorizontal: 24,
      fontSize: 14,
      fontWeight: '600',
      letterSpacing: 0.3,
    },
    input: {
      height: 56,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 16,
      fontSize: 14,
      borderWidth: 1,
      focusRingWidth: 1,
    },
    card: {
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
    },
    bottomNav: {
      height: 70,
      itemSize: 42,
      iconSize: 24,
    },
  },
} as const;

export type ColorMode = 'light' | 'dark';

export function getColor(mode: ColorMode, path: string): string {
  const tokens = mode === 'light' ? EataTokens.colors.light : EataTokens.colors.dark;
  const keys = path.split('.');
  let current: any = tokens;
  for (const key of keys) {
    current = current[key];
    if (current === undefined) return '';
  }
  return current;
}

export function getSpacing(key: keyof typeof EataTokens.spacing): number {
  return EataTokens.spacing[key as keyof typeof EataTokens.spacing];
}

export function getRadius(key: keyof typeof EataTokens.radius): number {
  return EataTokens.radius[key as keyof typeof EataTokens.radius];
}

export function getTypography(key: keyof typeof EataTokens.typography.fontSize): typeof EataTokens.typography.fontSize[keyof typeof EataTokens.typography.fontSize] {
  return EataTokens.typography.fontSize[key as keyof typeof EataTokens.typography.fontSize];
}

export function getMotion(key: keyof typeof EataTokens.motion.duration): number {
  return EataTokens.motion.duration[key as keyof typeof EataTokens.motion.duration];
}