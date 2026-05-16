import { supabase } from '@/lib/supabase/client';

/**
 * Redirect to session-expired page with the current login path.
 * Only fires in a browser context, never on the server.
 */
function handlePermanent401(currentPath?: string): void {
  if (typeof window === 'undefined') return;
  const pathname = currentPath ?? window.location.pathname;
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
  else if (pathname.startsWith('/creators')) login = '/creators/login';
  window.location.replace(login);
}

export async function apiClient(url: string, options: any = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? null;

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

    let response = await fetch(url, { ...options, headers, credentials: 'include' });

    if (response.status === 401 && session) {
      console.warn('[apiClient] 401 — refreshing token for', url);
      try {
        const { data: { session: newSession } } = await supabase.auth.refreshSession();
        const newToken = newSession?.access_token;
        if (!newToken) throw new Error('No token after refresh');
        const retryHeaders = { ...headers, Authorization: `Bearer ${newToken}` };
        response = await fetch(url, { ...options, headers: retryHeaders, credentials: 'include' });
      } catch {
        handlePermanent401();
        return response;
      }

      if (response.status === 401) {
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
