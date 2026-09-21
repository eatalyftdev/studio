'use client';

/** /realtor/listings — listings manager (Phase: realtor panel). */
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
  city_name: string;
  views: number;
  inquiries: number;
  rating_avg?: number;
  rating_count?: number;
  rejection_reason?: string | null;
}

const STATUSES = ['', 'live', 'pending_review', 'flagged', 'rejected', 'paused', 'draft', 'sold', 'rented', 'expired'];

export default function RealtorListingsPage() {
  const api = useAuthedFetch();
  const { user } = useUser();
  const [items, setItems] = React.useState<Listing[]>([]);
  const [status, setStatus] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const q = status ? `&status=${status}` : '';
    const j = await api.get<{ items: Listing[] }>(`/api/listings?mine=1&limit=100${q}`);
    setItems(j.items ?? []);
  }, [api, status]);

  React.useEffect(() => {
    if (user) load().catch((e: unknown) => setNotice(e instanceof Error ? e.message : 'Load failed.'));
  }, [user, load]);

  const act = async (id: string, fn: () => Promise<unknown>, label: string) => {
    setBusy(id);
    setNotice(null);
    try {
      await fn();
      setNotice(`${label} ✓`);
      await load();
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">My listings</h1>
        <Link href="/realtor/listings/new" className="inline-flex h-11 items-center rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white">
          + New listing
        </Link>
      </div>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {STATUSES.map((s) => (
          <button
            key={s || 'all'}
            onClick={() => setStatus(s)}
            className={`h-10 shrink-0 rounded-full px-4 text-xs font-bold uppercase ${status === s ? 'bg-emerald-600 text-white' : 'bg-muted text-muted-foreground'}`}
          >
            {s || 'All'}
          </button>
        ))}
      </div>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      <ul className="mt-4 space-y-3">
        {items.map((l) => (
          <li key={l.id} className="rounded-3xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/realtor/listings/${l.id}`} className="truncate font-bold hover:text-emerald-600">{l.title}</Link>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {l.status} · {l.city_name} · 👁 {l.views} · 💬 {l.inquiries}
                  {(l.rating_count ?? 0) > 0 && <> · ⭐ {Number(l.rating_avg ?? 0).toFixed(1)} ({l.rating_count})</>}
                </p>
                <p className="mt-0.5 text-sm font-black text-emerald-600">{Number(l.price_minor).toLocaleString()} {l.currency}</p>
                {l.status === 'rejected' && l.rejection_reason && (
                  <p className="mt-1 text-xs text-red-500">Rejected: {l.rejection_reason}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Link href={`/realtor/listings/${l.id}`} className="inline-flex h-10 items-center rounded-xl border border-border px-3 text-xs font-bold">Manage</Link>
                {(l.status === 'live') && (
                  <button disabled={busy === l.id} onClick={() => act(l.id, () => api.patch(`/api/listings/${l.id}`, { status: 'paused' }), 'Paused')} className="h-10 rounded-xl bg-muted px-3 text-xs font-bold disabled:opacity-50">Pause</button>
                )}
                {(l.status === 'paused' || l.status === 'expired') && (
                  <button disabled={busy === l.id} onClick={() => act(l.id, () => api.patch(`/api/listings/${l.id}`, { status: 'pending_review' }), 'Resubmitted')} className="h-10 rounded-xl bg-muted px-3 text-xs font-bold disabled:opacity-50">Resume</button>
                )}
                {l.status === 'live' && (
                  <button disabled={busy === l.id} onClick={() => act(l.id, () => api.patch(`/api/listings/${l.id}`, { status: 'sold' }), 'Closed')} className="h-10 rounded-xl bg-muted px-3 text-xs font-bold disabled:opacity-50">Close deal</button>
                )}
                <button disabled={busy === l.id} onClick={() => act(l.id, () => api.post(`/api/listings/${l.id}`, { duplicate: true }), 'Duplicated')} className="h-10 rounded-xl bg-muted px-3 text-xs font-bold disabled:opacity-50">Duplicate</button>
                <button disabled={busy === l.id} onClick={() => { if (window.confirm('Retire this listing?')) void act(l.id, () => api.del(`/api/listings/${l.id}`), 'Retired'); }} className="h-10 rounded-xl bg-red-500/10 px-3 text-xs font-bold text-red-500 disabled:opacity-50">Retire</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="mt-8 text-center text-sm text-muted-foreground">No listings in this state yet.</p>}
    </div>
  );
}
