import { getAuth } from 'firebase/auth';
import { getApps, initializeApp } from 'firebase/app';
import { firebaseConfig } from '@/firebase/config';

function getSafeAuth() {
  const apps = getApps();
  const app = apps.length > 0 ? apps[0] : initializeApp(firebaseConfig);
  return getAuth(app);
}

/**
 * Redirect to session-expired page with the current login path.
 * Only fires in a browser context, never on the server.
 */
function handlePermanent401(currentPath?: string): void {
  if (typeof window === 'undefined') return;

  const pathname = currentPath ?? window.location.pathname;

  /* Derive the correct login page for the current panel */
  let login = '/login';
  if (pathname.startsWith('/admin'))     login = '/admin/login';
  else if (pathname.startsWith('/driver')) login = '/driver/login';
  else if (pathname.startsWith('/agent'))  login = '/agent/login';
  else if (pathname.startsWith('/vendor')) login = '/vendor/login';
  else if (pathname.startsWith('/dispatch')) login = '/login/dispatch';
  else if (pathname.startsWith('/agency'))   login = '/signup/agency/login';
  else if (pathname.startsWith('/hotel'))    login = '/login/hotel';
  else if (pathname.startsWith('/handyman')) login = '/login/handyman';
  else if (pathname.startsWith('/nanny'))    login = '/login/nanny';
  else if (pathname.startsWith('/creators') || pathname.startsWith('/influencer'))
    login = '/creators/login';

  const next = encodeURIComponent(pathname);
  window.location.replace(
    `/session-expired?next=${next}&login=${encodeURIComponent(login)}`
  );
}

export async function apiClient(url: string, options: any = {}) {
  try {
    const auth = getSafeAuth();

    await auth.authStateReady();
    const user = auth.currentUser;

    let token: string | null = null;
    if (user) {
      token = await user.getIdToken();
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      ...(token &&
        !options.headers?.Authorization &&
        !options.headers?.authorization
        ? { Authorization: `Bearer ${token}` }
        : {}),
    };

    if (process.env.NODE_ENV !== 'production') {
      console.log('[apiClient]', { url, hasToken: !!headers.Authorization });
    }

    let response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });

    /* ── 401 handling: try one silent token refresh ── */
    if (response.status === 401 && user) {
      console.warn('[apiClient] 401 — refreshing token for', url);
      try {
        const newToken = await user.getIdToken(true);
        const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
        response = await fetch(url, {
          ...options,
          headers: retryHeaders,
          credentials: 'include',
        });
      } catch {
        /* Token refresh itself failed — session is gone */
        handlePermanent401();
        return response;
      }

      if (response.status === 401) {
        /* Still 401 after refresh → session is definitively expired */
        console.error('[apiClient] Permanent 401 after refresh:', url);
        handlePermanent401();
      }
    }

    return response;
  } catch (error) {
    console.error('[apiClient] Error:', error);
    throw error;
  }
}
