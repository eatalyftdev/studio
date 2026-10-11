'use client';

import { RouteError } from '@/components/error/route-error';

export default function DispatchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/dispatch/dashboard" homeLabel="Dispatch Dashboard" />;
}
