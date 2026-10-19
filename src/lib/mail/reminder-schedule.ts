/**
 * Departure-reminder scheduling (ITEM 7). PURE — unit-tested.
 *
 * Vercel Hobby crons run at most once a day, so the daily run targets trips
 * departing in the next 24–36 hours (a 12h band guarantees every trip is hit
 * once by a daily run even with drift). Sending is idempotent per ticket via a
 * stored `reminderSentAt` flag; a failed send never sets the flag, so the next
 * run retries.
 */
export const REMINDER_MIN_HOURS = 24;
export const REMINDER_MAX_HOURS = 36;
const HOUR_MS = 60 * 60 * 1000;

export interface ReminderTicketState {
  status?: string | null;
  bookingStatus?: string | null;
  paymentStatus?: string | null;
  /** Firestore Timestamp, ISO string, or any truthy value once sent. */
  reminderSentAt?: unknown;
}

export type ReminderSkipReason =
  | 'outside-window'
  | 'already-sent'
  | 'cancelled'
  | 'unpaid';

export type ReminderEligibility =
  | { send: true }
  | { send: false; reason: ReminderSkipReason };

/** Inclusive 24h–36h window boundaries for a given run. */
export function reminderWindowMs(nowMs: number): { fromMs: number; toMs: number } {
  return {
    fromMs: nowMs + REMINDER_MIN_HOURS * HOUR_MS,
    toMs: nowMs + REMINDER_MAX_HOURS * HOUR_MS,
  };
}

export function inReminderCronWindow(departureMs: number | null, nowMs: number): boolean {
  if (departureMs == null || !Number.isFinite(departureMs)) return false;
  const { fromMs, toMs } = reminderWindowMs(nowMs);
  return departureMs >= fromMs && departureMs <= toMs;
}

function paidStatus(paymentStatus: string | null | undefined): boolean {
  const s = String(paymentStatus || '').toLowerCase();
  return s === '' || s === 'paid' || s === 'confirmed';
}

function cancelledStatus(t: ReminderTicketState): boolean {
  const s = String(t.status || t.bookingStatus || '').toLowerCase();
  return s === 'cancelled' || s === 'refunded' || s === 'canceled';
}

/** Decide whether one ticket should receive a reminder on this run. */
export function reminderEligibility(
  ticket: ReminderTicketState,
  departureMs: number | null,
  nowMs: number,
): ReminderEligibility {
  if (ticket.reminderSentAt) return { send: false, reason: 'already-sent' };
  if (!inReminderCronWindow(departureMs, nowMs)) return { send: false, reason: 'outside-window' };
  if (cancelledStatus(ticket)) return { send: false, reason: 'cancelled' };
  if (!paidStatus(ticket.paymentStatus)) return { send: false, reason: 'unpaid' };
  return { send: true };
}
