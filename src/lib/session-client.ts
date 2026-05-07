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

const SESSION_ENDPOINT = '/api/auth/session';

/** POST the ID token to mint a session cookie. Silent on failure (best-effort).
 *  Reads the `eatalyft_remember_me` localStorage flag set by the login form. */
export async function setSessionFromIdToken(idToken: string): Promise<boolean> {
  const rememberMe =
    typeof window !== 'undefined' &&
    localStorage.getItem('eatalyft_remember_me') === '1';
  try {
    const res = await fetch(SESSION_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ idToken, rememberMe }),
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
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
