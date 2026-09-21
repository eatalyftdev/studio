import { firebaseAuth } from '@/lib/firebase/client';

function handlePermanent401(currentPath?: string): void {
  if (typeof window === 'undefined') return;
  const pathname = currentPath ?? window.location.pathname;
  let login = '/login';
  if      (pathname.startsWith('/admin'))      login = '/admin/login';
  else if (pathname.startsWith('/driver'))     login = '/driver/login';
  else if (pathname.startsWith('/agent'))      login = '/agent/login';
  else if (pathname.startsWith('/vendor'))     login = '/vendor/login';
  else if (pathname.startsWith('/dispatch'))   login = '/dispatch/login';
  else if (pathname.startsWith('/agency'))     login = '/agency/login';
  else if (pathname.startsWith('/influencer')) login = '/influencer/login';
  else if (pathname.startsWith('/creator'))    login = '/creator/login';
  else if (pathname.startsWith('/handyman'))   login = '/handyman/login';
  else if (pathname.startsWith('/nanny'))      login = '/nanny/login';
  else if (pathname.startsWith('/hotel'))      login = '/hotel/login';
  else if (pathname.startsWith('/station'))    login = '/station/login';
  else if (pathname.startsWith('/ledger'))     login = '/ledger/login';
  else if (pathname.startsWith('/realtor'))    login = '/realtor/login';
  window.location.replace(login);
}

export async function apiClient(url: string, options: any = {}) {
  try {
    const fbUser = firebaseAuth.currentUser;
    let token: string | null = null;

    if (fbUser) {
      try {
        token = await fbUser.getIdToken();
      } catch {
        token = null;
      }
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

    let response = await fetch(url, { ...options, headers, credentials: 'include' });

    if (response.status === 401 && fbUser) {
      console.warn('[apiClient] 401 — refreshing Firebase token for', url);
      try {
        const newToken = await fbUser.getIdToken(true);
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
