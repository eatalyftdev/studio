'use client';

/**
 * @fileOverview useFireDoc — SWR-style hook that replaces Firebase's useDoc.
 *
 * Instead of subscribing to Firestore via the client SDK, this polls a
 * Next.js API route that reads data server-side via Firebase Admin SDK.
 *
 * Usage:
 *   // Replaces: const { data, isLoading } = useDoc<DriverProfile>(docRef)
 *   const { data, isLoading, mutate } = useFireDoc<DriverProfile>('/api/profile/me');
 *
 * The API route must return JSON shaped as:
 *   { profile: T }  or  { [anyKey]: T }  or  T directly
 *
 * Pass `dataKey` to specify which JSON key to unwrap (default: first value found).
 */

import { useState, useEffect, useCallback, useRef } from 'react';

export interface UseFireDocResult<T> {
  data: (T & { id: string }) | null;
  isLoading: boolean;
  error: string | null;
  mutate: () => void;
}

export interface UseFireDocOpts {
  /** Polling interval in ms. Default 0 = no polling. */
  pollInterval?: number;
  /** Set to false to skip fetching (e.g. when a condition isn't met). Default true. */
  enabled?: boolean;
  /** JSON response key to unwrap. If omitted, the first value of the response object is used. */
  dataKey?: string;
}

export function useFireDoc<T = any>(
  url: string | null | undefined,
  opts: UseFireDocOpts = {},
): UseFireDocResult<T> {
  const { pollInterval = 0, enabled = true, dataKey } = opts;

  const [data, setData] = useState<(T & { id: string }) | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!url || !enabled) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const json = await res.json();
      // Unwrap: use dataKey if provided, else first value
      let value: any;
      if (dataKey) {
        value = json[dataKey];
      } else {
        value = json[Object.keys(json)[0]];
      }
      if (mountedRef.current) {
        setData(value ?? null);
        setError(null);
      }
    } catch (err: any) {
      if (mountedRef.current) setError(err.message ?? 'fetch_error');
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [url, enabled, dataKey]);

  useEffect(() => {
    mountedRef.current = true;
    setIsLoading(true);
    fetchData();

    let timer: ReturnType<typeof setInterval> | null = null;
    if (pollInterval > 0 && enabled) {
      timer = setInterval(fetchData, pollInterval);
    }
    return () => {
      mountedRef.current = false;
      if (timer) clearInterval(timer);
    };
  }, [fetchData, pollInterval, enabled]);

  return { data, isLoading, error, mutate: fetchData };
}
