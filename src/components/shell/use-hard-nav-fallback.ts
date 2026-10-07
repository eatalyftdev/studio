'use client';

/**
 * useHardNavFallback — recovery for the "works only in a new tab" failure.
 *
 * Client-side navigation breaks after a deploy when the old JS references
 * chunks that no longer exist on the CDN (ChunkLoadError / version skew):
 * clicks do nothing and the page sticks. Failed RSC/prefetch (403/redirect
 * from middleware or guards) presents the same way.
 *
 * This hook performs ONE hard navigation (`window.location.reload`) when a
 * chunk load fails, rebooting the router from a clean state. Exactly once
 * per mount, so a genuinely broken bundle can never loop.
 *
 * Data-call failures (pages stuck on skeletons) are handled per-page by
 * AdminTable's error state with retry — not here.
 */
import * as React from 'react';

export function useHardNavFallback(): void {
  const fellBack = React.useRef(false);

  React.useEffect(() => {
    const hardReload = () => {
      if (fellBack.current) return;
      fellBack.current = true;
      window.location.reload();
    };

    const isChunkError = (message: string): boolean => {
      const m = message.toLowerCase();
      return (
        m.includes('chunkloaderror') ||
        m.includes('loading chunk') ||
        m.includes('failed to fetch dynamically imported module')
      );
    };

    const onUnhandled = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason ?? '');
      if (isChunkError(msg)) hardReload();
    };

    const onError = (event: ErrorEvent) => {
      if (isChunkError(event.message ?? '')) hardReload();
    };

    window.addEventListener('unhandledrejection', onUnhandled);
    window.addEventListener('error', onError);
    return () => {
      window.removeEventListener('unhandledrejection', onUnhandled);
      window.removeEventListener('error', onError);
    };
  }, []);
}
