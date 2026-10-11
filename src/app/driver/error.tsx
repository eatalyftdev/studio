'use client';

import { RouteError } from '@/components/error/route-error';

export default function DriverError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/driver/dashboard" homeLabel="Driver Dashboard" />;
}
