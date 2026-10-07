'use client';

import * as React from 'react';

/**
 * Admin panel error boundary. Shown when any /admin/* route throws during
 * render or data load — a visible message with a request id and retry, never
 * a blank screen.
 *
 * The request id is a client-generated correlation token (timestamp + random)
 * so the operator can match the report to server logs by time. Route-level
 * API errors (403/503 from admin data calls) are rendered per-page by
 * AdminTable's error state; this boundary catches render crashes above that.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const requestId = React.useMemo(() => {
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `ADM-${Date.now().toString(36).toUpperCase()}-${rand}`;
  }, []);

  React.useEffect(() => {
    console.error(`[admin-error ${requestId}]`, error);
  }, [error, requestId]);

  return (
    <div
      className="flex min-h-[40vh] flex-1 items-center justify-center bg-background p-6"
      role="alert"
      aria-label="Admin panel error"
    >
      <div className="w-full max-w-md rounded-2xl border border-border p-8 text-center">
        <p className="text-lg font-bold text-foreground">Something went wrong</p>
        <p className="mt-2 text-sm text-muted-foreground">
          This admin page failed to load. Quote this request id when reporting it.
        </p>
        <p className="mt-3 inline-block rounded-md bg-muted px-3 py-1 font-mono text-xs text-muted-foreground">
          {requestId}
          {error.digest ? ` · ${error.digest}` : ''}
        </p>
        {error.message ? (
          <p className="mt-3 break-words font-mono text-xs text-muted-foreground">{error.message}</p>
        ) : null}
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex h-11 min-w-[44px] items-center justify-center rounded-xl bg-brand px-6 text-sm font-semibold text-brand-fg"
        >
          Retry
        </button>
      </div>
    </div>
  );
}
