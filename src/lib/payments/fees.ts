/**
 * Legacy payment-protocol fee compatibility layer.
 *
 * The old hardcoded 2% surcharge is retired. Service pricing now comes from
 * src/lib/pricing/service-pricing.ts and is applied with a service-aware
 * immutable quote. Do not reintroduce a generic payment-method surcharge here.
 */

/** Legacy constant retained for callers; no generic protocol fee is charged. */
export const PROTOCOL_FEE_RATE = 0;

export function protocolFeeFor(amountMinor: number): number {
  void amountMinor;
  return 0;
}

/** Legacy helper now returns the original amount; service-aware fees are separate. */
export function totalFor(amountMinor: number): number {
  return Math.max(0, Math.floor(Number(amountMinor) || 0));
}
