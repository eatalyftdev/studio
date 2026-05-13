/**
 * @fileOverview Branded public-ID prefix registry for EataLyft.
 * Internal Firestore IDs remain unchanged — these are user-facing tracking codes
 * surfaced on receipts, support tickets, admin dashboards, etc.
 *
 * Format: {PREFIX}-{YEAR}-CM-{NNNNNN}
 * Example: ERIDE-2026-CM-000123
 *
 * Country segment is fixed to "CM" (Cameroon) for now; can be parameterised later.
 */

export const PUBLIC_ID_PREFIXES = {
  // Mission / transactional
  ride:           'ERIDE',
  parcel:         'EPARC',
  food_order:     'EATZ',
  handyman_job:   'EHJB',
  nanny_job:      'ENJB',
  bus_ticket:     'EBUS',
  hotel_booking:  'EHTB',
  payment_request:'EPAY',
  transaction:    'ETXN',

  // Identities
  user:       'EUSR',
  driver:     'EDRV',
  agent:      'EAGT',
  handyman:   'EHND',
  nanny:      'ENNY',
  vendor:     'EVND',
  hotel:      'EHTL',
  agency:     'EAGY',
  influencer: 'EINF',
  admin:      'EADM',
  station:    'ESTN',
  creator:    'ECRT',

  // Wallet / system
  wallet:     'EWAL',
} as const;

export type PublicIdEntity = keyof typeof PUBLIC_ID_PREFIXES;

export const COUNTRY_CODE = 'CM';

/**
 * Format a public ID from prefix, year, and numeric counter.
 * Example: formatPublicId('ERIDE', 2026, 123) => 'ERIDE-2026-CM-000123'
 */
export function formatPublicId(prefix: string, year: number, counter: number): string {
  return `${prefix}-${year}-${COUNTRY_CODE}-${String(counter).padStart(6, '0')}`;
}

/**
 * Resolve the prefix for an entity. Returns null if unknown.
 */
export function prefixFor(entity: PublicIdEntity): string {
  return PUBLIC_ID_PREFIXES[entity];
}

/**
 * Counter document path for an entity in a given year.
 * Stored under: counters/{PREFIX}_{YEAR}
 */
export function counterDocPath(entity: PublicIdEntity, year: number): { collection: string; docId: string } {
  return { collection: 'counters', docId: `${PUBLIC_ID_PREFIXES[entity]}_${year}` };
}
