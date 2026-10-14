/**
 * Money formatting — XAF is a 0-decimal currency (see ARCHITECTURE.md §11).
 * Every display path floors to whole units; money-moving logic never uses
 * floats. UI code formats via these helpers, never ad-hoc toFixed/toLocale.
 */

/** Whole-XAF display string, e.g. 12345.67 → "12,345 XAF". */
export function formatXafWhole(minor: number | null | undefined): string {
  const v = Math.floor(Number(minor) || 0);
  return `${v.toLocaleString('en-US')} XAF`;
}

/** Coerce any input to whole-XAF minor units (integer). */
export function toWholeXaf(minor: number | null | undefined): number {
  return Math.floor(Number(minor) || 0);
}
