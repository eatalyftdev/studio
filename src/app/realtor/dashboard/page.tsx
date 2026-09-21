'use client';

/** /realtor/dashboard — workspace overview (Phase: realtor panel). */
import * as React from 'react';
import Link from 'next/link';
import { useAuthedFetch } from '@/hooks/useAuthedFetch';
import { useUser } from '@/firebase';

interface Listing {
  id: string;
  title: string;
  status: string;
  price_minor: number;
  currency: string;
  views: number;
  inquiries: number;
  rating_avg?: number;
  rating_count?: number;
}

export default function RealtorDashboardPage() {
  const api = useAuthedFetch();
  const { user } = useUser();
  const [listings, setListings] = React.useState<Listing[]>([]);
  const [viewings, setViewings] = React.useState<Array<{ id: string }>>([]);
  const [threads, setThreads] = React.useState(0);
  const [rating, setRating] = React.useState<{ rated: boolean; avg: number; count: number }>({ rated: false, avg: 0, count: 0 });
  const [kyc, setKyc] = React.useState<string>('…');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const mine = await api.get<{ items: Listing[] }>('/api/listings?mine=1&limit=100');
        setListings(mine.items ?? []);
        const v = await api.get<{ items: Array<{ id: string }> }>('/api/listings/viewings/mine').catch(() => ({ items: [] }));
        setViewings(v.items ?? []);
        let open = 0;
        for (const l of mine.items ?? []) {
          try {
            const t = await api.get<{ items: unknown[] }>(`/api/listings/${l.id}/inquiries`);
            open += (t.items ?? []).length;
          } catch { /* per-listing failure tolerated */ }
        }
        setThreads(open);
        const r = await fetch(`/api/realtors/${user.uid}/rating`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        if (r) setRating(r);
        const k = await api.get<{ status?: string; tier?: number }>('/api/kyc/status').catch(() => null);
        setKyc(String(k?.status ?? 'unknown'));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Load failed.');
      }
    })().catch(() => {});
  }, [api, user]);

  const live = listings.filter((l) => l.status === 'live').length;
  const pending = listings.filter((l) => l.status === 'pending_review' || l.status === 'flagged').length;
  const views = listings.reduce((a, l) => a + Number(l.views ?? 0), 0);

  const cards = [
    { label: 'Live listings', value: String(live), href: '/realtor/listings' },
    { label: 'In review', value: String(pending), href: '/realtor/listings' },
    { label: 'Inquiry threads', value: String(threads), href: '/realtor/inquiries' },
    { label: 'Upcoming viewings', value: String(viewings.length), href: '/realtor/viewings' },
    { label: 'Total views', value: views.toLocaleString(), href: '/realtor/listings' },
    { label: 'Rating', value: rating.rated ? `⭐ ${rating.avg.toFixed(1)} (${rating.count})` : 'Unrated', href: '/realtor/profile' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Workspace</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            KYC: <span className="font-bold">{kyc}</span>
            {kyc !== 'VERIFIED' && (
              <> · <Link href="/profile/verify" className="font-bold text-emerald-600 hover:underline">Verify to publish</Link></>
            )}
          </p>
        </div>
        <Link href="/realtor/listings/new" className="inline-flex h-11 items-center rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white">
          + New listing
        </Link>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">{error}</p>}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="rounded-3xl border border-border bg-card p-4 transition-transform hover:-translate-y-0.5 sm:p-6">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">{c.label}</p>
            <p className="mt-1 truncate text-xl font-black sm:text-3xl">{c.value}</p>
          </Link>
        ))}
      </div>
      <div className="mt-6 rounded-3xl border border-border bg-card p-4 sm:p-6">
        <h2 className="font-bold">Needs attention</h2>
        {pending === 0 && threads === 0 && viewings.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">All clear. Publish a listing to get leads.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {pending > 0 && <li>· {pending} listing{pending > 1 ? 's' : ''} awaiting moderation.</li>}
            {threads > 0 && <li>· {threads} open inquiry message{threads > 1 ? 's' : ''} — <Link href="/realtor/inquiries" className="font-bold text-emerald-600 hover:underline">reply</Link>.</li>}
            {viewings.length > 0 && <li>· {viewings.length} upcoming viewing{viewings.length > 1 ? 's' : ''} — <Link href="/realtor/viewings" className="font-bold text-emerald-600 hover:underline">calendar</Link>.</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
