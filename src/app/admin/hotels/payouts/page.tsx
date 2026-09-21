'use client';

/** /admin/hotels/payouts — payable queue + mark-paid + commission %. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface Row {
  id: string;
  manager_uid: string;
  booking_id: string;
  amount_minor: number;
  currency: string;
  status: string;
  paid_at: string | null;
}

export default function HotelPayoutsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [commission, setCommission] = React.useState(10);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('payable');
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[]; commissionPct: number }>(`/api/admin/hotels/payouts?limit=200${status ? `&status=${status}` : ''}`);
      setRows(j.items);
      setCommission(j.commissionPct);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, status]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title="Hotel Payouts"
        sub="Payable after guest check-in. Marking paid records the ledger movement."
        actions={
          <>
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
              <option value="">All</option>
              {['pending', 'payable', 'paid', 'cancelled'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <span className="flex items-center gap-1 text-sm">
              <Input aria-label="Commission percent" type="number" min={0} max={90} value={commission}
                onChange={(e) => setCommission(Number(e.target.value))}
                onBlur={() => {
                  call('/api/admin/hotels/payouts', { method: 'POST', body: JSON.stringify({ commissionPct: commission }) })
                    .then(() => setNotice(`Commission set to ${commission}% (applies to new bookings).`))
                    .catch((e: Error) => setNotice(e.message));
                }}
                className="h-11 w-20 rounded-xl" />
              <span className="text-muted-foreground">% fee</span>
            </span>
          </>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'booking_id', header: 'Booking', render: (r) => <span className="font-mono text-xs">{r.booking_id.slice(0, 8)}…</span> },
          { key: 'manager_uid', header: 'Manager', render: (r) => <span className="font-mono text-xs">{r.manager_uid.slice(0, 8)}…</span> },
          { key: 'amount_minor', header: 'Amount', render: (r) => <span className="font-bold">{r.amount_minor.toLocaleString()} {r.currency}</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: '__pay', header: '', render: (r) => (
              ['payable', 'pending'].includes(r.status) ? (
                <MotionButton
                  variant="primary" size="sm"
                  onClick={() => {
                    if (!window.confirm(`Mark ${r.amount_minor.toLocaleString()} ${r.currency} as paid?`)) return;
                    call('/api/admin/hotels/payouts', { method: 'POST', body: JSON.stringify({ id: r.id, action: 'pay' }) })
                      .then(() => load())
                      .catch((e: Error) => setNotice(e.message));
                  }}
                >
                  Mark paid
                </MotionButton>
              ) : <span className="text-xs text-muted-foreground">{r.paid_at ? new Date(r.paid_at).toLocaleDateString() : '—'}</span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['booking_id', 'manager_uid']}
        emptyHint="Payout queue is clear."
      />
    </div>
  );
}
