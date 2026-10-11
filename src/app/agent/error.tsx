'use client';

import { RouteError } from '@/components/error/route-error';

export default function AgentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} homeHref="/agent/dashboard" homeLabel="Agent Dashboard" />;
}
