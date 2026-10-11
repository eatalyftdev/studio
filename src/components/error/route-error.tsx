'use client';

/**
 * RouteError — shared body for every `error.tsx` route boundary (Task §1D).
 *
 * Guarantees the acceptance criteria so no page ever sticks on a stale error:
 *  - Retry = reset() + router.refresh() (also recovers a poisoned router cache).
 *  - Auto-resets when the pathname changes, so back/forward navigation re-renders
 *    the errored segment instead of showing a stale error screen.
 *  - ChunkLoadError / failed dynamic import → reload ONCE, guarded by
 *    sessionStorage so a broken deploy cannot soft-loop the tab.
 *  - Always releases any leaked body scroll lock so the fallback is usable.
 * Never throws: every side effect is defensive and the UI is otherwise static.
 */
import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import * as Sentry from '@sentry/nextjs';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

const CHUNK_RELOAD_KEY = 'eatalyft_chunk_reload';

export function isChunkLoadError(error: Error & { digest?: string }): boolean {
  const haystack = `${error?.name ?? ''} ${error?.message ?? ''}`;
  return /chunkloaderror|loading chunk|loading css chunk|failed to fetch dynamically imported module/i.test(haystack);
}

export function isPermissionError(error: Error & { digest?: string }): boolean {
  return (
    error?.name === 'FirebaseError' ||
    (error?.message ?? '').includes('Missing or insufficient permissions')
  );
}

export interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  /** Safe landing link shown alongside Retry (the role's dashboard). */
  homeHref?: string;
  homeLabel?: string;
  /** Report to Sentry. Only the root boundary does this — role boundaries nest under it. */
  reportToSentry?: boolean;
  title?: string;
  description?: string;
}

export function RouteError({
  error,
  reset,
  homeHref = '/',
  homeLabel = 'Go Home',
  reportToSentry = false,
  title,
  description,
}: RouteErrorProps) {
  const pathname = usePathname();
  const router = useRouter();
  const lastPath = React.useRef<string | null>(null);

  // Auto-reset on genuine navigation. Keyed by a ref of the last-seen pathname
  // so a persistently-erroring segment re-mounting on the SAME path can't loop.
  React.useEffect(() => {
    if (lastPath.current === null) {
      lastPath.current = pathname;
      return;
    }
    if (pathname !== lastPath.current) {
      lastPath.current = pathname;
      reset();
    }
  }, [pathname, reset]);

  // Logging + scroll-lock release + one-shot chunk reload.
  React.useEffect(() => {
    console.error('[RouteError]', error);
    releaseAllScrollLocks();
    if (reportToSentry) {
      try {
        Sentry.captureException(error);
      } catch { /* Sentry is optional — never throw from a boundary */ }
    }
    if (isChunkLoadError(error)) {
      try {
        if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
          window.location.reload();
          return;
        }
        // Already reloaded once for this error — don't loop. Clear the flag so a
        // future, genuinely-new chunk error after a successful load can retry.
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch { /* sessionStorage unavailable — skip auto-reload, show the UI */ }
    }
  }, [error, reportToSentry]);

  const permission = isPermissionError(error);

  const retry = () => {
    reset();
    router.refresh();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4" role="alert">
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-black uppercase tracking-tighter text-foreground sm:text-4xl">
            {title ?? (permission ? 'Access Restricted' : 'Something Went Wrong')}
          </h1>
          <p className="text-sm font-medium leading-relaxed text-muted-foreground">
            {description ??
              (permission
                ? 'You do not have permission to view this page. Please log in or contact support.'
                : 'An unexpected error occurred. You can retry, or head back to a safe page.')}
          </p>
        </div>

        {error?.digest ? (
          <p className="inline-block rounded-md bg-muted px-3 py-1 font-mono text-xs text-muted-foreground">
            {error.digest}
          </p>
        ) : null}

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={retry}
            className="inline-flex h-12 items-center justify-center rounded-xl bg-brand px-8 text-xs font-black uppercase tracking-widest text-brand-fg shadow-lg transition-opacity hover:opacity-90"
          >
            Try Again
          </button>
          <Link
            href={homeHref}
            className="inline-flex h-12 items-center justify-center rounded-xl border border-border px-8 text-xs font-black uppercase tracking-widest text-foreground transition-colors hover:bg-secondary"
          >
            {homeLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default RouteError;
