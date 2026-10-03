/**
 * EataLyft Parcels — status machine (pure, unit-tested).
 *
 * FLOW: created > payment_confirmed > awaiting_assignment > assigned
 * > picked_up > in_transit > delivered (OTP/code + optional photo)
 * > settled. Side states: cancelled / failed / returned.
 *
 * Mirrors the DB guard (guard_parcel_transition in 20261007) so violations
 * are caught app-side with clean 422s before Postgres raises.
 */
export type ParcelStatus =
  | 'created'
  | 'payment_confirmed'
  | 'awaiting_assignment'
  | 'assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'settled'
  | 'cancelled'
  | 'failed'
  | 'returned'
  // legacy Firestore/Supabase states (pre-flow rows):
  | 'pending'
  | 'requested';

const TRANSITIONS: Record<string, ParcelStatus[]> = {
  created: ['payment_confirmed', 'cancelled'],
  pending: ['payment_confirmed', 'awaiting_assignment', 'cancelled'],
  requested: ['payment_confirmed', 'awaiting_assignment', 'cancelled'],
  payment_confirmed: ['awaiting_assignment', 'cancelled'],
  awaiting_assignment: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'awaiting_assignment', 'cancelled'],
  picked_up: ['in_transit', 'failed'],
  in_transit: ['delivered', 'failed'],
  delivered: ['settled', 'returned'],
  failed: ['awaiting_assignment', 'cancelled'],
  returned: ['awaiting_assignment', 'cancelled'],
  settled: [],
  cancelled: [],
};

export class ParcelTransitionError extends Error {
  readonly code = 'INVALID_TRANSITION' as const;
  constructor(from: string, to: string) {
    super(`Parcel transition ${from} → ${to} is not allowed.`);
    this.name = 'ParcelTransitionError';
  }
}

/** True when `to` is reachable from `from`. Pure. */
export function canTransition(from: string, to: string): boolean {
  if (from === to) return true;
  return (TRANSITIONS[from] ?? []).includes(to as ParcelStatus);
}

/** Throw ParcelTransitionError unless the move is legal. Pure. */
export function assertTransition(from: string, to: string): void {
  if (!canTransition(from, to)) throw new ParcelTransitionError(from, to);
}

/** Terminal states (no outgoing transitions). */
export function isTerminal(status: string): boolean {
  return status === 'settled' || status === 'cancelled';
}
