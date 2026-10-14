'use client';

/**
 * @fileOverview EataLyft Horizon — Centralized Logout Utility (Supabase)
 *
 * Single call to `performLogout()` handles:
 *  - Supabase sign-out
 *  - Admin localStorage cache wipe
 *  - WebSocket connection teardown
 *  - BroadcastChannel signal to all open tabs
 *  - History replacement so back-button cannot return to an authenticated page
 *
 * The `auth` parameter is accepted for backward compatibility but is ignored —
 * Supabase is a singleton so no instance reference is needed.
 */

import { signOut as firebaseSignOut } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { destroySocket } from '@/lib/socket';
import { clearSessionCookie } from '@/lib/session-client';
import { PENDING_PAYMENT_KEY } from '@/lib/payments/sheet-state';

export const SESSION_CHANNEL = 'eatalyft-session';

const SESSION_KEYS = [
  'eatalyft_admin_confirmed',
  'eatalyft_admin_perms',
  'eatalyft_admin_role',
  'eatalyft_admin_role_id',
  'eatalyft_logged_in',
  // Pending-payment resume token (ref + attempt key only, no PII) — a new
  // user on this device must never resume someone else's payment.
  PENDING_PAYMENT_KEY,
];

export function clearClientSession(): void {
  if (typeof window === 'undefined') return;
  try { SESSION_KEYS.forEach((k) => localStorage.removeItem(k)); } catch {}
  destroySocket();
}

export function broadcastLogout(loginPath: string): void {
  if (typeof window === 'undefined') return;
  try {
    const ch = new BroadcastChannel(SESSION_CHANNEL);
    ch.postMessage({ type: 'LOGOUT', loginPath });
    ch.close();
  } catch {}
}

export function deriveLoginPath(pathname?: string): string {
  const p = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  const segments = p.split('/').filter(Boolean);
  const role = segments[0];

  const VALID_ROLES = [
    'admin', 'vendor', 'driver', 'agent', 'creator',
    'handyman', 'dispatch', 'ledger', 'user', 'nanny',
    'cleaner', 'hotel', 'agency', 'station',
  ];

  if (role && VALID_ROLES.includes(role)) return `/${role}/login`;
  return '/user/login';
}

/**
 * Main logout — the only call-site needed across the app.
 *
 * @param _auth      Ignored (backward-compat param — Supabase is a singleton)
 * @param loginPath  Override destination; auto-derived from pathname if omitted
 */
export async function performLogout(_auth?: any, loginPath?: string): Promise<void> {
  const destination = loginPath ?? deriveLoginPath();

  clearClientSession();
  broadcastLogout(destination);

  const clearCookiePromise = clearSessionCookie().catch(() => false);

  try { await firebaseSignOut(firebaseAuth); } catch {}

  await clearCookiePromise;

  if (typeof window !== 'undefined') {
    window.history.replaceState(null, '', destination);
    window.location.replace(destination);
  }
}
