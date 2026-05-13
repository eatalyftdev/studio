'use client';

/**
 * @fileOverview EataLyft Horizon — Centralized Logout Utility
 *
 * Single call to `performLogout()` handles:
 *  - Firebase sign-out
 *  - Admin localStorage cache wipe
 *  - WebSocket connection teardown
 *  - Background location / sync stop (hook unmounts automatically via enabled=false)
 *  - BroadcastChannel signal to all open tabs
 *  - History replacement so back-button cannot return to an authenticated page
 */

import { Auth, signOut } from 'firebase/auth';
import { destroySocket } from '@/lib/socket';
import { clearSessionCookie } from '@/lib/session-client';

/** BroadcastChannel name used for cross-tab session sync. */
export const SESSION_CHANNEL = 'eatalyft-session';

/** All localStorage keys that must be wiped on logout. */
const SESSION_KEYS = [
  'eatalyft_admin_confirmed',
  'eatalyft_admin_perms',
  'eatalyft_admin_role',
  'eatalyft_admin_role_id',
  // Must be cleared here because performLogout() calls window.location.replace()
  // before onIdTokenChanged(null) fires — if left set, PwaRedirect fires on the
  // next page load and triggers a stale Firestore read even when no user exists.
  'eatalyft_logged_in',
];

/**
 * Wipes every client-side session artefact synchronously.
 * Safe to call before the async Firebase sign-out.
 */
export function clearClientSession(): void {
  if (typeof window === 'undefined') return;
  try {
    SESSION_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {}
  destroySocket();
}

/**
 * Broadcasts a LOGOUT event to every other tab via BroadcastChannel.
 * The LogoutSyncListener component reacts by redirecting those tabs.
 */
export function broadcastLogout(loginPath: string): void {
  if (typeof window === 'undefined') return;
  try {
    const ch = new BroadcastChannel(SESSION_CHANNEL);
    ch.postMessage({ type: 'LOGOUT', loginPath });
    ch.close();
  } catch {}
}

/**
 * Derives the appropriate login page from the current URL pathname.
 * Override by passing an explicit `loginPath` to `performLogout()`.
 */
export function deriveLoginPath(pathname?: string): string {
  const p = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  const segments = p.split('/').filter(Boolean);
  const role = segments[0];
  
  const VALID_ROLES = [
    'admin', 'vendor', 'driver', 'agent', 'creator', 
    'handyman', 'dispatch', 'ledger', 'user', 'nanny', 
    'cleaner', 'hotel', 'agency', 'station'
  ];

  if (role && VALID_ROLES.includes(role)) {
    return `/${role}/login`;
  }
  
  return '/user/login';
}


/**
 * Main logout function — the only call-site needed across the app.
 *
 * @param auth       Firebase Auth instance
 * @param loginPath  Override destination; auto-derived from pathname if omitted
 */
export async function performLogout(auth: Auth, loginPath?: string): Promise<void> {
  const destination = loginPath ?? deriveLoginPath();

  // 1. Wipe local session data + kill socket synchronously (fast)
  clearClientSession();

  // 2. Tell every other open tab to also log out
  broadcastLogout(destination);

  // 3. Clear the cross-subdomain session cookie (best-effort, runs in parallel)
  //    onIdTokenChanged would also clear it, but doing it explicitly avoids
  //    a race between the redirect and the listener firing.
  const clearCookiePromise = clearSessionCookie().catch(() => false);

  // 4. Sign out from Firebase (async — token revoked server-side)
  try {
    await signOut(auth);
  } catch {}

  // Wait for cookie clear to complete (best-effort, max ~1s in practice)
  await clearCookiePromise;

  // 4. Replace the current history entry so pressing Back leads nowhere authenticated,
  //    then navigate to the login page without adding a new history entry.
  if (typeof window !== 'undefined') {
    window.history.replaceState(null, '', destination);
    window.location.replace(destination);
  }
}
