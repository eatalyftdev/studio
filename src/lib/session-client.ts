'use client';

/**
 * @fileOverview EataLyft — Client-side Session Cookie Helpers
 *
 * Browser helpers that POST a Firebase ID token to `/api/auth/session` to
 * mint an HTTP-only session cookie on `.eatalyft.cm`, or DELETE it on logout.
 *
 * These are wired automatically into `FirebaseProvider`'s `onIdTokenChanged`
 * listener — most callers do NOT need to invoke them manually.
 */

import { getIdToken, type User } from 'firebase/auth';
import { getPostSignupDestination } from '@/lib/route-policy';

const SESSION_ENDPOINT = '/api/auth/session';

export type SessionMintResult =
  | { ok: true; role: string; mustChangePassword: boolean }
  | { ok: false; code: string; detail?: string };

/** POST a Firebase ID token and return the resolved role, not just a boolean. */
export async function mintSession(idToken: string, role?: string): Promise<SessionMintResult> {
  const rememberMe = true; // always persist �?" users should never be logged out unexpectedly
  try {
    const res = await fetch(SESSION_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ idToken, rememberMe, ...(role ? { role } : {}) }),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({}))) as {
      role?: string;
      mustChangePassword?: boolean;
      code?: string;
      detail?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        code: data.code ?? data.error ?? `session_${res.status}`,
        detail: data.detail,
      };
    }
    return {
      ok: true,
      role: data.role ?? role ?? 'customer',
      mustChangePassword: data.mustChangePassword === true,
    };
  } catch {
    return { ok: false, code: 'network_error' };
  }
}

/** POST the ID token to mint a session cookie. Silent on failure (best-effort).
 *  Always uses a 30-day persistent session so users stay logged in. */
export async function setSessionFromIdToken(idToken: string, role?: string): Promise<boolean> {
  return (await mintSession(idToken, role)).ok;
}

export type SignupCompletion =
  | { ok: true; role: string; destination: string }
  | { ok: false; code: string; detail?: string };

/**
 * Shared signup finish line: force-refresh the new user's token, mint the
 * session cookie, then derive the destination from the canonical role policy.
 * Callers must await this before navigating.
 */
export async function completeSignup(
  user: User,
  role: string,
  status: string | null | undefined = 'active',
): Promise<SignupCompletion> {
  try {
    const idToken = await getIdToken(user, true);
    const session = await mintSession(idToken, role);
    if (!session.ok) return session;

    await getIdToken(user, true).catch(() => '');
    return {
      ok: true,
      role: session.role,
      destination: getPostSignupDestination(session.role, status),
    };
  } catch {
    return { ok: false, code: 'token_refresh_failed' };
  }
}

/** DELETE the session cookie. Silent on failure (best-effort). */
export async function clearSessionCookie(): Promise<boolean> {
  try {
    const res = await fetch(SESSION_ENDPOINT, {
      method: 'DELETE',
      credentials: 'include',
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}
