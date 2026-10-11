'use client';

import { RouteError } from '@/components/error/route-error';

export default function HandymanError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/handyman/dashboard" homeLabel="FixHub Dashboard" />;
}
