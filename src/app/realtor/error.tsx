'use client';

import { RouteError } from '@/components/error/route-error';

export default function RealtorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/realtor/dashboard" homeLabel="Realtor Dashboard" />;
}
