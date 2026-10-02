'use client';

/**
 * /admin/payments/providers — gateway console (Phase 2).
 * Toggle providers, reorder priority, live health + circuit state, and the
 * last 100 payment attempts with fallback reasons. Backed by
 * /api/admin/payments/providers + /api/admin/payments/attempts (Supabase
 * payment_providers / payment_attempts; Firestore registry untouched).
 */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge, useAdminText } from '@/components/admin/admin-ui';

interface Provider {
  name: string;
  enabled: boolean;
  priority: number;
  healthStatus: string;
  lastCheckedAt: string | null;
  failureCount: number;
  circuitState: string;
  circuitOpenedAt: string | null;
}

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

function fmtXaf(minor: number, currency: string): string {
  return `${Number(minor || 0).toLocaleString('fr-FR')} ${currency || 'XAF'}`;
}

export default function PaymentProvidersPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [providers, setProviders] = React.useState<Provider[] | null>(null);
  const [attempts, setAttempts] = React.useState<Attempt[] | null>(null);
  const [source, setSource] = React.useState<string>('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const [p, a] = await Promise.all([
        call<{ providers: Provider[]; source: string }>('/api/admin/payments/providers'),
        call<{ items: Attempt[] }>('/api/admin/payments/attempts?limit=100'),
      ]);
      setProviders(p.providers);
      setSource(p.source);
      setAttempts(a.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed');
    }
  }, [call]);

  React.useEffect(() => {
    if (!isChecking) load().catch(() => {});
  }, [isChecking, load]);

  const mutate = React.useCallback(async (name: string, patch: { enabled?: boolean; priority?: number }) => {
    setBusy(name);
    setError(null);
    try {
      await call('/api/admin/payments/providers', {
        method: 'PATCH',
        body: JSON.stringify({ name, ...patch }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(null);
    }
  }, [call, load]);

  if (isChecking) return <p className="text-sm text-muted-foreground">Checking access…</p>;

  return (
    <div>
      <AdminPageHeader
        title={T('adm_providers_t', 'Payment Providers')}
        sub={T('adm_providers_s', 'Notch Pay primary → MeSomb fallback. Lower priority number = tried first. Unknown outcomes are verified before falling back (no double charge).')}
      />
      {source === 'env-fallback' && (
        <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          Supabase routing table unavailable — showing env-key fallback. Apply migration 20261003 to enable DB routing.
        </p>
      )}
      {error && (
        <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">{error}</p>
      )}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Providers</h2>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-3 py-2">Provider</th>
              <th className="px-3 py-2">Prio</th>
              <th className="px-3 py-2">Enabled</th>
              <th className="px-3 py-2">Health</th>
              <th className="px-3 py-2">Circuit</th>
              <th className="px-3 py-2">Failures</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(providers ?? []).map((p) => (
              <tr key={p.name} className="border-b last:border-0">
                <td className="px-3 py-2 font-semibold">{p.name}</td>
                <td className="px-3 py-2 font-bold">{p.priority}</td>
                <td className="px-3 py-2"><StatusBadge status={p.enabled ? 'enabled' : 'disabled'} /></td>
                <td className="px-3 py-2"><StatusBadge status={p.healthStatus} /></td>
                <td className="px-3 py-2"><StatusBadge status={p.circuitState} /></td>
                <td className="px-3 py-2">{p.failureCount}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      disabled={busy === p.name}
                      onClick={() => mutate(p.name, { enabled: !p.enabled })}
                      className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                    >
                      {p.enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      disabled={busy === p.name}
                      onClick={() => mutate(p.name, { priority: Math.max(0, p.priority - 1) })}
                      className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                      aria-label={`Raise priority of ${p.name}`}
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      disabled={busy === p.name}
                      onClick={() => mutate(p.name, { priority: p.priority + 1 })}
                      className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                      aria-label={`Lower priority of ${p.name}`}
                    >
                      ▼
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {providers !== null && providers.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-4 text-center text-muted-foreground">No providers found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Last 100 attempts</h2>
        <button
          type="button"
          onClick={() => load()}
          className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
        >
          Refresh
        </button>
      </div>
      <div className="mt-2 overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Internal ref</th>
              <th className="px-3 py-2">Provider</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Amount</th>
              <th className="px-3 py-2">Fallback</th>
            </tr>
          </thead>
          <tbody>
            {(attempts ?? []).map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{a.createdAt?.slice(0, 19).replace('T', ' ')}</td>
                <td className="max-w-xs truncate px-3 py-2 font-mono text-xs" title={a.internalReference}>{a.internalReference}</td>
                <td className="px-3 py-2">{a.provider}</td>
                <td className="px-3 py-2"><StatusBadge status={a.status} /></td>
                <td className="whitespace-nowrap px-3 py-2">{fmtXaf(a.amountMinor, a.currency)}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {a.fallbackFrom ? `${a.fallbackFrom} → ${a.fallbackReason ?? 'switched'}` : (a.fallbackReason ?? '—')}
                </td>
              </tr>
            ))}
            {attempts !== null && attempts.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-4 text-center text-muted-foreground">No attempts recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
