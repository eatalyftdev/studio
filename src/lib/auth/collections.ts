/**
 * @fileOverview EataLyft — Collection Name Registry
 *
 * Centralizes Firestore collection names for the new auth architecture.
 * Each role has its own top-level collection — no merging.
 */

import type { UserRole } from './types';

// ─── Collection Names ─────────────────────────────────────────────────────────

export const COLLECTIONS = {
  RIDERS:          'riders',
  DRIVERS:         'drivers',
  DELIVERY_AGENTS: 'delivery_agents',
  HANDYMEN:        'handymen',
  ADMINS:          'admins',

  WALLETS:      'wallets',
  SESSIONS:     'auth_sessions',
  USER_INDEX:   'user_index',
  TRANSACTIONS: 'transactions',
} as const;

// ─── Role → Collection Mapping ────────────────────────────────────────────────

export const ROLE_COLLECTION: Record<UserRole, string> = {
  rider:          COLLECTIONS.RIDERS,
  driver:         COLLECTIONS.DRIVERS,
  delivery_agent: COLLECTIONS.DELIVERY_AGENTS,
  handyman:       COLLECTIONS.HANDYMEN,
  admin:          COLLECTIONS.ADMINS,
};

/** Return the Firestore collection name for a given role. */
export function collectionForRole(role: UserRole): string {
  return ROLE_COLLECTION[role];
}

/** All valid role strings (for input validation). */
export const VALID_ROLES = new Set<string>(Object.keys(ROLE_COLLECTION));

/** Return true if the string is a valid UserRole. */
export function isValidRole(role: string): role is UserRole {
  return VALID_ROLES.has(role);
}
