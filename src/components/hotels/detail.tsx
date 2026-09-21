'use client';

/** PWA property page: gallery, rooms/rates, policies, reviews, booking. */
import * as React from 'react';
import Link from 'next/link';
import { useAuth } from '@/firebase';

interface Room {
  id: string;
  name: string;
  capacity: number;
  beds: string;
  subtotalMinor?: number;
  available?: boolean;
  nightly?: Array<{ night: string; priceMinor: number }>;
  currency?: string;
}

interface Detail {
  property: { id: string; name: string; stars: number; rating: number; review_count: number; city_name: string; country_code: string; description: string; amenities: string[]; photos: Array<{ url: string }>; free_cancellation: boolean };
  rooms: Room[];
  reviews: Array<{ rating: number; title: string; body: string; reply: string | null; created_at: string }>;
  cancellationPolicies: Array<{ hours_before: number; refund_pct: number }>;
}

function money(minor: number, ccy = 'XAF'): string {
  const major = minor / (ccy === 'XAF' || ccy === 'XOF' ? 1 : 100);
  try {
    return new Intl.NumberFormat('fr-CM', { style: 'currency', currency: ccy }).format(major);
  } catch {
    return `${major.toLocaleString()} ${ccy}`;
  }
}

export function HotelDetail({ id, checkIn, checkOut, guests }: { id: string; checkIn: string; checkOut: string; guests: number }) {
  const auth = useAuth();
  const [data, setData] = React.useState<Detail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [roomId, setRoomId] = React.useState<string | null>(null);
  const [guestName, setGuestName] = React.useState('');
  const [guestPhone, setGuestPhone] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [working, setWorking] = React.useState(false);
  const [photo, setPhoto] = React.useState(0);

  React.useEffect(() => {
    fetch(`/api/hotels/${id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setData(j))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id, checkIn, checkOut, guests]);

  const book = async () => {
    const room = data?.rooms.find((r) => r.id === roomId);
    if (!room) {
      setNotice('Pick a room first.');
      return;
    }
    setWorking(true);
    setNotice(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error('Sign in to book.');
      const idem = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`) as string;
      // 1. Hold.
      const holdRes = await fetch('/api/hotels/hold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ propertyId: id, roomTypeId: room.id, checkIn, checkOut, guests }),
      });
      const hold = await holdRes.json().catch(() => ({}));
      if (!holdRes.ok) throw new Error(hold.message || hold.error || 'No availability.');
      // 2. Confirm + charge.
      const bookRes = await fetch('/api/hotels/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ holdId: hold.holdId, guestName, guestPhone, idempotencyKey: idem }),
      });
      const booked = await bookRes.json().catch(() => ({}));
      if (!bookRes.ok) throw new Error(booked.message || booked.error || 'Booking failed.');
      setNotice(`Confirmed! Voucher ${(booked.booking as { code: string }).code} — see My Trips.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Booking failed.');
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10" aria-busy="true" aria-label="Loading">
        <div className="h-72 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center">
        <p className="text-muted-foreground">Property not found.</p>
        <Link href="/hotels" className="mt-2 inline-block font-semibold text-brand hover:underline">Back to search</Link>
      </div>
    );
  }

  const p = data.property;
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/hotels" className="text-sm font-semibold text-muted-foreground hover:text-foreground">← Search</Link>
      <div className="mt-3 overflow-hidden rounded-3xl border border-border bg-card">
        {p.photos?.[photo] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photos[photo].url} alt={p.name} className="aspect-[16/9] w-full object-cover" />
        ) : (
          <div className="flex aspect-[16/9] items-center justify-center bg-muted text-6xl" aria-hidden="true">🏨</div>
        )}
        {p.photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto p-3">
            {p.photos.map((ph, i) => (
              <button key={i} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}
                className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 ${i === photo ? 'border-brand' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ph.url} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight">{p.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {'★'.repeat(Math.min(p.stars, 5))} · ★ {Number(p.rating).toFixed(1)} ({p.review_count}) · {p.city_name}
            {p.free_cancellation && <span className="ml-2 font-semibold text-success">Free cancellation</span>}
          </p>
        </div>
      </div>
      {p.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{p.description}</p>}
      {p.amenities.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {p.amenities.map((a) => (
            <span key={a} className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{a}</span>
          ))}
        </div>
      )}

      <h2 className="mt-6 text-lg font-black">Rooms · {checkIn} → {checkOut} · {guests} guest(s)</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {data.rooms.map((r) => (
          <button
            key={r.id}
            onClick={() => setRoomId(r.id)}
            aria-pressed={roomId === r.id}
            disabled={r.available === false}
            className={`rounded-2xl border p-4 text-left transition-colors ${roomId === r.id ? 'border-brand bg-brand-soft/40' : 'border-border bg-card'} ${r.available === false ? 'opacity-50' : ''}`}
          >
            <p className="font-bold">{r.name} <span className="text-xs font-semibold text-muted-foreground">sleeps {r.capacity}</span></p>
            <p className="text-xs text-muted-foreground">{r.beds}</p>
            <p className="mt-1 text-lg font-black text-brand">
              {r.subtotalMinor != null ? money(r.subtotalMinor, r.currency ?? 'XAF') : money(Number((r as unknown as { base_price_minor: number }).base_price_minor ?? 0), r.currency ?? 'XAF')}
              <span className="text-xs font-semibold text-muted-foreground"> total</span>
            </p>
            {r.available === false && <p className="text-xs font-bold text-error">Sold out these dates</p>}
          </button>
        ))}
        {data.rooms.length === 0 && <p className="text-sm text-muted-foreground">No rooms fit {guests} guest(s).</p>}
      </div>

      <div className="mt-6 rounded-2xl border border-border p-5">
        <h2 className="font-bold">Guest details</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" aria-label="Guest name" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          <input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} placeholder="Phone" aria-label="Guest phone" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" />
        </div>
        <button onClick={book} disabled={working || !roomId || !guestName.trim() || !guestPhone.trim()}
          className="mt-3 inline-flex h-12 items-center rounded-xl bg-brand px-6 text-sm font-bold text-brand-fg disabled:opacity-50">
          {working ? 'Booking…' : 'Book & pay with EataPay'}
        </button>
        {notice && <p className="mt-2 text-sm">{notice}</p>}
        <p className="mt-2 text-xs text-muted-foreground">
          Cancel policy: {data.cancellationPolicies.length > 0
            ? data.cancellationPolicies.map((c) => `${c.refund_pct}% ≥${c.hours_before}h`).join(' · ')
            : '100% ≥48h · 50% ≥24h · 0% after'}.
        </p>
      </div>

      <h2 className="mt-6 text-lg font-black">Reviews ({data.reviews.length})</h2>
      <div className="mt-2 space-y-3">
        {data.reviews.map((r, i) => (
          <div key={i} className="rounded-2xl border border-border p-4">
            <p className="text-sm font-bold">★ {r.rating} · {r.title}</p>
            <p className="mt-1 text-sm">{r.body}</p>
            {r.reply && <p className="mt-2 rounded-xl bg-muted/50 p-3 text-sm"><span className="font-bold">Manager: </span>{r.reply}</p>}
            <p className="mt-1 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</p>
          </div>
        ))}
        {data.reviews.length === 0 && <p className="text-sm text-muted-foreground">No reviews yet — completed stays only.</p>}
      </div>
    </div>
  );
}

export default HotelDetail;
