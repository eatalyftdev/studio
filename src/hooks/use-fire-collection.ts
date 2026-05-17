'use client';

/**
 * @fileOverview useFireCollection — SWR-style hook that replaces Firebase's useCollection.
 *
 * Polls a Next.js API route instead of subscribing to Firestore client-side.
 *
 * Usage:
 *   // Replaces: const { data, isLoading } = useCollection<Review>(reviewsQuery)
 *   const { data, isLoading, mutate } = useFireCollection<Review>('/api/data/reviews');
 *
 * The API route must return JSON shaped as { [anyKey]: T[] }.
 * Pass `dataKey` to specify the exact key to unwrap (default: first array value found).
 */

import { useState, useEffect, useCallback, useRef } from 'react';

export interface UseFireCollectionResult<T> {
  data: (T & { id: string })[] | null;
  isLoading: boolean;
  error: string | null;
  mutate: () => void;
}

export interface UseFireCollectionOpts {
  /** Polling interval in ms. Default 0 = no polling (single fetch on mount). */
  pollInterval?: number;
  /** Set to false to suspend fetching. Default true. */
  enabled?: boolean;
  /** JSON response key to unwrap. If omitted, the first array value is used. */
  dataKey?: string;
}

export function useFireCollection<T = any>(
  url: string | null | undefined,
  opts: UseFireCollectionOpts = {},
): UseFireCollectionResult<T> {
  const { pollInterval = 0, enabled = true, dataKey } = opts;

  const [data, setData] = useState<(T & { id: string })[] | null>(null);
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
      // Unwrap: dataKey first, then first array-valued key
      let arr: any[] | undefined;
      if (dataKey) {
        arr = json[dataKey];
      } else {
        for (const v of Object.values(json)) {
          if (Array.isArray(v)) { arr = v; break; }
        }
      }
      if (mountedRef.current) {
        setData(Array.isArray(arr) ? arr : []);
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
