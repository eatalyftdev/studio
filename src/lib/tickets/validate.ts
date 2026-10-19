/**
 * Ticket validation decision (ITEM 1). PURE — no Firestore imports, unit-tested.
 *
 * The QR carries only an opaque signed token; this function turns the looked-up
 * ticket plus the scanner's context into a single verdict. Personal data (name,
 * seat) is returned ONLY on success, so a rejected scan never leaks PII to a
 * wrong-agency / wrong-station / non-authorized scanner.
 *
 * Order matters: scope first (who are you, do you own this agency/station/trip),
 * then ticket state (already boarded → duplicate boarding, unpaid, cancelled).
 */
export type ValidationCode =
  | 'VALID'
  | 'WRONG_AGENCY'
  | 'WRONG_STATION'
  | 'WRONG_TRIP'
  | 'ALREADY_BOARDED'
  | 'UNPAID'
  | 'CANCELLED';

export interface ScannerContext {
  /** 'all' for platform admins, otherwise the agency ids the scanner belongs to. */
  agencyIds: string[] | 'all';
  stationId: string | null;
  role: string;
  /** The departure being boarded; when present the ticket must match it. */
  expectedTripId?: string | null;
}

export interface TicketRecord {
  id: string;
  agencyId?: string | null;
  stationId?: string | null;
  tripId?: string | null;
  paymentStatus?: string | null;
  status?: string | null;
  bookingStatus?: string | null;
  checkedIn?: boolean;
  customerName?: string | null;
  seatNumber?: string | null;
  from?: string | null;
  to?: string | null;
}

/** Passenger fields exposed to the authorized scanner only. */
export interface PassengerView {
  name: string | null;
  seat: string | null;
  origin: string | null;
  destination: string | null;
}

export interface ValidationAccepted {
  ok: true;
  code: 'VALID';
  passenger: PassengerView;
}

export interface ValidationRejected {
  ok: false;
  status: number;
  code: Exclude<ValidationCode, 'VALID'>;
  message: string;
}

export type ValidationDecision = ValidationAccepted | ValidationRejected;

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function paidStatus(paymentStatus: string | null | undefined): boolean {
  const s = String(paymentStatus || '').toLowerCase();
  return s === '' || s === 'paid' || s === 'confirmed';
}

function cancelledStatus(ticket: TicketRecord): boolean {
  const s = String(ticket.status || ticket.bookingStatus || '').toLowerCase();
  return s === 'cancelled' || s === 'refunded' || s === 'canceled';
}

/** Decide whether a scanned ticket may board. `ticket` must already exist. */
export function decideTicketValidation(
  ticket: TicketRecord,
  ctx: ScannerContext,
): ValidationDecision {
  // 1) Agency scope — an admin covers all; everyone else only their agency.
  const ticketAgency = str(ticket.agencyId);
  if (
    ticketAgency &&
    ctx.agencyIds !== 'all' &&
    !ctx.agencyIds.includes(ticketAgency)
  ) {
    return {
      ok: false,
      status: 403,
      code: 'WRONG_AGENCY',
      message: 'This ticket belongs to another agency.',
    };
  }

  // 2) Station lock — only enforced when both sides declare a station.
  const ticketStation = str(ticket.stationId);
  const scannerStation = str(ctx.stationId);
  if (ticketStation && scannerStation && ticketStation !== scannerStation) {
    return {
      ok: false,
      status: 403,
      code: 'WRONG_STATION',
      message: 'Wrong station. This ticket was issued for a different station.',
    };
  }

  // 3) Departure match — the ticket must belong to the trip being boarded.
  const expectedTrip = str(ctx.expectedTripId);
  const ticketTrip = str(ticket.tripId);
  if (expectedTrip && ticketTrip && expectedTrip !== ticketTrip) {
    return {
      ok: false,
      status: 400,
      code: 'WRONG_TRIP',
      message: 'Wrong trip. This ticket was issued for a different departure.',
    };
  }

  // 4) Duplicate boarding — a ticket already checked in cannot board again.
  if (ticket.checkedIn === true) {
    return { ok: false, status: 409, code: 'ALREADY_BOARDED', message: 'Already used.' };
  }

  // 5) Payment.
  if (!paidStatus(ticket.paymentStatus)) {
    return {
      ok: false,
      status: 402,
      code: 'UNPAID',
      message: 'Payment not confirmed for this ticket.',
    };
  }

  // 6) Cancelled / refunded.
  if (cancelledStatus(ticket)) {
    return { ok: false, status: 400, code: 'CANCELLED', message: 'Ticket is no longer valid. Entry denied.' };
  }

  return {
    ok: true,
    code: 'VALID',
    passenger: {
      name: str(ticket.customerName),
      seat: str(ticket.seatNumber),
      origin: str(ticket.from),
      destination: str(ticket.to),
    },
  };
}
