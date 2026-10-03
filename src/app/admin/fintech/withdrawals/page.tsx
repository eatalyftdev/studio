'use client';

/**
 * /admin/fintech/withdrawals — approval queue: approve/reject/retry,
 * search by reference. Backed by /api/admin/withdrawals (+[id]).
 */
import * as React from 'react';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge, useAdminText } from '@/components/admin/admin-ui';

interface Withdrawal {
  reference: string;
  amount?: number;
  fee?: number;
  net?: number;
  currency?: string;
  network?: string;
  userId?: string;
  status?: string;
  providerReference?: string | null;
}

const STATUSES = ['', 'pending_approval', 'processing', 'completed', 'failed', 'reversed', 'cancelled'];

export default function WithdrawalsPage() {
  const { call } = useAdminApi();
  const T = useAdminText();
  const [items, setItems] = React.useState<Withdrawal[] | null>(null);
  const [status, setStatus] = React.useState('pending_approval');
  const [q, setQ] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams({ limit: '100', ...(status ? { status } : {}), ...(q ? { q } : {}) });
      const j = await call<{ items: Withdrawal[] }>(`/api/admin/withdrawals?${qs}`);
      setItems(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed');
    }
  }, [call, status, q]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const act = async (ref: string, action: 'approve' | 'reject' | 'retry') => {
    if (action !== 'retry' && !window.confirm(`Confirm ${action} of ${ref}?`)) return;
    setBusy(ref);
    try {
      await call(`/api/admin/withdrawals/${encodeURIComponent(ref)}`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <AdminPageHeader
        title={T('adm_withdrawals_t', 'Withdrawals')}
        sub={T('adm_withdrawals_s', 'Wallet → MoMo/Orange Money. Completed is written only after provider verification; failures auto-reverse.')}
      />
      {error && <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">{error}</p>}
      <div className="mb-3 flex flex-wrap gap-2">
        <select
          aria-label="Status filter"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border px-2 py-1 text-sm"
        >
          <option value="">All statuses</option>
          {STATUSES.filter(Boolean).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          aria-label="Search by reference"
          placeholder="Search reference / user…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="rounded-md border px-2 py-1 text-sm"
        />
        <button type="button" onClick={() => load()} className="rounded-md border px-2 py-1 text-sm hover:bg-muted">
          Refresh
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left">
              <th className="px-3 py-2">Reference</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Network</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((w) => (
              <tr key={w.reference} className="border-b last:border-0">
                <td className="px-3 py-2 font-mono text-xs" title={w.providerReference || ''}>{w.reference}</td>
                <td className="px-3 py-2 text-right">{Number(w.amount ?? 0).toLocaleString()} {w.currency || 'XAF'}</td>
                <td className="px-3 py-2">{w.network || '—'}</td>
                <td className="px-3 py-2"><StatusBadge status={String(w.status || '')} /></td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {w.status === 'pending_approval' && (
                      <>
                        <button type="button" disabled={busy === w.reference} onClick={() => act(w.reference, 'approve')} className="rounded-md border px-2 py-1 text-xs hover:bg-muted">Approve</button>
                        <button type="button" disabled={busy === w.reference} onClick={() => act(w.reference, 'reject')} className="rounded-md border px-2 py-1 text-xs hover:bg-muted">Reject</button>
                      </>
                    )}
                    {w.status === 'failed' && (
                      <button type="button" disabled={busy === w.reference} onClick={() => act(w.reference, 'retry')} className="rounded-md border px-2 py-1 text-xs hover:bg-muted">Retry</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {items !== null && items.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">Queue empty.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
