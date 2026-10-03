'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    console.error('[RouteError]', error);
    // The subtree that crashed may have held a body scroll lock whose cleanup
    // React discarded along with it. Release it so the fallback UI works.
    releaseAllScrollLocks();
  }, [error]);

  const isPermissionError =
    error?.name === 'FirebaseError' ||
    error?.message?.includes('Missing or insufficient permissions');

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center space-y-6 max-w-md">
        <div className="space-y-2">
          <h1 className="text-4xl font-black uppercase tracking-tighter text-foreground">
            {isPermissionError ? 'Access Restricted' : 'Something Went Wrong'}
          </h1>
          <p className="text-muted-foreground text-sm font-medium leading-relaxed">
            {isPermissionError
              ? 'You do not have permission to view this page. Please log in or contact support.'
              : 'An unexpected error occurred. Please try again.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={reset}
            className="inline-flex items-center justify-center h-12 px-8 rounded-xl bg-primary text-primary-foreground font-black uppercase tracking-widest text-xs shadow-lg hover:opacity-90 transition-opacity"
          >
            Try Again
          </button>
          <button
            onClick={() => router.push('/')}
            className="inline-flex items-center justify-center h-12 px-8 rounded-xl border border-border bg-transparent text-foreground font-black uppercase tracking-widest text-xs hover:bg-secondary transition-colors"
          >
            Go Home
          </button>
        </div>
      </div>
    </div>
  );
}
