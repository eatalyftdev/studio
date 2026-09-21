'use client';

/** /admin/hotels/bookings — reservations + cancel/dispute/resolve/refund. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  code: string;
  check_in: string;
  check_out: string;
  guests: number;
  guest_name: string;
  total_minor: number;
  currency: string;
  status: string;
  user_uid: string;
  property_id: string;
}

export default function HotelBookingsPage() {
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
      const j = await call<{ items: Row[] }>(`/api/admin/hotels/bookings?limit=200${status ? `&status=${status}` : ''}`);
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

  const act = async (id: string, action: 'cancel' | 'dispute' | 'resolve' | 'refund', detail?: string) => {
    if ((action === 'cancel' || action === 'refund') && !window.confirm(`${action} this booking?${action === 'refund' ? ' Full refund + payout cancelled.' : ''}`)) return;
    setNotice(null);
    try {
      await call('/api/admin/hotels/bookings', { method: 'POST', body: JSON.stringify({ id, action, detail }) });
      setNotice(`Booking ${action} done.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Hotel Bookings"
        sub="Cancel, dispute, resolve and refund. Refunds move money (payouts permission)."
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">All statuses</option>
            {['confirmed', 'checked_in', 'completed', 'cancelled', 'disputed', 'refunded'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'code', header: 'Voucher', render: (r) => <span className="font-mono text-xs font-bold">{r.code}</span> },
          { key: 'check_in', header: 'Stay', render: (r) => <span className="text-xs">{r.check_in} → {r.check_out} · {r.guests}g</span> },
          { key: 'guest_name', header: 'Guest', render: (r) => <span className="text-xs">{r.guest_name}</span> },
          { key: 'total_minor', header: 'Total', render: (r) => <span className="font-bold">{r.total_minor.toLocaleString()} {r.currency}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: '__actions', header: '', render: (r) => (
              <span className="flex flex-wrap gap-1">
                <MotionButton variant="outline" size="sm" onClick={() => act(r.id, 'dispute', 'admin dispute')}>Dispute</MotionButton>
                <MotionButton variant="outline" size="sm" onClick={() => act(r.id, 'resolve')}>Resolve</MotionButton>
                <MotionButton variant="outline" size="sm" onClick={() => act(r.id, 'cancel')}>Cancel</MotionButton>
                <MotionButton variant="destructive" size="sm" onClick={() => act(r.id, 'refund')}>Refund</MotionButton>
              </span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['code', 'guest_name', 'user_uid']}
        emptyHint="No bookings in this state."
      />
    </div>
  );
}
