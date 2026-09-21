'use client';

/** /admin/realtors — realtor management (status + live counts). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  uid: string;
  email?: string | null;
  agencyName?: string | null;
  role?: string | null;
  status?: string | null;
  cityName?: string | null;
  kycStatus?: string | null;
  liveCount: number;
}

export default function RealtorsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>('/api/admin/realtors?limit=200');
      setRows(j.items.map((r) => ({ ...r, id: r.uid })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const flip = async (uid: string, status: 'active' | 'suspended') => {
    setNotice(null);
    try {
      await call('/api/admin/realtors', { method: 'POST', body: JSON.stringify({ uid, status }) });
      setNotice(`Realtor ${status}. Their listings stay put; publishing re-checks status.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader title="Realtors" sub="Roles, KYC state, live counts. Suspending blocks new publishes immediately." />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'agencyName', header: 'Realtor', render: (r) => (
            <span><span className="block font-semibold">{String(r.agencyName ?? r.email ?? r.uid.slice(0, 8))}</span>
            <span className="block text-xs text-muted-foreground">{r.role ?? 'realtor'} · {r.cityName ?? ''}</span></span>
          ) },
          { key: 'status', header: 'Account', render: (r) => <StatusBadge status={String(r.status ?? 'active')} /> },
          { key: 'kycStatus', header: 'KYC', render: (r) => <span className="text-xs font-semibold">{String(r.kycStatus ?? '—')}</span> },
          { key: 'liveCount', header: 'Live', render: (r) => <span className="font-bold">{r.liveCount}</span> },
          {
            key: '__toggle', header: '', render: (r) => (
              <MotionButton variant="outline" size="sm" onClick={() => flip(r.uid, r.status === 'suspended' ? 'active' : 'suspended')}>
                {r.status === 'suspended' ? 'Unsuspend' : 'Suspend'}
              </MotionButton>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['agencyName', 'email', 'uid', 'cityName']}
        emptyHint="No realtor profiles yet — they appear after app onboarding."
      />
    </div>
  );
}
