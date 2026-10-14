/**
 * EataLyft Payments — server-side fee rule (single source of truth).
 *
 * The 2% protocol fee is computed HERE and in the API routes that import this
 * module. UI code must never hardcode it — it reads fee/total from the
 * server quote (`GET /api/payments/quote`) and the poll endpoint.
 */

const PROTOCOL_FEE_RATE = 0.02;

/** Whole-XAF protocol fee for a net amount (minor units, integer in/out). */
export function protocolFeeFor(amountMinor: number): number {
  const net = Math.max(0, Math.floor(Number(amountMinor) || 0));
  return Math.ceil(net * PROTOCOL_FEE_RATE);
}

/** Total to charge (net + fee), whole XAF. */
export function totalFor(amountMinor: number): number {
  const net = Math.max(0, Math.floor(Number(amountMinor) || 0));
  return net + protocolFeeFor(net);
}
