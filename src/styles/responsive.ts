export const breakpoints = {
  xs: 320,
  sm: 480,
  md: 768,
  lg: 1024,
  xl: 1280,
  xxl: 1536,
} as const;

export type Breakpoint = keyof typeof breakpoints;

export const mediaQuery = {
  xs:  `@media (min-width: ${breakpoints.xs}px)`,
  sm:  `@media (min-width: ${breakpoints.sm}px)`,
  md:  `@media (min-width: ${breakpoints.md}px)`,
  lg:  `@media (min-width: ${breakpoints.lg}px)`,
  xl:  `@media (min-width: ${breakpoints.xl}px)`,
  xxl: `@media (min-width: ${breakpoints.xxl}px)`,
} as const;

export const spacing = {
  1: '8px',
  2: '16px',
  3: '24px',
  4: '32px',
  5: '40px',
  6: '48px',
  8: '64px',
  10: '80px',
  12: '96px',
} as const;
