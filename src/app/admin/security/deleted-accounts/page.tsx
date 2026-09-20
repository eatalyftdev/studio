'use client';

/** /admin/security/deleted-accounts — read-only archive. Every view is audited server-side. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, useAdminText } from '@/components/admin/admin-ui';

interface DeletedRow {
  id: string;
  email: string | null;
  displayName: string | null;
  deletedAt: string | null;
  reason: string | null;
  kycStatus: string;
  kycTier: number;
}

export default function DeletedAccountsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<DeletedRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: DeletedRow[] }>('/api/admin/security/deleted-accounts');
      setRows(j.items);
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
      <AdminPageHeader
        title={T('adm_deleted_t', 'Deleted Accounts')}
        sub={T('adm_deleted_s', 'Read-only archive. Opening this page writes an audit record — handle with care.')}
      />
      <AdminTable<DeletedRow>
        columns={[
          { key: 'email', header: 'Account', render: (r) => (
            <span><span className="block font-semibold">{r.displayName || r.email || r.id.slice(0, 8)}</span>
            <span className="block text-xs text-muted-foreground">{r.email} · {r.id.slice(0, 8)}…</span></span>
          ) },
          { key: 'deletedAt', header: 'Deleted', render: (r) => (
            <span className="text-muted-foreground">{r.deletedAt ? new Date(r.deletedAt).toLocaleString() : '—'}</span>
          ) },
          { key: 'reason', header: 'Reason', render: (r) => (
            <span className="text-muted-foreground">{r.reason ?? '—'}</span>
          ) },
          { key: 'kyc', header: 'KYC', render: (r) => (
            <span className="text-xs font-semibold">{r.kycStatus} · T{r.kycTier}</span>
          ) },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['email', 'displayName', 'id']}
        emptyHint={T('adm_deleted_empty', "No soft-deleted users found (status == 'deleted' or deleted == true).")}
      />
    </div>
  );
}
