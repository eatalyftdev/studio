'use client';

/** /admin/otp/blocks — active blocks with live countdowns + unblock. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Row {
  id: string;
  subject_type: string;
  subject_value: string;
  reason: string;
  blocked_until: string;
  strike_count: number;
  active: boolean;
  retryAfterSec: number;
}

function fmt(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function OtpBlocksPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [, setTick] = React.useState(0);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>('/api/admin/otp/blocks?limit=200');
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
    const t = window.setInterval(() => setTick((x) => x + 1), 5000);
    return () => window.clearInterval(t);
  }, [load]);

  const live = (r: Row) => r.active
    ? Math.max(0, Math.ceil((new Date(r.blocked_until).getTime() - Date.now()) / 1000))
    : 0;

  return (
    <div>
      <AdminPageHeader title="Blocked Numbers & IPs" sub="Strikes escalate 1h → 6h → 24h. Unblocking is audited." />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'subject_type', header: 'Subject', render: (r) => (
            <span><span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase">{r.subject_type}</span>
            <span className="ml-2 font-mono text-xs">{r.subject_type === 'phone' ? `${r.subject_value.slice(0, 12)}…` : r.subject_value}</span></span>
          ) },
          { key: 'reason', header: 'Reason', render: (r) => <span className="text-xs text-muted-foreground">{r.reason}</span> },
          { key: 'strike_count', header: 'Strikes', render: (r) => <span className="font-bold">{r.strike_count}</span> },
          { key: 'active', header: 'State', render: (r) => <StatusBadge status={live(r) > 0 ? 'blocked' : 'expired'} /> },
          { key: 'retryAfterSec', header: 'Remaining', render: (r) => (
            <span className="font-mono text-xs tabular-nums">{live(r) > 0 ? fmt(live(r)) : '—'}</span>
          ) },
          {
            key: '__unblock', header: '', render: (r) => (
              live(r) > 0 ? (
                <MotionButton
                  variant="outline" size="sm"
                  onClick={() => {
                    call('/api/admin/otp/blocks', { method: 'POST', body: JSON.stringify({ action: 'unblock', subjectType: r.subject_type, subjectValue: r.subject_value }) })
                      .then(() => {
                        setNotice('Unblocked.');
                        load().catch(() => {});
                      })
                      .catch((e: Error) => setNotice(e.message));
                  }}
                >
                  Unblock
                </MotionButton>
              ) : <span className="text-xs text-muted-foreground">lapsed</span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['subject_type', 'subject_value', 'reason']}
        emptyHint="Nobody blocked. Floods, abuse and anomalies land here."
      />
    </div>
  );
}
