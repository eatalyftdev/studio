/**
 * @eatalyft/ui tokens — SAME values as web `el-*` (globals.css).
 * NativeWind maps these names; raw StyleSheet users import the consts.
 * Brand red #DC2626 (light) / #EF4444 (dark). Poppins. 4px spacing base.
 */
export const tokens = {
  brand: { DEFAULT: '#DC2626', dark: '#EF4444', hover: '#B91C1C', fg: '#FFFFFF' },
  bg: { light: '#FFFFFF', dark: '#09090B' },
  surface: { light: '#FAFAFA', dark: '#131316' },
  elevated: { light: '#FFFFFF', dark: '#1B1B1F' },
  border: { light: '#E4E4E7', dark: '#27272A' },
  text: { light: '#0A0A0A', dark: '#FAFAFA' },
  muted: { light: '#52525B', dark: '#A1A1AA' },
  success: { light: '#15803D', dark: '#22C55E' },
  warning: { light: '#B45309', dark: '#F59E0B' },
  error: { light: '#DC2626', dark: '#EF4444' },
  info: { light: '#1D4ED8', dark: '#3B82F6' },
  radius: { card: 12, pill: 999 },
  spacing: 4,
  font: 'Poppins',
} as const;

export type ThemeMode = 'light' | 'dark' | 'system';

/** Resolve a themed token pair for the current color scheme. */
export function themed<T>(mode: 'light' | 'dark', pair: { light: T; dark: T }): T {
  return mode === 'dark' ? pair.dark : pair.light;
}
