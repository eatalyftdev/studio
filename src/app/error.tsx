'use client';

import { RouteError } from '@/components/error/route-error';

export default function Error({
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
      homeHref="/"
      homeLabel="Go Home"
      reportToSentry
    />
  );
}

