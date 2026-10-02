/**
 * EataLyft Bus — pure helpers (no Firestore/Supabase imports; unit-tested).
 *
 * parseQrPayload: ticket QR comes in two shapes —
 *   v2 (structured JSON): { bookingId, agencyId, stationId, tripId, ... }
 *   v1 (legacy): the raw ticket id as a bare string.
 */
export interface ParsedQr {
  ticketId: string;
  agencyId: string | null;
  stationId: string | null;
  tripId: string | null;
}

export class QrParseError extends Error {
  readonly code = 'INVALID_QR' as const;
  constructor(message = 'Unrecognised ticket code.') {
    super(message);
    this.name = 'QrParseError';
  }
}

export function parseQrPayload(input: {
  ticketId?: string | null;
  qrPayload?: string | null;
}): ParsedQr {
  const rawTicket = (input.ticketId || '').trim();
  const rawQr = (input.qrPayload || '').trim();
  if (!rawTicket && !rawQr) throw new QrParseError('ticketId or qrPayload is required.');

  if (rawQr) {
    try {
      const parsed = JSON.parse(rawQr) as Record<string, unknown>;
      const bookingId = typeof parsed.bookingId === 'string' ? parsed.bookingId.trim() : '';
      if (bookingId) {
        const str = (v: unknown): string | null =>
          typeof v === 'string' && v.trim() ? v.trim() : null;
        return {
          ticketId: bookingId,
          agencyId: str(parsed.agencyId),
          stationId: str(parsed.stationId),
          tripId: str(parsed.tripId),
        };
      }
      // JSON without bookingId is not a ticket code.
      throw new QrParseError('QR payload has no bookingId.');
    } catch (err) {
      if (err instanceof QrParseError) throw err;
      // v1 legacy: the whole payload is the raw ticket id.
      if (rawQr) {
        return { ticketId: rawQr, agencyId: null, stationId: null, tripId: null };
      }
    }
  }
  if (!rawTicket) throw new QrParseError('ticketId or qrPayload is required.');
  return { ticketId: rawTicket, agencyId: null, stationId: null, tripId: null };
}

/** Reconciliation flag for one seller-day aggregate. */
export type ReconFlag = 'ok' | 'unboarded' | 'cash_mismatch';
/**
 * Flag a seller-day: every paid ticket should board, and collected cash
 * should cover gross sales (tolerance = rounding, default 1 XAF).
 */
export function reconciliationFlag(input: {
  ticketsSold: number;
  ticketsBoarded: number;
  grossSalesMinor: number;
  cashCollectedMinor?: number | null;
  toleranceMinor?: number;
}): ReconFlag {
  const tol = input.toleranceMinor ?? 1;
  if (input.ticketsBoarded < input.ticketsSold) return 'unboarded';
  if (
    input.cashCollectedMinor !== null &&
    input.cashCollectedMinor !== undefined &&
    Math.abs(input.cashCollectedMinor - input.grossSalesMinor) > tol
  ) {
    return 'cash_mismatch';
  }
  return 'ok';
}

// ── Seller normalization ─────────────────────────────────────────────────────
// Two write paths exist: bus/book-trip (bookedBy/subAgentId/totalCharge) and
// station/book-seat (agentId/agencyManagerId/amount). Normalize so reports and
// reconciliation treat both uniformly.

export interface NormalizedTicket {
  sellerId: string | null;
  sellerName: string | null;
  amountMinor: number;
  paid: boolean;
  boarded: boolean;
  channel: 'wallet' | 'cash' | 'momo' | 'other';
  tripId: string | null;
  stationId: string | null;
  cancelled: boolean;
}

/** Normalize one raw `bus`-collection doc into report fields. Pure. */
export function normalizeTicket(d: Record<string, unknown>): NormalizedTicket {
  const str = (v: unknown): string | null =>
    typeof v === 'string' && v ? v : null;
  const sellerId =
    str(d.subAgentId) || str(d.agentId) || str(d.bookedBy) || null;
  const sellerName = str(d.subAgentName) || null;
  const amountMinor = Math.round(
    Number(d.totalCharge ?? d.amount ?? d.price ?? 0) || 0
  );
  const payStatus = String(d.paymentStatus || '').toLowerCase();
  const paid = payStatus === 'paid' || payStatus === 'confirmed';
  const status = String(d.status || d.bookingStatus || '').toLowerCase();
  const cancelled = status === 'cancelled' || status === 'refunded';
  const method = String(d.paymentMethod || '').toLowerCase();
  const channel: NormalizedTicket['channel'] =
    method === 'wallet' ? 'wallet'
    : method === 'momopay' || method === 'momo' || method === 'mtn' || method === 'orange' ? 'momo'
    : d.bookedByAgent === true || str(d.agentId) ? 'cash'
    : 'other';
  return {
    sellerId,
    sellerName,
    amountMinor,
    paid,
    boarded: d.checkedIn === true,
    channel,
    tripId: str(d.tripId),
    stationId: str(d.stationId),
    cancelled,
  };
}
