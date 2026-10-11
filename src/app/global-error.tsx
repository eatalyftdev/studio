'use client';

import { useEffect, useRef } from 'react';
import * as Sentry from '@sentry/nextjs';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

const CHUNK_RELOAD_KEY = 'eatalyft_chunk_reload';

function isChunkLoadError(error: Error & { digest?: string }): boolean {
  const haystack = `${error?.name ?? ''} ${error?.message ?? ''}`;
  return /chunkloaderror|loading chunk|loading css chunk|failed to fetch dynamically imported module/i.test(haystack);
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const reloaded = useRef(false);

  useEffect(() => {
    console.error('[GlobalError]', error);
    // If the crashed subtree owned a body scroll lock, its cleanup will never
    // run — React discards it. Release it here so the error screen itself is
    // scrollable and usable.
    releaseAllScrollLocks();
    Sentry.captureException(error);

    // A stale chunk after a deploy → reload once (sessionStorage-guarded loop
    // breaker). A genuinely new deploy ships fresh chunks, so the retry sticks.
    if (isChunkLoadError(error) && !reloaded.current) {
      reloaded.current = true;
      try {
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
          window.location.reload();
          return;
        }
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch { /* sessionStorage unavailable — fall through to the UI */ }
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-6 max-w-md">
          <div className="space-y-2">
            <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">
              System Error
            </h1>
            <p className="text-muted-foreground text-sm font-medium leading-relaxed">
              An unexpected error occurred. Our team has been notified.
            </p>
          </div>
          <button
            onClick={reset}
            className="inline-flex items-center justify-center h-12 px-8 rounded-xl bg-brand text-brand-fg font-black uppercase tracking-widest text-xs shadow-lg hover:opacity-90 transition-opacity"
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
