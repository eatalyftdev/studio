export const Colors = {
  // ── Legacy aliases (kept for backward compat with existing screens) ──
  primary: '#DC2626',
  primaryDark: '#991B1B',
  primaryLight: '#FCA5A5',
  black: '#0A0A0A',
  white: '#FFFFFF',
  background: '#0F0F0F',
  surface: '#1A1A1A',
  surfaceLight: '#262626',
  border: '#2D2D2D',
  textPrimary: '#FFFFFF',
  textSecondary: '#A1A1A1',
  textMuted: '#6B6B6B',
  muted: '#A1A1A1',
  card: '#1A1A1A',
  success: '#22C55E',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  gold: '#F59E0B',
  overlay: 'rgba(0,0,0,0.7)',

  // ── Afro-Luxe Fintech palette (Phase 7) ───────────────────────────────────
  // Deep obsidian canvas + ochre gold + terracotta + emerald accents.
  obsidian: '#0A0B0E',
  slate: '#13151B',
  // Primary accents
  ochre: '#E5A93C',       // African Ochre Gold
  terracotta: '#D9532F',  // Savannah Terracotta
  emerald: '#0F9D58',     // Radiant Emerald (positive states)
  // Surface gradients
  glass: 'rgba(255,255,255,0.04)',
  glassBorder: 'rgba(255,255,255,0.08)',
  glassGoldBorder: 'rgba(255,215,0,0.12)',
  // Ambient glow layers
  glowOchre: 'rgba(229,169,60,0.18)',
  glowTerracotta: 'rgba(217,83,47,0.14)',
  glowEmerald: 'rgba(15,157,88,0.16)',
  // Text hierarchy
  textEmphasis: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.72)',
  textFaint: 'rgba(255,255,255,0.42)',
  textDisabled: 'rgba(255,255,255,0.25)',
  // Semantic
  positive: '#0F9D58',
  negative: '#D9532F',
  neutral: '#E5A93C',
};

export const Fonts = {
  regular: { fontFamily: 'System', fontWeight: '400' as const },
  medium: { fontFamily: 'System', fontWeight: '500' as const },
  semibold: { fontFamily: 'System', fontWeight: '600' as const },
  bold: { fontFamily: 'System', fontWeight: '700' as const },
  extrabold: { fontFamily: 'System', fontWeight: '800' as const },
  // Display type for splash / hero headings (Phase 7).
  display: { fontFamily: 'System', fontWeight: '800' as const },
  mono: { fontFamily: 'System', fontFamilyMonospace: 'System', fontWeight: '600' as const },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const Shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  red: {
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  // Phase 7: Afro-Luxe glow shadows (colored, soft).
  glowOchre: {
    shadowColor: '#E5A93C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  glowEmerald: {
    shadowColor: '#0F9D58',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.30,
    shadowRadius: 12,
    elevation: 6,
  },
  glowTerracotta: {
    shadowColor: '#D9532F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.30,
    shadowRadius: 12,
    elevation: 6,
  },
};

// ── Glassmorphism helpers (Phase 7) ─────────────────────────────────────────
// React Native has no native backdrop-filter; we emulate glass with layered
// translucent surfaces + colored ambient glow underneath. On web we also
// expose a CSS helper so the same component tree renders with blur.
export const Glass = {
  card: {
    backgroundColor: Colors.glass,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  cardGold: {
    backgroundColor: Colors.glass,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.glassGoldBorder,
  },
  cardSm: {
    backgroundColor: Colors.glass,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
};

// ── Mesh gradient presets (expo-linear-gradient) ────────────────────────────
// Used behind balance cards and the splash screen for ambient depth.
export const Gradients = {
  obsidian: ['#0A0B0E', '#13151B', '#0A0B0E'] as const,
  ochreGlow: ['rgba(229,169,60,0.18)', 'transparent', 'rgba(217,83,47,0.12)'] as const,
  emeraldGlow: ['rgba(15,157,88,0.16)', 'transparent', 'rgba(229,169,60,0.10)'] as const,
  terracottaGlow: ['rgba(217,83,47,0.14)', 'transparent', 'rgba(229,169,60,0.14)'] as const,
  cardSurface: ['rgba(255,255,255,0.06)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.04)'] as const,
};

// ── Web-only CSS helpers (no-op on native) ──────────────────────────────────
export const WebGlass = {
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};
