'use client';

/** /admin/otp/analytics — success, cost, failures, spend alerts. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable } from '@/components/admin/admin-ui';

interface Analytics {
  windowDays: number;
  sends: number;
  verified: number;
  verifyRate: number;
  failed: number;
  expired: number;
  delivered: number;
  deliveryRate: number;
  estCostUsd: number;
  spendCap: number;
  byStatus: Array<{ key: string; count: number }>;
  byChannel: Array<{ key: string; count: number }>;
  byCountry: Array<{ key: string; count: number }>;
  byDelivery: Array<{ key: string; count: number }>;
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-bold uppercase text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Array<{ key: string; count: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-2 text-sm font-bold">{title}</h2>
      {rows.length === 0 && <p className="text-xs text-muted-foreground">No data.</p>}
      {rows.slice(0, 12).map((r) => (
        <div key={r.key} className="mb-1.5">
          <div className="flex justify-between text-xs">
            <span className="font-mono">{r.key}</span>
            <span className="font-bold">{r.count}</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted">
            <div className="h-1.5 rounded-full bg-brand" style={{ width: `${Math.round((r.count / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function OtpAnalyticsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [data, setData] = React.useState<Analytics | null>(null);
  const [days, setDays] = React.useState(7);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await call<Analytics>(`/api/admin/otp/analytics?days=${days}`));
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
    <div className="space-y-4">
      <AdminPageHeader
        title="OTP Analytics"
        sub="Verify rate, delivery, cost and failure mix. Spend alerts fire from the sender."
        actions={
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Window" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            {[1, 7, 30].map((d) => (
              <option key={d} value={d}>Last {d} day{d > 1 ? 's' : ''}</option>
            ))}
          </select>
        }
      />
      {error && <p className="rounded-xl border border-error/30 bg-error-soft px-4 py-3 text-sm font-semibold text-error">{error}</p>}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Sends" value={String(data.sends)} sub={`${data.verified} verified (${data.verifyRate}%)`} />
            <Stat label="Delivered" value={`${data.deliveryRate}%`} sub={`${data.delivered} of ${data.sends}`} />
            <Stat label="Est. cost" value={`$${data.estCostUsd}`} sub={`cap ${data.spendCap}/day`} />
            <Stat label="Failed / expired" value={`${data.failed} / ${data.expired}`} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Breakdown title="By country" rows={data.byCountry} />
            <Breakdown title="By status" rows={data.byStatus} />
            <Breakdown title="By channel" rows={data.byChannel} />
            <Breakdown title="By delivery" rows={data.byDelivery} />
          </div>
        </>
      )}
    </div>
  );
}
