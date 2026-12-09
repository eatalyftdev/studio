/**
 * @fileOverview EataLyft — Collection Name Registry
 *
 * Legacy role-to-collection map retained for compatibility only.
 * Authentication and authorization now resolve roles from MariaDB.
 */

import type { UserRole } from './types';

// ─── Collection Names ─────────────────────────────────────────────────────────

export const COLLECTIONS = {
  // Customer (riders/end-users stay in `users` for backwards compat)
  USERS:           'users',
  RIDERS:          'riders',

  // Partner / operator role collections (one doc per uid)
  DRIVERS:         'drivers',
  DELIVERY_AGENTS: 'delivery_agents',
  HANDYMEN:        'handymen',
  NANNIES:         'nannies',
  VENDORS:         'vendors',
  HOTEL_MANAGERS:  'hotel_managers',
  AGENCY_MANAGERS: 'agency_managers',
  AGENCIES:        'agencies',
  SUB_AGENTS:      'sub_agents',
  CREATORS:        'creators',
  DISPATCH:        'dispatch',
  ADMINS:          'admins',

  // Financial / session infrastructure
  WALLETS:      'wallets',
  SESSIONS:     'auth_sessions',
  USER_INDEX:   'user_index',
  TRANSACTIONS: 'transactions',
} as const;

// ─── Role → Collection Mapping ────────────────────────────────────────────────

export const ROLE_COLLECTION: Record<UserRole, string> = {
  rider: COLLECTIONS.RIDERS, customer: COLLECTIONS.USERS,
  driver: COLLECTIONS.DRIVERS, delivery_agent: COLLECTIONS.DELIVERY_AGENTS,
  handyman: COLLECTIONS.HANDYMEN, nanny: COLLECTIONS.NANNIES,
  vendor: COLLECTIONS.VENDORS, merchant: COLLECTIONS.VENDORS,
  agency: COLLECTIONS.AGENCIES, agency_manager: COLLECTIONS.AGENCY_MANAGERS,
  sub_agent: COLLECTIONS.SUB_AGENTS, station_agent: COLLECTIONS.SUB_AGENTS,
  creator: COLLECTIONS.CREATORS, partner: 'partners', realtor: 'realtors',
  hotel_manager: COLLECTIONS.HOTEL_MANAGERS, dispatcher: COLLECTIONS.DISPATCH,
  accountant: COLLECTIONS.ADMINS, admin: COLLECTIONS.ADMINS,
  super_admin: COLLECTIONS.ADMINS,
};

/** Return the legacy collection name for compatibility; not an auth source. */
export function collectionForRole(role: UserRole): string {
  return ROLE_COLLECTION[role];
}

/** All valid role strings (for input validation). */
export const VALID_ROLES = new Set<string>(Object.keys(ROLE_COLLECTION));

/** Return true if the string is a valid UserRole. */
export function isValidRole(role: string): role is UserRole {
  return VALID_ROLES.has(role);
}


/** Roles permitted through public email/password signup. Privileged/operator roles are assigned by an administrator. */
export const SELF_ASSIGNABLE_ROLES = new Set<UserRole>([
  'rider', 'driver', 'delivery_agent', 'handyman', 'creator',
]);

export function isSelfAssignableRole(role: string): role is UserRole {
  return isValidRole(role) && SELF_ASSIGNABLE_ROLES.has(role);
}
