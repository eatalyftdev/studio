/**
 * @fileOverview EataLyft — Canonical role normalisation (edge-safe).
 *
 * Single source of truth for role strings. Firebase custom claims, the
 * `admins` Firestore docs, the shared `users` index and the seed scripts have
 * historically disagreed (`super_admin` vs `superadmin` vs `superAdmin`,
 * `user` vs `customer`). Every guard canonicalises before comparing so the
 * session cookie, middleware and layout guards can never disagree.
 *
 * Edge-runtime safe: no imports, no Node.js APIs.
 */

/** Canonical admin-family roles — the only roles allowed in `/admin/*`. */
export const ADMIN_ROLES = new Set(['superadmin', 'admin', 'support', 'accountant', 'wallet_operator', 'finance_reviewer']);

/**
 * Staff roles persisted in `admins/{uid}` (never `users/{uid}`).
 * Super admins and operators have no customer profile and no personal
 * wallet; the platform treasury lives in `platform_treasury/main`.
 */
export const STAFF_ROLES = new Set(['superadmin', 'admin', 'wallet_operator', 'finance_reviewer']);

/** Map every known alias to its canonical form. */
const CANONICAL: Record<string, string> = {
  super_admin: 'superadmin',
  superadmin: 'superadmin',
  superAdmin: 'superadmin',
  support: 'support',
  admin: 'admin',
  accountant: 'accountant',
  ledger: 'accountant',
  wallet_operator: 'wallet_operator',
  walletoperator: 'wallet_operator',
  wallet_operator_admin: 'wallet_operator',
  finance_reviewer: 'finance_reviewer',
  financereviewer: 'finance_reviewer',
  finance: 'finance_reviewer',
  dispatch: 'dispatch',
  dispatcher: 'dispatch',
  vendor: 'vendor',
  shop: 'vendor',
  store: 'vendor',
  driver: 'driver',
  agent: 'agent',
  delivery_agent: 'agent',
  creator: 'creator',
  influencer: 'creator',
  handyman: 'handyman',
  nanny: 'nanny',
  maid: 'nanny',
  cleaner: 'nanny',
  hotel: 'hotel',
  hotel_manager: 'hotel',
  agency: 'agency',
  agency_manager: 'agency',
  agency_owner: 'agency',
  bus_operator: 'agency',
  sub_agent: 'sub_agent',
  station: 'sub_agent',
  realtor: 'realtor',
  owner: 'realtor',
  customer: 'customer',
  user: 'customer',
};

export function canonicalRole(role: string | null | undefined): string {
  if (!role) return '';
  const key = String(role).trim();
  return CANONICAL[key] ?? CANONICAL[key.toLowerCase()] ?? key.toLowerCase();
}

export function isAdminRole(role: string | null | undefined): boolean {
  return ADMIN_ROLES.has(canonicalRole(role));
}

/** True for platform staff roles stored in `admins/{uid}` (super_admin/admin/wallet_operator/finance_reviewer). */
export function isStaffRole(role: string | null | undefined): boolean {
  return STAFF_ROLES.has(canonicalRole(role));
}

/** Dev-only trace log — silent in production so secrets never leak. */
export function devAuthLog(step: string, fields: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'production') return;
  try {
    console.log(`[auth:${step}]`, JSON.stringify(fields));
  } catch {
    /* never break auth for logging */
  }
}
