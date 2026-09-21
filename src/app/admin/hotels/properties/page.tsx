'use client';

/** /admin/hotels/properties — approve/pause/reject properties. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  name: string;
  city_name: string;
  country_code: string;
  stars: number;
  status: string;
  manager_uid: string;
  rating: number;
  rejection_reason: string | null;
}

export default function HotelPropertiesPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>(`/api/admin/hotels/properties?limit=100${status ? `&status=${status}` : ''}`);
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

  const decide = async (id: string, next: string) => {
    let reason: string | undefined;
    if (next === 'rejected') {
      reason = window.prompt('Rejection reason (visible to the manager):') ?? undefined;
      if (!reason?.trim()) {
        setNotice('Rejecting requires a reason.');
        return;
      }
    }
    setNotice(null);
    try {
      await call('/api/admin/hotels/properties', { method: 'POST', body: JSON.stringify({ id, status: next, rejection_reason: reason }) });
      setNotice(`Property ${next}.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Hotels"
        sub="Property approvals, pauses and rejections."
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">All statuses</option>
            {['pending_review', 'live', 'paused', 'rejected', 'draft'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'name', header: 'Property', render: (r) => (
            <span><span className="block font-semibold">{r.name}</span>
            <span className="block text-xs text-muted-foreground">{r.city_name} · {r.country_code} · {'★'.repeat(Math.min(r.stars, 5))} · ★ {Number(r.rating).toFixed(1)}</span></span>
          ) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'manager_uid', header: 'Manager', render: (r) => <span className="font-mono text-xs">{r.manager_uid.slice(0, 8)}…</span> },
          {
            key: '__actions', header: '', render: (r) => (
              <span className="flex flex-wrap gap-1">
                <MotionButton variant="success" size="sm" onClick={() => decide(r.id, 'live')}>Approve</MotionButton>
                <MotionButton variant="outline" size="sm" onClick={() => decide(r.id, 'paused')}>Pause</MotionButton>
                <MotionButton variant="destructive" size="sm" onClick={() => decide(r.id, 'rejected')}>Reject</MotionButton>
              </span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['name', 'city_name', 'manager_uid']}
        emptyHint="No properties in this state."
      />
    </div>
  );
}
