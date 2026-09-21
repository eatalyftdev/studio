'use client';

/**
 * useAuthedFetch — Firebase-ID-token authed fetch for panel pages (Phase: realtor panel).
 * Returns get/post/patch/del helpers that attach `Authorization: Bearer <token>`.
 */
import { useCallback } from 'react';
import { useAuth } from '@/firebase';

async function idToken(auth: ReturnType<typeof useAuth>['currentUser']): Promise<string | null> {
  try {
    return (await auth?.getIdToken().catch(() => null)) ?? null;
  } catch {
    return null;
  }
}

export function useAuthedFetch() {
  const auth = useAuth();

  const call = useCallback(
    async <T,>(path: string, init?: RequestInit, body?: unknown): Promise<T> => {
      const token = await idToken(auth.currentUser);
      if (!token) throw new Error('Sign in to continue.');
      const res = await fetch(path, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}), Authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
      if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
      return json as T;
    },
    [auth],
  );

  return {
    get: <T,>(path: string) => call<T>(path, { method: 'GET' }),
    post: <T,>(path: string, body?: unknown) => call<T>(path, { method: 'POST' }, body),
    patch: <T,>(path: string, body?: unknown) => call<T>(path, { method: 'PATCH' }, body),
    del: <T,>(path: string) => call<T>(path, { method: 'DELETE' }),
  };
}
