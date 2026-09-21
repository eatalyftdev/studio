'use client';

/** PWA My Trips: upcoming / past / cancelled + voucher codes + cancel + review. */
import * as React from 'react';
import Link from 'next/link';
import { useAuth } from '@/firebase';

interface Trip {
  id: string;
  code: string;
  check_in: string;
  check_out: string;
  guests: number;
  total_minor: number;
  currency: string;
  status: string;
  hotel_properties?: { name: string; city_name: string } | null;
}

function money(minor: number, ccy: string): string {
  const major = minor / (ccy === 'XAF' || ccy === 'XOF' ? 1 : 100);
  try {
    return new Intl.NumberFormat('fr-CM', { style: 'currency', currency: ccy }).format(major);
  } catch {
    return `${major.toLocaleString()} ${ccy}`;
  }
}

export function Trips() {
  const auth = useAuth();
  const [groups, setGroups] = React.useState<{ upcoming: Trip[]; past: Trip[]; cancelled: Trip[] } | null>(null);
  const [tab, setTab] = React.useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [review, setReview] = React.useState<Record<string, { rating: number; body: string }>>({});

  const load = React.useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const res = await fetch('/api/hotels/trips', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (res.ok) setGroups(await res.json());
  }, [auth]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const authed = async (path: string, body: unknown) => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) throw new Error('Sign in to continue.');
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.message || j.error || 'Request failed.');
    return j;
  };

  const rows = groups?.[tab] ?? [];

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-black tracking-tight">My Trips</h1>
      <div className="mt-4 flex gap-1.5" role="tablist" aria-label="Trips">
        {(['upcoming', 'past', 'cancelled'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`h-10 rounded-full px-4 text-sm font-bold capitalize ${tab === t ? 'bg-brand text-brand-fg' : 'bg-muted/50 text-muted-foreground'}`}>
            {t} ({groups?.[t].length ?? 0})
          </button>
        ))}
      </div>
      {notice && <p className="mt-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="mt-4 space-y-3">
        {!groups && <p className="text-sm text-muted-foreground">Sign in to see your trips.</p>}
        {groups && rows.length === 0 && <p className="text-sm text-muted-foreground">Nothing here. <Link href="/hotels" className="font-semibold text-brand hover:underline">Find a stay →</Link></p>}
        {rows.map((b) => (
          <div key={b.id} className="rounded-3xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-black">{(b.hotel_properties as { name?: string } | undefined)?.name ?? 'Stay'}</p>
                <p className="text-xs text-muted-foreground">{b.check_in} → {b.check_out} · {b.guests} guest(s) · {b.status}</p>
              </div>
              <p className="font-black text-brand">{money(b.total_minor, b.currency)}</p>
            </div>
            <p className="mt-2 inline-block rounded-lg bg-muted px-2.5 py-1 font-mono text-sm font-bold tracking-widest">🎫 {b.code}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {tab === 'upcoming' && (b.status === 'confirmed' || b.status === 'pending') && (
                <button
                  onClick={() => {
                    setNotice(null);
                    authed(`/api/hotels/bookings/${b.id}/cancel`, {})
                      .then((j: { refundMinor: number }) => {
                        setNotice(`Cancelled — refund ${money(j.refundMinor, b.currency)}.`);
                        load().catch(() => {});
                      })
                      .catch((e: Error) => setNotice(e.message));
                  }}
                  className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted/60"
                >
                  Cancel (policy applies)
                </button>
              )}
              {tab === 'past' && (
                <span className="flex flex-wrap items-center gap-2">
                  <select
                    value={review[b.id]?.rating ?? 5}
                    onChange={(e) => setReview({ ...review, [b.id]: { rating: Number(e.target.value), body: review[b.id]?.body ?? '' } })}
                    aria-label="Rating"
                    className="h-10 rounded-xl border border-border bg-background px-2 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>{r} ★</option>
                    ))}
                  </select>
                  <input
                    value={review[b.id]?.body ?? ''}
                    onChange={(e) => setReview({ ...review, [b.id]: { rating: review[b.id]?.rating ?? 5, body: e.target.value } })}
                    placeholder="How was it?"
                    aria-label="Review"
                    maxLength={2000}
                    className="h-10 w-48 rounded-xl border border-border bg-background px-3 text-sm"
                  />
                  <button
                    onClick={() => {
                      setNotice(null);
                      authed(`/api/hotels/bookings/${b.id}/review`, { rating: review[b.id]?.rating ?? 5, body: review[b.id]?.body ?? '' })
                        .then(() => setNotice('Review published — thanks!'))
                        .catch((e: Error) => setNotice(e.message));
                    }}
                    className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-fg"
                  >
                    Review
                  </button>
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default Trips;
