'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[GlobalError]', error);
    // If the crashed subtree owned a body scroll lock, its cleanup will never
    // run — React discards it. Release it here so the error screen itself is
    // scrollable and usable.
    releaseAllScrollLocks();
    Sentry.captureException(error);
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
            className="inline-flex items-center justify-center h-12 px-8 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs shadow-lg hover:opacity-90 transition-opacity"
          >
            Try Again
          </button>
        </div>
      </body>
    </html>
  );
}
