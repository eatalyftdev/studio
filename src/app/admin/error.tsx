'use client';

import { RouteError } from '@/components/error/route-error';

/**
 * Admin panel error boundary. Delegates to the shared RouteError so every role
 * gets the same guarantees: reset() + router.refresh() retry, auto-reset on
 * pathname change (back/forward never shows a stale error), and a one-shot
 * ChunkLoadError reload. Sentry reporting stays at the root boundary only, so
 * this nested boundary never double-reports the same crash.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      homeHref="/admin/dashboard"
      homeLabel="Admin Dashboard"
    />
  );
}

