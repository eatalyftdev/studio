'use client';

import { RouteError } from '@/components/error/route-error';

export default function StationError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/station/dashboard" homeLabel="Station Dashboard" />;
}
