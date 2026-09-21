'use client';

/** /hotel/earnings — paid/payable/pending + payout rows (manager, Phase 5). */
import * as React from 'react';
import { useAuth } from '@/firebase';

function money(minor: number, ccy = 'XAF'): string {
  const major = minor / (ccy === 'XAF' || ccy === 'XOF' ? 1 : 100);
  try {
    return new Intl.NumberFormat('fr-CM', { style: 'currency', currency: ccy }).format(major);
  } catch {
    return `${major.toLocaleString()} ${ccy}`;
  }
}

export default function EarningsPage() {
  const auth = useAuth();
  const [data, setData] = React.useState<{ paid: number; payable: number; pending: number; payouts: Array<{ booking_id: string; amount_minor: number; currency: string; status: string; paid_at: string | null }> } | null>(null);

  React.useEffect(() => {
    (async () => {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const res = await fetch('/api/hotel/manage/earnings', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (res.ok) setData(await res.json());
    })().catch(() => {});
  }, [auth]);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-xl font-black">Earnings</h1>
      <p className="text-sm text-muted-foreground">Bookings pay out after guest check-in. Pending becomes payable automatically.</p>
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Paid', value: data?.paid ?? 0 },
          { label: 'Payable', value: data?.payable ?? 0 },
          { label: 'Pending', value: data?.pending ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs font-bold uppercase text-muted-foreground">{k.label}</p>
            <p className="mt-1 text-xl font-black">{money(k.value)}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-2 font-bold">Payouts ({data?.payouts.length ?? 0})</h2>
        {(data?.payouts ?? []).map((p, i) => (
          <div key={i} className="flex items-center justify-between border-t border-border/50 py-2 text-sm">
            <span className="font-mono text-xs text-muted-foreground">{p.booking_id.slice(0, 8)}…</span>
            <span className="font-bold">{money(p.amount_minor, p.currency)}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold">{p.status}</span>
          </div>
        ))}
        {(data?.payouts.length ?? 0) === 0 && <p className="text-sm text-muted-foreground">No payouts yet.</p>}
      </div>
    </div>
  );
}
