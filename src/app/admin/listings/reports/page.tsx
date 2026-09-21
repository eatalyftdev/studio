'use client';

/** /admin/listings/reports — abuse queue with retire option. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  listing_id: string;
  reporter_uid: string;
  reason: string;
  detail: string;
  status: string;
  created_at: string;
}

export default function ReportsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('open');
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>(`/api/admin/listings/reports?status=${status}&limit=200`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, status]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const resolve = async (id: string, next: 'reviewing' | 'resolved' | 'dismissed', retireListing = false) => {
    setNotice(null);
    try {
      await call('/api/admin/listings/reports', { method: 'POST', body: JSON.stringify({ id, status: next, retireListing }) });
      setNotice(retireListing ? 'Resolved + listing retired.' : `Marked ${next}.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Reports & Abuse"
        sub="User reports on listings. Resolving can retire the listing in one step."
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Queue" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            {['open', 'reviewing', 'resolved', 'dismissed'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'reason', header: 'Report', render: (r) => (
            <span><span className="block font-semibold">{r.reason}</span>
            {r.detail && <span className="block max-w-xs truncate text-xs text-muted-foreground">{r.detail}</span>}</span>
          ) },
          { key: 'listing_id', header: 'Listing', render: (r) => <span className="font-mono text-xs">{r.listing_id.slice(0, 8)}…</span> },
          { key: 'reporter_uid', header: 'Reporter', render: (r) => <span className="font-mono text-xs">{r.reporter_uid.slice(0, 8)}…</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: '__actions', header: '', render: (r) => (
              <span className="flex flex-wrap gap-1">
                <MotionButton variant="outline" size="sm" onClick={() => resolve(r.id, 'reviewing')}>Review</MotionButton>
                <MotionButton variant="outline" size="sm" onClick={() => resolve(r.id, 'dismissed')}>Dismiss</MotionButton>
                <MotionButton variant="destructive" size="sm" onClick={() => resolve(r.id, 'resolved', true)}>Resolve + retire</MotionButton>
              </span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['reason', 'detail', 'listing_id']}
        emptyHint="Abuse queue is clear."
      />
    </div>
  );
}
