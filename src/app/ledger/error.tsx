'use client';

import { RouteError } from '@/components/error/route-error';

export default function LedgerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/ledger/dashboard" homeLabel="Ledger Dashboard" />;
}
