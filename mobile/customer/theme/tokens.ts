export const EataTokens = {
  colors: {
    // Core Brand (Red, Black, White)
    primary: '#E31E24',
    primaryDark: '#B91C1C',
    primarySoft: 'rgba(227, 30, 36, 0.14)',
    primaryBorder: 'rgba(227, 30, 36, 0.38)',

    // Dark Mode Surfaces (Fintech UI Kit + Dark Gradient Template)
    bg: '#0A0A0A',
    surface: '#141414',
    surfaceElevated: '#1C1C1E',
    surfaceInput: '#18181B',
    border: '#27272A',
    borderLight: '#3F3F46',

    // Light Theme Surfaces
    lightBg: '#FFFFFF',
    lightSurface: '#F8FAFC',
    lightBorder: '#E2E8F0',

    // Typography
    white: '#FFFFFF',
    black: '#0A0A0A',
    textPrimary: '#FFFFFF',
    textSecondary: '#A1A1AA',
    textMuted: '#71717A',

    // Status
    success: '#10B981',
    successSoft: 'rgba(16, 185, 129, 0.14)',
    warning: '#F59E0B',
    warningSoft: 'rgba(245, 158, 11, 0.14)',
    error: '#EF4444',
    errorSoft: 'rgba(239, 68, 68, 0.16)',
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 20,
    xl: 26,
    pill: 999,
  },
  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 22,
    xl: 30,
  },
} as const;