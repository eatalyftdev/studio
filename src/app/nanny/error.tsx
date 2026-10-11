'use client';

import { RouteError } from '@/components/error/route-error';

export default function NannyError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/nanny/dashboard" homeLabel="LyftCare Dashboard" />;
}
