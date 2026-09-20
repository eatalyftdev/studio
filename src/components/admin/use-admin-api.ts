'use client';

/**
 * useAdminApi — token-authenticated fetch for admin console pages (Phase 3).
 *
 * Mirrors the migrate-page pattern: Firebase ID token → Bearer header,
 * JSON errors surfaced as Error. Pages stay thin; auth stays in the hook.
 */
import { useCallback } from 'react';
import { useAuth } from '@/firebase';

export function useAdminApi() {
  const auth = useAuth();

  const getToken = useCallback(async (): Promise<string> => {
    const u = auth.currentUser;
    if (!u) throw new Error('You must be signed in as admin.');
    return u.getIdToken();
  }, [auth]);

  const call = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const tok = await getToken();
    const res = await fetch(path, {
      ...init,
      headers: { ...(init?.headers ?? {}), Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = (j as { error?: unknown }).error ?? (j as { message?: unknown }).message;
      throw new Error(typeof err === 'string' ? err : `Request failed (${res.status})`);
    }
    return j as T;
  }, [getToken]);

  return { call };
}

export default useAdminApi;
