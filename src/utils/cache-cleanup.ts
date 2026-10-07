/**
 * Cache Cleanup Utility
 * 
 * Clears stale browser storage, cookies, and notifies service workers
 * to ensure users see the latest data after deployments.
 * 
 * Usage:
 *   - Call `clearAllCache()` on page reload after a deployment
 *   - Or expose as a CLI script / edge function for CI/CD purge
 * 
 * Important: This runs on the client only (browser). For server-side
 * cache invalidation, use the Express middleware in `middleware/cache-control.middleware.ts`.
 */

export function clearAllCache(): void {
  if (typeof window === 'undefined') return;

  // 1. Clear localStorage and sessionStorage
  localStorage.clear();
  sessionStorage.clear();

  // 2. Clear all cookies
  const cookies = document.cookie.split(';');
  cookies.forEach((cookie) => {
    const name = cookie.split('=')[0].trim();
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${window.location.hostname}`;
    }
  });

  // 3. Clear CacheStorage (Service Worker cached responses)
  if ('caches' in window) {
    caches.keys().then((names) => {
      names.forEach((cacheName) => {
        caches.delete(cacheName);
      });
    });
  }

  // 4. Notify service workers to refresh (if registered).
  // Background Sync is not in the default TS DOM lib, so cast.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready.then((registration) => {
      (registration as any).sync?.register('clear-cache').catch(() => {
        // Ignore if sync is not supported
      });
    });
  }
}

/**
 * Invalidate a specific cache key (for targeted invalidation).
 * @param cacheKey - The key used to store the data in localStorage/sessionStorage
 */
export function clearCacheByKey(cacheKey: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(cacheKey);
  sessionStorage.removeItem(cacheKey);
}

/**
 * Force a hard reload while clearing all client cache.
 * Useful after a deployment to ensure fresh data.
 */
export function reloadAndClearCache(): void {
  clearAllCache();
  // Reload after a slight delay to allow storage to be cleared
  setTimeout(() => {
    window.location.reload();
  }, 100);
}

/**
 * Get timestamp of last cache clear (for debugging/monitoring).
 * @returns timestamp in milliseconds since epoch, or null if never cleared
 */
export function getLastCacheClearTime(): number | null {
  if (typeof window === 'undefined') return null;
  const timestamp = localStorage.getItem('__cache_clear_timestamp__');
  return timestamp ? parseInt(timestamp, 10) : null;
}

/**
 * Set the last cache clear timestamp (called by clearAllCache internally).
 */
function setLastCacheClearTime(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('__cache_clear_timestamp__', Date.now().toString());
}

// Initialize: run clearAllCache on page load if queried
// ?clear_cache=true can be used by CI/CD scripts to trigger client-side cache clearing
if (typeof window !== 'undefined') {
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('clear_cache') === 'true') {
    clearAllCache();
    // Remove the query parameter so it doesn't persist
    const newUrl = `${window.location.pathname}${window.location.search.replace(
      /clear_cache=true/,
      ''
    )}`;
    window.history.replaceState(window.history.state, '', newUrl);
  }
}

export default clearAllCache;