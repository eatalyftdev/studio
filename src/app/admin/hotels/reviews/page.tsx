'use client';

/** /admin/hotels/reviews — review moderation + open disputes. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Review {
  id: string;
  rating: number;
  title: string;
  body: string;
  status: string;
  created_at: string;
}

interface Dispute {
  id: string;
  code: string;
  status: string;
  dispute_note: string;
}

export default function HotelReviewsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Review[]>([]);
  const [disputes, setDisputes] = React.useState<Dispute[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Review[]; disputes: Dispute[] }>('/api/admin/hotels/reviews?limit=200');
      setRows(j.items);
      setDisputes(j.disputes);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const hide = async (id: string, status: 'live' | 'hidden') => {
    setNotice(null);
    try {
      await call('/api/admin/hotels/reviews', { method: 'POST', body: JSON.stringify({ id, status }) });
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4">
      <AdminPageHeader title="Reviews & Disputes" sub="Completed-stay reviews only. Hide abusive ones; disputes resolve in Bookings." />
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      {disputes.length > 0 && (
        <div className="rounded-2xl border border-warning/30 bg-warning-soft/40 p-4">
          <h2 className="mb-2 text-sm font-bold">Open disputes ({disputes.length})</h2>
          {disputes.map((d) => (
            <p key={d.id} className="text-sm">
              <span className="font-mono font-bold">{d.code}</span> — {d.dispute_note || 'no note'}
            </p>
          ))}
        </div>
      )}
      <AdminTable<Review>
        columns={[
          { key: 'rating', header: '★', render: (r) => <span className="font-bold">{r.rating}</span> },
          { key: 'title', header: 'Review', render: (r) => (
            <span><span className="block font-semibold">{r.title || '(no title)'}</span>
            <span className="block max-w-md truncate text-xs text-muted-foreground">{r.body}</span></span>
          ) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'created_at', header: 'When', render: (r) => <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span> },
          {
            key: '__mod', header: '', render: (r) => (
              r.status === 'live'
                ? <MotionButton variant="outline" size="sm" onClick={() => hide(r.id, 'hidden')}>Hide</MotionButton>
                : <MotionButton variant="outline" size="sm" onClick={() => hide(r.id, 'live')}>Restore</MotionButton>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['title', 'body']}
        emptyHint="No reviews yet."
      />
    </div>
  );
}
