'use client';

import { RouteError } from '@/components/error/route-error';

export default function CreatorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/creator/dashboard" homeLabel="Creator Studio" />;
}
