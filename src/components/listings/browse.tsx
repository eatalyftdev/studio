'use client';

/** PWA listings browse (Phase 4): location-scoped, converted display prices. */
import * as React from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';

interface Item {
  id: string;
  title: string;
  kind: string;
  price_minor: number;
  currency: string;
  city_name: string;
  country_code: string;
  views: number;
  rating_avg?: number;
  rating_count?: number;
  photos: Array<{ url: string }>;
  converted_minor?: number;
  converted_currency?: string;
  approximate?: boolean;
}

const KINDS = ['', 'rent', 'sale', 'wanted', 'hotel', 'other'];

export function ListingsBrowse() {
  const { language } = useTranslation();
  const { currency, country, formatXaf } = useCurrency();
  const locale = language === 'fr' ? 'fr-CM' : 'en-CM';
  const [items, setItems] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [kind, setKind] = React.useState('');
  const [q, setQ] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ limit: '48', currency });
      if (kind) p.set('kind', kind);
      if (country) p.set('country', country);
      if (q.trim()) p.set('q', q.trim());
      const res = await fetch(`/api/listings?${p}`, { cache: 'no-store' });
      if (res.ok) {
        const j = await res.json();
        setItems(j.items ?? []);
      }
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, [kind, country, currency, q]);

  React.useEffect(() => {
    const t = window.setTimeout(() => load().catch(() => {}), 350);
    return () => window.clearTimeout(t);
  }, [load]);

  const priceOf = (i: Item): string => {
    if (i.converted_minor && i.converted_currency) {
      const dec = i.converted_currency === 'XAF' || i.converted_currency === 'XOF' ? 0 : 2;
      const major = i.converted_minor / 10 ** dec;
      try {
        return new Intl.NumberFormat(locale, { style: 'currency', currency: i.converted_currency }).format(major);
      } catch {
        return `${major.toLocaleString()} ${i.converted_currency}`;
      }
    }
    if (i.currency === 'XAF') return formatXaf(i.price_minor);
    const dec = i.currency === 'XOF' ? 0 : 2;
    const major = i.price_minor / 10 ** dec;
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: i.currency }).format(major);
    } catch {
      return `${major.toLocaleString()} ${i.currency}`;
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-black tracking-tight">Homes, land & rentals</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Showing {country ?? 'everywhere'} · prices in {currency}
        {items.some((i) => i.approximate) ? ' (converted, approximate — original on detail)' : ''}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search…"
          aria-label="Search listings"
          className="h-11 min-w-[200px] flex-1 rounded-xl border border-border bg-background px-4 text-sm"
        />
        <div className="flex gap-1.5" role="tablist" aria-label="Kind">
          {KINDS.map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`h-11 rounded-full px-4 text-sm font-semibold transition-colors ${kind === k ? 'bg-brand text-brand-fg' : 'bg-muted/50 text-muted-foreground hover:text-foreground'}`}
            >
              {k === '' ? (language === 'fr' ? 'Tous' : 'All') : k}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4" aria-busy="true" aria-label="Loading">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">No listings here yet. Try another market or check back soon.</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {items.map((i) => (
            <Link
              key={i.id}
              href={`/listings/${i.id}`}
              className="group overflow-hidden rounded-2xl border border-border bg-card transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <div className="aspect-[4/3] bg-muted">
                {i.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.photos[0].url} alt={i.title} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl" aria-hidden="true">🏠</div>
                )}
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-bold">{i.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{i.city_name} · {i.kind}</p>
                {(i.rating_count ?? 0) > 0 && (
                  <p className="mt-0.5 text-xs font-bold" aria-label={`Rated ${Number(i.rating_avg ?? 0).toFixed(1)} from ${i.rating_count} reviews`}>
                    ⭐ {Number(i.rating_avg ?? 0).toFixed(1)} <span className="font-normal text-muted-foreground">({i.rating_count})</span>
                  </p>
                )}
                <p className="mt-1 text-sm font-black text-brand">{priceOf(i)}</p>
                {i.approximate && <p className="text-[10px] text-muted-foreground">≈ original {i.price_minor.toLocaleString()} {i.currency}</p>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default ListingsBrowse;
