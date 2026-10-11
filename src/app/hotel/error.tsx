'use client';

import { RouteError } from '@/components/error/route-error';

export default function HotelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/hotel/dashboard" homeLabel="Hotel Dashboard" />;
}
