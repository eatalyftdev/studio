'use client';

import { RouteError } from '@/components/error/route-error';

export default function VendorError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/vendor/dashboard" homeLabel="Vendor Dashboard" />;
}
