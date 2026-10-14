/**
 * EataLyft Payments — Unified Payment Service Reference Specification.
 *
 * EVERY payment reference (the Firestore `transactions/{trxID}` doc id, the
 * `payment_requests.trxID`, the Notch Pay `reference`, the Supabase
 * `payments.reference`) is generated here so the whole fleet — web, PWA and
 * the four Expo apps — produces one reconcilable format.
 *
 *   EATALYFT-<SERVICE_TYPE>[-<AGENCY_SLUG>][-<BRANCH_SLUG>]-<UNIQUE_ID>
 *
 * Supported service types: RIDE · FOOD · PARCEL · BUS · HOTEL · RENTAL · WALLET
 *
 * Examples:
 *   EATALYFT-BUS-TRANSAMCAM-DOUALA-987654
 *   EATALYFT-FOOD-PIZZAHUT-BONAPRISO-456789
 *   EATALYFT-WALLET-USR123456-1727788800
 *
 * The agency/branch segments are OPTIONAL: legacy/unscoped payments keep the
 * 4-segment shape (`EATALYFT-<TYPE>-<UNIQUE_ID>`) so existing in-flight
 * transactions and webhook reconciliation continue to resolve.
 *
 * This module is PURE (no I/O, no env) so it is unit-testable and safe to
 * import from client, server and edge runtimes.
 */

export const REFERENCE_PREFIX = 'EATALYFT-';

/** Canonical service-type codes (the supported set). */
export const SERVICE_TYPE_CODES = [
  'RIDE',
  'FOOD',
  'PARCEL',
  'BUS',
  'HOTEL',
  'RENTAL',
  'WALLET',
] as const;

export type ServiceTypeCode = (typeof SERVICE_TYPE_CODES)[number];

/**
 * Maps every serviceType spelling used across the platform onto a canonical
 * code. Unknown values fall back to WALLET (never throws — a missing prefix
 * would break webhook reconciliation).
 */
const SERVICE_TYPE_ALIASES: Record<string, ServiceTypeCode> = {
  RIDE: 'RIDE', ride: 'RIDE', rides: 'RIDE', Rides: 'RIDE',
  FOOD: 'FOOD', food: 'FOOD', Food: 'FOOD', grocery: 'FOOD', supermarket: 'FOOD',
  PARCEL: 'PARCEL', parcel: 'PARCEL', Parcel: 'PARCEL',
  logistics: 'PARCEL', Logistics: 'PARCEL',
  BUS: 'BUS', bus: 'BUS', Bus: 'BUS', trip: 'BUS', Trip: 'BUS',
  HOTEL: 'HOTEL', hotel: 'HOTEL', Hotel: 'HOTEL', stays: 'HOTEL', Stays: 'HOTEL',
  RENTAL: 'RENTAL', rental: 'RENTAL', Rental: 'RENTAL',
  rentals: 'RENTAL', Rentals: 'RENTAL', realty: 'RENTAL', property: 'RENTAL',
  WALLET: 'WALLET', wallet: 'WALLET', Wallet: 'WALLET',
  TOPUP: 'WALLET', topup: 'WALLET', 'Top-Up': 'WALLET', TOP_UP: 'WALLET',
  TopUp: 'WALLET', top_up: 'WALLET', credit: 'WALLET', CREDIT: 'WALLET',
  SERVICE: 'WALLET', service: 'WALLET',
  Handyman: 'WALLET', handyman: 'WALLET',
  Nanny: 'WALLET', nanny: 'WALLET',
  subscription: 'WALLET', Subscription: 'WALLET',
};

/** Resolve any serviceType spelling to its canonical reference code. */
export function serviceTypeCode(serviceType: string | null | undefined): ServiceTypeCode {
  const key = String(serviceType ?? '').trim();
  if (!key) return 'WALLET';
  return SERVICE_TYPE_ALIASES[key] ?? (key.toUpperCase() as ServiceTypeCode);
}

/**
 * Normalize a slug for use inside a reference: uppercase, A–Z/0–9 only,
 * collapsed. Returns '' when nothing usable remains (so the segment is
 * omitted entirely rather than producing `EATALYFT-FOOD--123`).
 */
export function referenceSlug(value: string | null | undefined): string {
  const raw = String(value ?? '').trim().toUpperCase();
  return raw.replace(/[^A-Z0-9]/g, '').slice(0, 32);
}

/** Unique id segment (explicit seed, else ms timestamp + random suffix).
 *
 * The seed may contain dashes/underscores (e.g. `USR123456-1727788800`) — the
 * separator used by the reference format is `-`, so the unique id is always
 * the trailing segment(s) and the seed's own dashes are preserved.
 */
export function referenceUniqueId(seed?: string | number | null): string {
  if (seed !== undefined && seed !== null && String(seed).trim()) {
    const cleaned = String(seed)
      .replace(/[^A-Za-z0-9_-]/g, '')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    if (cleaned) return cleaned;
  }
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${Date.now()}${rand}`;
}


export interface PaymentReferenceInput {
  /** Ride | Food | Parcel | Bus | Hotel | Rental | Wallet | Top-Up | … */
  serviceType: string | null | undefined;
  /** Optional agency code/slug (e.g. "transamcam"). */
  agencySlug?: string | null;
  /** Optional branch/station slug (e.g. "douala"). */
  branchSlug?: string | null;
  /** Mission/order id, user id+ts, or any unique id. Auto-generated if absent. */
  uniqueId?: string | number | null;
}

/**
 * Build the canonical EataLyft payment reference.
 *
 *   buildPaymentReference({ serviceType: 'Bus', agencySlug: 'Transamcam', branchSlug: 'Douala', uniqueId: '987654' })
 *     → 'EATALYFT-BUS-TRANSAMCAM-DOUALA-987654'
 *   buildPaymentReference({ serviceType: 'Wallet', uniqueId: `${uid}-${Date.now()}` })
 *     → 'EATALYFT-WALLET-USR123456-1727788800'
 */
export function buildPaymentReference(input: PaymentReferenceInput): string {
  const code = serviceTypeCode(input.serviceType);
  const agency = referenceSlug(input.agencySlug);
  const branch = referenceSlug(input.branchSlug);
  const unique = referenceUniqueId(input.uniqueId);
  const segments = [REFERENCE_PREFIX + code];
  if (agency) segments.push(agency);
  if (branch) segments.push(branch);
  segments.push(unique);
  return segments.join('-');
}

/**
 * Derive the deterministic idempotency seed for ONE payment attempt.
 *
 * The key is client-supplied (`attemptKey`, composed by the client as
 * user + order + attempt number) or derived server-side from the same
 * three parts. The same attempt submitted twice yields the same seed —
 * and therefore the same trxID — so a double tap returns the same
 * transaction. A deliberate new attempt bumps the attempt number and
 * yields a new trxID. Never a timestamp, never per session.
 */
export function deriveAttemptKey(input: {
  uid: string;
  paymentRequestId: string;
  attemptNumber?: number | null;
  attemptKey?: string | number | null;
}): string {
  if (input.attemptKey !== undefined && input.attemptKey !== null && String(input.attemptKey).trim()) {
    return referenceUniqueId(input.attemptKey);
  }
  const n = Math.max(1, Math.floor(Number(input.attemptNumber) || 1));
  const uid = String(input.uid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'anon';
  const order = String(input.paymentRequestId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'order';
  return referenceUniqueId(`${uid}-${order}-${n}`);
}

export interface ParsedPaymentReference {
  /** Full reference as stored. */
  reference: string;
  code: ServiceTypeCode;
  agencySlug: string | null;
  branchSlug: string | null;
  uniqueId: string;
}

/** True when a value looks like one of our references (webhook guard). */
export function isEatalyftReference(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(REFERENCE_PREFIX);
}

/**
 * Best-effort reverse parse.
 *
 * Agency/branch are optional in the format, so segment counts matter:
 *   • WALLET (and other unscoped codes) carry no agency/branch — everything
 *     after the code is the unique id (`EATALYFT-WALLET-<uid>-<ts>`).
 *   • Scoped codes use:  2 segs → no agency; 3 segs → agency; ≥4 → agency+branch.
 *
 * Structural reconciliation does not depend on this helper: webhook resolution
 * only requires the `EATALYFT-` prefix (see `resolveTrxID` / `isEatalyftReference`).
 */
const AGENCY_SCOPED_CODES = new Set<ServiceTypeCode>(['RIDE', 'FOOD', 'PARCEL', 'BUS', 'HOTEL', 'RENTAL']);

export function parsePaymentReference(reference: string): ParsedPaymentReference | null {
  if (!isEatalyftReference(reference)) return null;
  const body = reference.slice(REFERENCE_PREFIX.length);
  const parts = body.split('-').filter(Boolean);
  if (parts.length < 2) return null;

  const code = parts[0].toUpperCase() as ServiceTypeCode;
  const rest = parts.slice(1);

  if (!AGENCY_SCOPED_CODES.has(code)) {
    // Unscoped (WALLET): no agency/branch, the tail is the unique id.
    return { reference, code, agencySlug: null, branchSlug: null, uniqueId: rest.join('-') };
  }

  if (rest.length === 1) {
    return { reference, code, agencySlug: null, branchSlug: null, uniqueId: rest[0] };
  }
  if (rest.length === 2) {
    return { reference, code, agencySlug: rest[0].toUpperCase(), branchSlug: null, uniqueId: rest[1] };
  }
  return {
    reference,
    code,
    agencySlug: rest[0].toUpperCase(),
    branchSlug: rest[1].toUpperCase(),
    uniqueId: rest.slice(2).join('-'),
  };
}
