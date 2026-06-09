'use client';

/**
 * @fileOverview EataLyft — useGoogleMaps hook
 *
 * Drop-in replacement for `useLoadScript` from @react-google-maps/api.
 *
 * Returns the same { isLoaded, loadError } shape so every component that
 * previously called `useLoadScript({ googleMapsApiKey, libraries })` can
 * be migrated with a one-line change:
 *
 *   // Before
 *   const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: key, libraries });
 *
 *   // After
 *   const { isLoaded, loadError } = useGoogleMaps();
 *
 * The underlying singleton (src/lib/google-maps-loader.ts) guarantees the
 * Maps JS API is loaded exactly once per session, eliminating the
 * "Element with name gmp-* already defined" custom-elements error that
 * occurs when multiple components each call useLoadScript independently.
 */

import { useEffect, useState } from 'react';
import { loadGoogleMapsApi } from '@/lib/google-maps-loader';

interface UseGoogleMapsResult {
  isLoaded: boolean;
  loadError: Error | undefined;
}

/**
 * Loads the Google Maps JS API once (singleton) and returns a reactive
 * `{ isLoaded, loadError }` pair. Idempotent: calling from 100 components
 * at the same time still only injects one <script> tag.
 */
export function useGoogleMaps(): UseGoogleMapsResult {
  // Initialise synchronously if the API is already present (e.g. navigating
  // back to a page that already loaded it this session).
  const [isLoaded, setIsLoaded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !!(window as any).google?.maps?.Map;
  });
  const [loadError, setLoadError] = useState<Error | undefined>(undefined);

  useEffect(() => {
    // Already loaded — nothing to do.
    if (isLoaded) return;

    let cancelled = false;

    loadGoogleMapsApi()
      .then(() => {
        if (!cancelled) setIsLoaded(true);
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err);
      });

    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { isLoaded, loadError };
}
