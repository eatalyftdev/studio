'use client';

/** /hotel/property — property setup + rooms (manager console, Phase 5). */
import * as React from 'react';
import { useAuth } from '@/firebase';

interface Property {
  id: string;
  name: string;
  status: string;
  city_name: string;
  stars: number;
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

const card = 'rounded-2xl border border-border bg-card p-5';

export default function PropertyPage() {
  const auth = useAuth();
  const [items, setItems] = React.useState<Property[]>([]);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ name: '', city_name: '', address: '', stars: '3', description: '' });
  const [room, setRoom] = React.useState({ property_id: '', name: '', capacity: '2', base_price_minor: '', total_rooms: '5' });

  const load = React.useCallback(async () => {
    try {
      const j = await authed(auth, '/api/hotel/manage/properties');
      setItems(j.items ?? []);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  }, [auth]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h1 className="text-xl font-black">My Properties</h1>
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className={card}>
        <h2 className="mb-3 font-bold">New / edit property (edits keep it in draft until re-approved)</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <input aria-label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Grand Hôtel" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="City" value={form.city_name} onChange={(e) => setForm({ ...form, city_name: e.target.value })} placeholder="Douala" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Stars" type="number" min={0} max={5} value={form.stars} onChange={(e) => setForm({ ...form, stars: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <textarea aria-label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="w-full rounded-xl border border-border bg-background p-3 text-sm sm:col-span-2" />
          <button
            onClick={() => {
              setNotice(null);
              authed(auth, '/api/hotel/manage/properties', { ...form, stars: Number(form.stars), country_code: 'CM', status: 'pending_review' })
                .then(() => {
                  setNotice('Submitted for review.');
                  setForm({ name: '', city_name: '', address: '', stars: '3', description: '' });
                  load().catch(() => {});
                })
                .catch((e: Error) => setNotice(e.message));
            }}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-fg sm:col-span-2"
          >
            Save & submit for review
          </button>
        </div>
      </div>

      <div className={card}>
        <h2 className="mb-3 font-bold">Add room type</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <select aria-label="Property" value={room.property_id} onChange={(e) => setRoom({ ...room, property_id: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">Property…</option>
            {items.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <input aria-label="Room name" value={room.name} onChange={(e) => setRoom({ ...room, name: e.target.value })} placeholder="Deluxe Double" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Capacity" type="number" min={1} max={16} value={room.capacity} onChange={(e) => setRoom({ ...room, capacity: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Base price (minor)" type="number" min={0} value={room.base_price_minor} onChange={(e) => setRoom({ ...room, base_price_minor: e.target.value })} placeholder="25000" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input aria-label="Total rooms" type="number" min={1} value={room.total_rooms} onChange={(e) => setRoom({ ...room, total_rooms: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <button
            onClick={() => {
              setNotice(null);
              authed(auth, '/api/hotel/manage/rooms', {
                property_id: room.property_id, name: room.name, capacity: Number(room.capacity),
                base_price_minor: Number(room.base_price_minor), total_rooms: Number(room.total_rooms),
              })
                .then(() => setNotice('Room saved.'))
                .catch((e: Error) => setNotice(e.message));
            }}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold hover:bg-muted/60"
          >
            Save room
          </button>
        </div>
      </div>

      <div className={card}>
        <h2 className="mb-2 font-bold">Properties ({items.length})</h2>
        {items.map((p) => (
          <div key={p.id} className="flex items-center justify-between border-t border-border/50 py-2 text-sm">
            <span><span className="font-bold">{p.name}</span> <span className="text-muted-foreground">· {p.city_name} · {'★'.repeat(Math.min(p.stars, 5))}</span></span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold">{p.status}</span>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-muted-foreground">No properties yet.</p>}
      </div>
    </div>
  );
}
