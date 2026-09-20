'use client';

/** Transfers + Refunds views over /api/admin/fintech/transfers. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';

interface Tx {
  id: string;
  type: string | null;
  userId: string | null;
  amount: number | null;
  currency: string;
  status: string | null;
  ref: string | null;
  createdAt: string | null;
}

export function TransfersView({ kind, title, sub, emptyHint }: { kind: 'transfer' | 'refund'; title: string; sub: string; emptyHint: string }) {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Tx[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Tx[] }>(`/api/admin/fintech/transfers?kind=${kind}&limit=200`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, kind]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader title={title} sub={sub} />
      <AdminTable<Tx>
        columns={[
          { key: 'createdAt', header: 'When', render: (r) => (
            <span className="text-muted-foreground">{r.createdAt ? new Date(r.createdAt).toLocaleString() : '—'}</span>
          ) },
          { key: 'type', header: 'Type', render: (r) => <span className="font-mono text-xs">{r.type ?? '—'}</span> },
          { key: 'userId', header: 'User', render: (r) => <span className="font-mono text-xs">{r.userId?.slice(0, 8) ?? '—'}</span> },
          { key: 'amount', header: 'Amount', render: (r) => (
            <span className="font-semibold">{r.amount ?? '—'} {r.currency}</span>
          ) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status ?? 'unknown'} /> },
          { key: 'ref', header: 'Ref', render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.ref ?? '—'}</span> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['type', 'userId', 'ref', 'status']}
        emptyHint={emptyHint}
      />
    </div>
  );
}

export default function TransfersPage() {
  const T = useAdminText();
  return (
    <TransfersView
      kind="transfer"
      title={T('adm_transfers_t', 'Transfers')}
      sub={T('adm_transfers_s', 'National/international wallet movements: transfers, top-ups and FX conversions.')}
      emptyHint={T('adm_transfers_empty', 'No entries. Transfer/refund activity appears here as it happens.')}
    />
  );
}
