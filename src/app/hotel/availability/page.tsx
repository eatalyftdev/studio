'use client';

/** /hotel/availability — seasonal rates + bulk night edits (manager, Phase 5). */
import * as React from 'react';
import { useAuth } from '@/firebase';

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

const card = 'rounded-2xl border border-border bg-card p-5';

export default function AvailabilityPage() {
  const auth = useAuth();
  const [props, setProps] = React.useState<Array<{ id: string; name: string }>>([]);
  const [rooms, setRooms] = React.useState<Array<{ id: string; name: string }>>([]);
  const [propertyId, setPropertyId] = React.useState('');
  const [roomId, setRoomId] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [rate, setRate] = React.useState({ start: '', end: '', price: '', minStay: '1' });
  const [bulk, setBulk] = React.useState({ start: '', nights: '30', allotted: '', closed: false });

  React.useEffect(() => {
    authed(auth, '/api/hotel/manage/properties')
      .then((j) => setProps(j.items ?? []))
      .catch(() => {});
  }, [auth]);

  React.useEffect(() => {
    if (!propertyId) {
      setRooms([]);
      return;
    }
    authed(auth, `/api/hotel/manage/rooms?propertyId=${propertyId}`)
      .then((j) => setRooms(j.rooms ?? []))
      .catch(() => {});
  }, [auth, propertyId]);

  const nightList = (start: string, n: number): string[] => {
    const out: string[] = [];
    const d = new Date(`${start}T00:00:00Z`);
    for (let i = 0; i < n; i++) {
      out.push(new Date(d.getTime() + i * 86_400_000).toISOString().slice(0, 10));
    }
    return out;
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-xl font-black">Rates & Availability</h1>
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className={card}>
        <div className="grid gap-2 sm:grid-cols-2">
          <select aria-label="Property" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">Property…</option>
            {props.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select aria-label="Room" value={roomId} onChange={(e) => setRoomId(e.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">Room…</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className={card}>
        <h2 className="mb-3 font-bold">Seasonal rate</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          <input aria-label="Start" type="date" value={rate.start} onChange={(e) => setRate({ ...rate, start: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="End" type="date" value={rate.end} onChange={(e) => setRate({ ...rate, end: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Price minor" type="number" min={0} value={rate.price} onChange={(e) => setRate({ ...rate, price: e.target.value })} placeholder="Price" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Min stay" type="number" min={1} value={rate.minStay} onChange={(e) => setRate({ ...rate, minStay: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <button
            onClick={() => {
              setNotice(null);
              authed(auth, '/api/hotel/manage/rates', { room_type_id: roomId, start_date: rate.start, end_date: rate.end, price_minor: Number(rate.price), min_stay: Number(rate.minStay) })
                .then(() => setNotice('Rate plan saved.'))
                .catch((e: Error) => setNotice(e.message));
            }}
            disabled={!roomId}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-fg disabled:opacity-50"
          >
            Save rate
          </button>
        </div>
      </div>

      <div className={card}>
        <h2 className="mb-3 font-bold">Bulk nights (inventory / blackout)</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          <input aria-label="From" type="date" value={bulk.start} onChange={(e) => setBulk({ ...bulk, start: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Nights count" type="number" min={1} max={90} value={bulk.nights} onChange={(e) => setBulk({ ...bulk, nights: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Allotted rooms" type="number" min={0} value={bulk.allotted} onChange={(e) => setBulk({ ...bulk, allotted: e.target.value })} placeholder="Allotted" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <label className="flex h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={bulk.closed} onChange={(e) => setBulk({ ...bulk, closed: e.target.checked })} className="size-4" />
            Blackout
          </label>
          <button
            onClick={() => {
              setNotice(null);
              authed(auth, '/api/hotel/manage/availability', {
                room_type_id: roomId,
                nights: nightList(bulk.start, Math.min(Number(bulk.nights) || 0, 90)),
                allotted: bulk.allotted ? Number(bulk.allotted) : undefined,
                closed: bulk.closed,
              })
                .then((j: { nights: number }) => setNotice(`Updated ${j.nights} nights. Booked counts untouched.`))
                .catch((e: Error) => setNotice(e.message));
            }}
            disabled={!roomId || !bulk.start}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold hover:bg-muted/60 disabled:opacity-50"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
