'use client';

/**
 * useGoogleMaps — drop-in replacement for useLoadScript from @react-google-maps/api.
 *
 * Returns { isLoaded, loadError }. Calling it from 100 components at once
 * still injects exactly one <script> tag — the singleton in
 * src/lib/google-maps-loader.ts handles deduplication.
 *
 * React StrictMode safe: the module-level loadPromise means the second
 * StrictMode effect invocation just receives the same in-flight Promise.
 */

import { useEffect, useState } from 'react';
import { isMapsApiLoaded, loadGoogleMapsApi } from '@/lib/google-maps-loader';

export function useGoogleMaps(): { isLoaded: boolean; loadError: Error | undefined } {
  // Initialise synchronously so pages that already have the API loaded
  // (SPA back-navigation) never flash a loading spinner.
  const [isLoaded,  setIsLoaded]  = useState<boolean>(isMapsApiLoaded);
  const [loadError, setLoadError] = useState<Error | undefined>();

  useEffect(() => {
    if (isLoaded) return;          // already ready — nothing to do
    let cancelled = false;

    loadGoogleMapsApi()
      .then(() => { if (!cancelled) setIsLoaded(true); })
      .catch((err: Error) => { if (!cancelled) setLoadError(err); });

    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { isLoaded, loadError };
}
