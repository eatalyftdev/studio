'use client';

/** /admin/payments/webhooks — inbound provider webhook event log. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';

interface Row {
  id: string;
  [k: string]: unknown;
}

export default function WebhooksPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>('/api/admin/payments/webhooks?limit=200');
      setRows(j.items.map((r, i) => ({ ...r, id: String(r.id ?? `#${i}`) })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader title={T('adm_webhooks_t', 'Webhooks Log')} sub={T('adm_webhooks_s', 'Inbound provider events (MeSomb callbacks and friends), newest first.')} />
      <AdminTable<Row>
        columns={[
          { key: 'created_at', header: 'When', render: (r) => (
            <span className="text-muted-foreground">{r.created_at ? new Date(String(r.created_at)).toLocaleString() : '—'}</span>
          ) },
          { key: 'provider', header: 'Provider', render: (r) => <span className="font-semibold">{String(r.provider ?? r.source ?? '—')}</span> },
          { key: 'event', header: 'Event', render: (r) => <span className="font-mono text-xs">{String(r.event ?? r.type ?? '—')}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status ?? 'received')} /> },
          { key: 'reference', header: 'Reference', render: (r) => <span className="font-mono text-xs text-muted-foreground">{String(r.reference ?? r.ref ?? '—')}</span> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['provider', 'event', 'status', 'reference']}
        emptyHint={T('adm_webhooks_empty', 'No webhook events recorded yet.')}
      />
    </div>
  );
}
