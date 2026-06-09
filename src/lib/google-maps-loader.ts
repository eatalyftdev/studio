/**
 * @fileOverview EataLyft — Google Maps API Singleton Loader
 *
 * Guarantees the Maps JS API is loaded exactly once per page session,
 * regardless of how many components call useGoogleMaps() simultaneously or
 * how many times React StrictMode double-invokes effects.
 *
 * ── Safety layers ────────────────────────────────────────────────────────
 * 1. Module-level Promise singleton — only the first caller creates the
 *    Promise; every subsequent caller receives the same in-flight Promise.
 * 2. window.google.maps guard — if the API is already present (SPA back-nav,
 *    HMR) the Promise resolves immediately without touching the DOM.
 * 3. Existing <script> guard — if another process already appended the tag,
 *    we attach to its load/error events instead of adding a second tag.
 * 4. Error recovery — on load failure the failed <script> tag is removed
 *    and loadPromise is reset so the next mount can retry cleanly.
 * 5. StrictMode safe — the callback name is stable; the singleton means
 *    the second StrictMode effect invocation just receives the same Promise.
 *
 * ── Libraries loaded ─────────────────────────────────────────────────────
 * places   — autocomplete, place details
 * geometry — polyline encoding / spherical math
 *
 * No Map ID required. Works with the standard raster renderer.
 */

const SCRIPT_SELECTOR = 'script[src*="maps.googleapis.com/maps/api/js"]';
const CB_NAME         = '__eatalyft_gm_cb';

let loadPromise: Promise<void> | null = null;

export function loadGoogleMapsApi(): Promise<void> {
  // ── SSR guard ──────────────────────────────────────────────────────────
  if (typeof window === 'undefined') return Promise.resolve();

  // ── Already fully loaded (SPA back-navigation, HMR) ───────────────────
  if ((window as any).google?.maps?.Map) return Promise.resolve();

  // ── Already loading — return the shared in-flight Promise ─────────────
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<void>((resolve, reject) => {
    // ── Case A: <script> already in DOM (external injection / double-render)
    const existing = document.querySelector(SCRIPT_SELECTOR) as HTMLScriptElement | null;
    if (existing) {
      // Might already be done (readyState = 'complete' on cached scripts)
      if ((window as any).google?.maps?.Map) { resolve(); return; }
      existing.addEventListener('load',  () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        loadPromise = null;
        reject(new Error('[Maps] Existing script tag failed to load'));
      }, { once: true });
      return;
    }

    // ── Case B: inject a fresh <script> tag ───────────────────────────
    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

    // Register the global callback before appending the script so it is
    // guaranteed to be present when the async script executes.
    (window as any)[CB_NAME] = () => {
      delete (window as any)[CB_NAME];
      resolve();
    };

    const script = document.createElement('script');
    script.id    = 'google-maps-api';
    script.src   = [
      'https://maps.googleapis.com/maps/api/js',
      `?key=${key}`,
      '&libraries=places,geometry',
      `&callback=${CB_NAME}`,
      '&loading=async',
      '&v=weekly',
    ].join('');
    script.async = true;
    script.defer = true;

    script.onerror = () => {
      // Clean up so the next component mount can retry.
      script.remove();
      delete (window as any)[CB_NAME];
      loadPromise = null;
      reject(new Error('[Maps] Failed to load Google Maps API — check NEXT_PUBLIC_GOOGLE_MAPS_API_KEY'));
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}

/**
 * Returns true synchronously when the Maps API is already available.
 * Useful for initialising useState without waiting for an effect.
 */
export function isMapsApiLoaded(): boolean {
  return typeof window !== 'undefined' && !!(window as any).google?.maps?.Map;
}

/** Reset the singleton — for tests / HMR only. Never call in production. */
export function _resetGoogleMapsLoader(): void {
  loadPromise = null;
}
