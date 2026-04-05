/**
 * @fileoverview Layout Engine — Pure, SSR-safe utility functions for the
 * EataLyft intelligent layout monitoring system.
 *
 * No React / DOM imports here so these can be called safely during SSR.
 */

export const BREAKPOINTS = {
  xs:  0,
  sm:  480,
  md:  768,
  lg:  1024,
  xl:  1280,
  '2xl': 1536,
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;
export type Spacing   = 'compact' | 'normal' | 'comfortable';
export type Stacking  = 'vertical' | 'horizontal';
export type Density   = 'dense' | 'normal' | 'spacious';

export interface LayoutState {
  width:  number;
  height: number;

  breakpoint: Breakpoint;

  isXs: boolean;
  isSm: boolean;
  isMd: boolean;
  isLg: boolean;
  isXl: boolean;
  is2xl: boolean;

  isMobile:  boolean;
  isTablet:  boolean;
  isDesktop: boolean;

  isOverflowingX: boolean;
  isOverflowingY: boolean;

  /** 0.75 on xs → 1.0 on lg+ */
  scale: number;

  spacing:  Spacing;
  stacking: Stacking;
  density:  Density;

  /**
   * `true` when the measured width is within ±40 px of any breakpoint
   * boundary — useful for triggering re-layout before clipping occurs.
   */
  nearBreakpoint: boolean;
  /** How many px until the next larger breakpoint (or 0 if already at 2xl). */
  pxToNextBreakpoint: number;

  /** Pre-computed Tailwind class tokens components can spread directly. */
  classes: {
    gap:        string;
    padding:    string;
    sectionPy:  string;
    textBase:   string;
    headingSize: string;
    stack:      string;
    gridCols:   string;
    cardRadius:  string;
  };
}

/* ─────────────────────────────────────────────────────────────────────────── */

export function resolveBreakpoint(width: number): Breakpoint {
  if (width >= 1536) return '2xl';
  if (width >= 1280) return 'xl';
  if (width >= 1024) return 'lg';
  if (width >= 768)  return 'md';
  if (width >= 480)  return 'sm';
  return 'xs';
}

function resolveScale(width: number): number {
  if (width >= 1024) return 1;
  if (width >= 768)  return 0.95;
  if (width >= 480)  return 0.9;
  if (width >= 360)  return 0.85;
  return 0.75;
}

function resolveSpacing(width: number): Spacing {
  if (width >= 1024) return 'comfortable';
  if (width >= 640)  return 'normal';
  return 'compact';
}

function isNearAnyBreakpoint(width: number, threshold = 40): boolean {
  return Object.values(BREAKPOINTS).some(bp => bp > 0 && Math.abs(width - bp) <= threshold);
}

function pxToNext(width: number): number {
  const sorted = Object.values(BREAKPOINTS).filter(bp => bp > width);
  return sorted.length > 0 ? Math.min(...sorted) - width : 0;
}

function resolveClasses(width: number, spacing: Spacing, stacking: Stacking): LayoutState['classes'] {
  const isXs     = width < 480;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;

  return {
    gap:       spacing === 'compact'     ? 'gap-3'   : spacing === 'normal' ? 'gap-5'   : 'gap-8',
    padding:   spacing === 'compact'     ? 'p-3 sm:p-4' : spacing === 'normal' ? 'p-4 sm:p-6' : 'p-6 lg:p-8',
    sectionPy: spacing === 'compact'     ? 'py-10'   : spacing === 'normal' ? 'py-16'   : 'py-24',
    textBase:  isXs ? 'text-sm'          : isMobile  ? 'text-base'   : 'text-lg',
    headingSize: isXs
      ? 'text-2xl'
      : isMobile  ? 'text-3xl'
      : isTablet  ? 'text-4xl'
      : 'text-5xl',
    stack:     stacking === 'vertical'   ? 'flex flex-col' : 'flex flex-row',
    gridCols:  isXs
      ? 'grid-cols-1'
      : isMobile  ? 'grid-cols-1'
      : isTablet  ? 'grid-cols-2'
      : 'grid-cols-3',
    cardRadius: isMobile ? 'rounded-2xl' : 'rounded-[2.5rem]',
  };
}

/**
 * Core pure function — compute the full LayoutState for a given
 * (width, height) pair. Optionally accepts the live DOM element to check
 * real overflow values.
 */
export function computeLayoutState(
  width:  number,
  height: number,
  el:     Element | null = null,
): LayoutState {
  const breakpoint = resolveBreakpoint(width);
  const isMobile   = width < 768;
  const isTablet   = width >= 768 && width < 1024;
  const isDesktop  = width >= 1024;
  const spacing    = resolveSpacing(width);
  const stacking: Stacking = isMobile ? 'vertical' : 'horizontal';

  return {
    width,
    height,
    breakpoint,
    isXs:  width < 480,
    isSm:  width >= 480 && width < 768,
    isMd:  width >= 768 && width < 1024,
    isLg:  width >= 1024 && width < 1280,
    isXl:  width >= 1280 && width < 1536,
    is2xl: width >= 1536,
    isMobile,
    isTablet,
    isDesktop,
    isOverflowingX: el ? el.scrollWidth  > el.clientWidth  + 1 : false,
    isOverflowingY: el ? el.scrollHeight > el.clientHeight + 1 : false,
    scale:           resolveScale(width),
    spacing,
    stacking,
    density:         isMobile ? 'dense' : isTablet ? 'normal' : 'spacious',
    nearBreakpoint:  isNearAnyBreakpoint(width),
    pxToNextBreakpoint: pxToNext(width),
    classes: resolveClasses(width, spacing, stacking),
  };
}

/** SSR fallback — assumes a 1280-wide desktop viewport. */
export const SSR_LAYOUT_STATE: LayoutState = computeLayoutState(1280, 800);
