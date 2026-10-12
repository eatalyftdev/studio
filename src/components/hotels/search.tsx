'use client';

/** PWA hotel search (Phase 5): destination/dates/guests + filters + sort. */
import * as React from 'react';
import Link from 'next/link';
import { useCurrency } from '@/lib/currency';

interface Hit {
  id: string;
  name: string;
  property_type: string;
  stars: number;
  rating: number;
  review_count: number;
  city_name: string;
  country_code: string;
  amenities: string[];
  photos: Array<{ url: string }>;
  free_cancellation: boolean;
  fromPriceMinor: number | null;
  currency?: string;
  lat: number | null;
  lng: number | null;
}

function todayPlus(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
}

export function HotelSearch() {
  const { currency } = useCurrency();
  const [city, setCity] = React.useState('Douala');
  const [checkIn, setCheckIn] = React.useState(todayPlus(7));
  const [checkOut, setCheckOut] = React.useState(todayPlus(9));
  const [guests, setGuests] = React.useState(2);
  const [stars, setStars] = React.useState(0);
  const [maxPrice, setMaxPrice] = React.useState('');
  const [freeCancel, setFreeCancel] = React.useState(false);
  const [sort, setSort] = React.useState('rating');
  const [items, setItems] = React.useState<Hit[]>([]);
  const [loading, setLoading] = React.useState(false);

  const search = React.useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ city, checkIn, checkOut, guests: String(guests), sort, limit: '24' });
      if (stars > 0) p.set('stars', String(stars));
      if (maxPrice) p.set('maxPrice', maxPrice);
      if (freeCancel) p.set('freeCancel', '1');
      const res = await fetch(`/api/hotels/search?${p}`, { cache: 'no-store' });
      if (res.ok) setItems((await res.json()).items ?? []);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, [city, checkIn, checkOut, guests, stars, maxPrice, freeCancel, sort]);

  React.useEffect(() => {
    search().catch(() => {});
  }, [search]);

  const price = (h: Hit): string => {
    if (h.fromPriceMinor == null) return '—';
    const ccy = h.currency ?? 'XAF';
    const major = h.fromPriceMinor / (ccy === 'XAF' || ccy === 'XOF' ? 1 : 100);
    try {
      return new Intl.NumberFormat('fr-CM', { style: 'currency', currency: ccy }).format(major);
    } catch {
      return `${major.toLocaleString()} ${ccy}`;
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-black tracking-tight">Find your stay</h1>
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-3xl border border-border bg-card p-4 md:grid-cols-6">
        <label className="grid gap-1 text-xs font-bold uppercase text-muted-foreground">Destination
          <input value={city} onChange={(e) => setCity(e.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-normal normal-case text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold uppercase text-muted-foreground">Check-in
          <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold uppercase text-muted-foreground">Check-out
          <input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold uppercase text-muted-foreground">Guests
          <input type="number" min={1} max={16} value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-bold uppercase text-muted-foreground">Max price
          <input type="number" min={0} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder={currency} className="h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
        </label>
        <div className="flex items-end gap-2">
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort" className="h-11 flex-1 rounded-xl border border-border bg-background px-2 text-sm">
            <option value="rating">Top rated</option>
            <option value="price_asc">Price ↑</option>
            <option value="price_desc">Price ↓</option>
          </select>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-3 md:col-span-6">
          <div className="flex gap-1" role="group" aria-label="Stars">
            {[0, 3, 4, 5].map((s) => (
              <button key={s} onClick={() => setStars(s)} aria-pressed={stars === s}
                className={`h-9 rounded-full px-3 text-xs font-bold ${stars === s ? 'bg-brand text-brand-fg' : 'bg-muted/50 text-muted-foreground'}`}>
                {s === 0 ? 'Any ★' : `${s}★+`}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={freeCancel} onChange={(e) => setFreeCancel(e.target.checked)} className="size-4" />
            Free cancellation
          </label>
          <button onClick={search} className="ml-auto inline-flex h-11 items-center rounded-xl bg-brand px-6 text-sm font-bold text-brand-fg">
            {loading ? 'Searching…' : 'Search'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-3xl bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">No stays match — widen dates or destination.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((h) => (
            <Link key={h.id} href={`/hotels/${h.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
              className="group overflow-hidden rounded-3xl border border-border bg-card transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <div className="aspect-[16/10] bg-muted">
                {h.photos?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={h.photos[0].url} alt={h.name} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-5xl" aria-hidden="true">🏨</div>
                )}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-bold">{h.name}</p>
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-red-text">★ {Number(h.rating).toFixed(1)} ({h.review_count})</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{h.property_type} · {'★'.repeat(Math.min(h.stars, 5))} · {h.city_name}</p>
                <p className="mt-2 text-lg font-black text-brand">{price(h)} <span className="text-xs font-semibold text-muted-foreground">/ stay</span></p>
                {h.free_cancellation && <p className="text-xs font-semibold text-success">Free cancellation</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default HotelSearch;
