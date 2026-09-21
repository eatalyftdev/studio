'use client';

/** /hotel/reservations — bookings + check-in/out/cancel (manager, Phase 5). */
import * as React from 'react';
import { useAuth } from '@/firebase';

interface Booking {
  id: string;
  code: string;
  check_in: string;
  check_out: string;
  guests: number;
  guest_name: string;
  guest_phone: string;
  total_minor: number;
  currency: string;
  status: string;
}

async function authed(auth: ReturnType<typeof useAuth>, path: string, body?: unknown) {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) throw new Error('Sign in as a hotel manager.');
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.message || j.error || 'Request failed.');
  return j;
}

export default function ReservationsPage() {
  const auth = useAuth();
  const [rows, setRows] = React.useState<Booking[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await authed(auth, '/api/hotel/manage/bookings');
      setRows(j.items ?? []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [auth]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const act = async (bookingId: string, action: 'check_in' | 'check_out' | 'complete' | 'cancel') => {
    setNotice(null);
    try {
      await authed(auth, '/api/hotel/manage/bookings', { bookingId, action });
      setNotice(`Booking ${action.replace('_', ' ')} done.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-xl font-black">Reservations</h1>
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" aria-busy="true" aria-label="Loading" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reservations yet.</p>
      ) : (
        rows.map((b) => (
          <div key={b.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-bold">{b.guest_name} <span className="font-mono text-xs text-muted-foreground">{b.code}</span></p>
                <p className="text-xs text-muted-foreground">{b.check_in} → {b.check_out} · {b.guests} guest(s) · {b.guest_phone} · {b.status}</p>
              </div>
              <p className="font-black">{b.total_minor.toLocaleString()} {b.currency}</p>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {b.status === 'confirmed' && (
                <button onClick={() => act(b.id, 'check_in')} className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-fg">Check in</button>
              )}
              {b.status === 'checked_in' && (
                <button onClick={() => act(b.id, 'check_out')} className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-fg">Check out</button>
              )}
              {['confirmed', 'checked_in'].includes(b.status) && (
                <button onClick={() => act(b.id, 'cancel')} className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted/60">Cancel stay</button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
