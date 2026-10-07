'use client';

/**
 * Attempts panel — last-100 payment attempts with fallback reasons.
 * Same /api/admin/payments/attempts data path as the providers console.
 */
import * as React from 'react';
import Link from 'next/link';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge } from '@/components/admin/admin-ui';

interface Attempt {
  id: string;
  internalReference: string;
  provider: string;
  providerReference: string | null;
  status: string;
  amountMinor: number;
  currency: string;
  fallbackFrom: string | null;
  fallbackReason: string | null;
  createdAt: string;
}

export default function ProvidersAttemptsOnly() {
  const { call } = useAdminApi();
  const [attempts, setAttempts] = React.useState<Attempt[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [requestId, setRequestId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const a = await call<{ items: Attempt[] }>('/api/admin/payments/attempts?limit=100');
      setAttempts(a.items);
    } catch (e) {
      setRequestId(`PAY-${Date.now().toString(36).toUpperCase()}`);
      setError(e instanceof Error ? e.message : 'Load failed');
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title="Attempts"
        sub="Last 100 payment attempts with fallback reasons."
      />
      {error && (
        <div className="mb-3 rounded-md border px-3 py-2 text-sm" role="alert">
          <p className="font-semibold">Attempts failed to load{requestId ? ` (${requestId})` : ''}</p>
          <p className="mt-1">{error}</p>
          <button type="button" onClick={() => load()} className="mt-2 rounded-md border px-2 py-1 text-xs">
            Retry
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Provider</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Fallback</th>
            </tr>
          </thead>
          <tbody>
            {(attempts ?? []).map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs">{a.createdAt?.slice(0, 19).replace('T', ' ')}</td>
                <td className="px-3 py-2">{a.provider}</td>
                <td className="px-3 py-2"><StatusBadge status={a.status} /></td>
                <td className="px-3 py-2 text-xs">
                  {a.fallbackFrom ? `${a.fallbackFrom} → ${a.fallbackReason ?? 'switched'}` : (a.fallbackReason ?? '—')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs">
        <Link href="/admin/payments?tab=providers" className="font-semibold hover:underline">
          Open Providers →
        </Link>
      </p>
    </div>
  );
}
