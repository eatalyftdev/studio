'use client';

/** /admin/fintech/reconciliation — bounded type:status totals. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, useAdminText } from '@/components/admin/admin-ui';

interface Group {
  key: string;
  count: number;
  amount: number;
}

export default function ReconciliationPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [meta, setMeta] = React.useState<{ since: string; scanned: number; truncated: boolean } | null>(null);
  const [days, setDays] = React.useState(7);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ groups: Group[]; since: string; scanned: number; truncated: boolean }>(
        `/api/admin/fintech/reconciliation?days=${days}`,
      );
      setGroups(j.groups);
      setMeta({ since: j.since, scanned: j.scanned, truncated: j.truncated });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, days]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={T('adm_recon_t', 'Reconciliation')}
        sub={meta ? `Since ${new Date(meta.since).toLocaleString()} · ${meta.scanned} docs scanned${meta.truncated ? ' (truncated — narrow the window)' : ''}` : T('adm_recon_s', 'Totals grouped by type:status over a bounded window.')}
        actions={
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label={T('admin_window_label', 'Time window')}
            className="h-11 rounded-xl border border-border bg-background px-3 text-sm"
          >
            {[1, 7, 30, 90].map((d) => (
              <option key={d} value={d}>{d === 1 ? T('admin_last_day', 'Last day') : T('admin_last_days', 'Last {{count}} days', { count: d })}</option>
            ))}
          </select>
        }
      />
      <AdminTable<Group & { id: string }>
        columns={[
          { key: 'key', header: 'Type : Status', render: (r) => <span className="font-mono text-xs font-semibold">{r.key}</span> },
          { key: 'count', header: 'Count', render: (r) => <span>{r.count}</span> },
          { key: 'amount', header: 'Total amount', render: (r) => <span className="font-semibold">{r.amount.toLocaleString()}</span> },
        ]}
        rows={groups.map((g, i) => ({ ...g, id: `${g.key}#${i}` }))}
        loading={loading}
        error={error}
        onRetry={load}
        emptyHint={T('adm_recon_empty', 'No transactions in this window.')}
      />
    </div>
  );
}
