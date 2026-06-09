/**
 * @fileOverview EataLyft — Google Maps API Singleton Loader
 *
 * Guarantees the Maps JS API is loaded **exactly once** per page session,
 * no matter how many components call `useGoogleMaps()`.
 *
 * ── How it works ─────────────────────────────────────────────────────────
 * 1. The first caller creates a Promise and appends a single <script> tag
 *    using the async/callback pattern (Google's recommended approach).
 * 2. All subsequent callers receive the same in-flight Promise.
 * 3. If `window.google.maps` is already present (e.g. hot-reload or the
 *    script was injected externally), the Promise resolves immediately.
 * 4. If a Maps <script> tag already exists in the DOM (duplicate render),
 *    we attach to its load event instead of appending another one.
 *
 * ── Libraries loaded ─────────────────────────────────────────────────────
 * places    — autocomplete, place details
 * geometry  — polyline encoding, spherical math
 * marker    — AdvancedMarkerElement (required; replaces deprecated Marker)
 *
 * ── Map ID ───────────────────────────────────────────────────────────────
 * AdvancedMarkerElement requires a Map ID on the GoogleMap instance.
 * Set NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID in your environment variables.
 * The fallback 'DEMO_MAP_ID' is accepted by Google for development only.
 */

let loadPromise: Promise<void> | null = null;

const SCRIPT_SELECTOR = 'script[src*="maps.googleapis.com/maps/api/js"]';

/** The Map ID to use on every GoogleMap instance. */
export const GOOGLE_MAPS_MAP_ID =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID';

/**
 * Load the Google Maps JavaScript API exactly once.
 * Safe to call from multiple components simultaneously — only one
 * <script> tag will ever be appended.
 */
export function loadGoogleMapsApi(): Promise<void> {
  // SSR guard
  if (typeof window === 'undefined') return Promise.resolve();

  // Already fully loaded
  if ((window as any).google?.maps?.Map) return Promise.resolve();

  // Already loading (another component called us first)
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<void>((resolve, reject) => {
    // ── Case A: script tag already in DOM (externally injected or HMR) ──
    const existing = document.querySelector(SCRIPT_SELECTOR) as HTMLScriptElement | null;
    if (existing) {
      if ((window as any).google?.maps?.Map) {
        resolve();
        return;
      }
      existing.addEventListener('load',  () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('[Maps] Existing script failed to load')), { once: true });
      return;
    }

    // ── Case B: inject a fresh script tag ─────────────────────────────
    const key   = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
    const mapId = GOOGLE_MAPS_MAP_ID;

    // The callback must be on `window` before the script executes.
    // Use a timestamp-suffixed name so it survives module hot-reload.
    const cbName = `__eatalyft_gm_init`;
    (window as any)[cbName] = () => {
      delete (window as any)[cbName];
      resolve();
    };

    const script   = document.createElement('script');
    script.src     = `https://maps.googleapis.com/maps/api/js?key=${key}&libraries=places,geometry,marker&callback=${cbName}&loading=async&v=weekly`;
    script.async   = true;
    script.defer   = true;
    script.onerror = () => {
      loadPromise = null; // allow retry
      delete (window as any)[cbName];
      reject(new Error('[Maps] Failed to load Google Maps API script'));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}

/**
 * Reset the singleton (test / HMR only). Never call in production.
 * @internal
 */
export function _resetGoogleMapsLoader() {
  loadPromise = null;
}
