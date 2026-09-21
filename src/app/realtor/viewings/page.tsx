'use client';

/** /realtor/viewings — upcoming viewings + manage (Phase: realtor panel). */
import * as React from 'react';
import Link from 'next/link';
import { useAuthedFetch } from '@/hooks/useAuthedFetch';
import { useUser } from '@/firebase';

interface Viewing {
  id: string;
  listing_id: string;
  user_uid: string;
  scheduled_at: string;
  status: string;
}

export default function RealtorViewingsPage() {
  const api = useAuthedFetch();
  const { user } = useUser();
  const [items, setItems] = React.useState<Viewing[]>([]);
  const [titles, setTitles] = React.useState<Record<string, string>>({});
  const [resched, setResched] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const v = await api.get<{ items: Viewing[] }>('/api/listings/viewings/mine');
    setItems(v.items ?? []);
    const map: Record<string, string> = {};
    for (const x of v.items ?? []) {
      if (map[x.listing_id]) continue;
      try {
        const l = await api.get<{ item: { title: string } }>(`/api/listings/${x.listing_id}`);
        map[x.listing_id] = String(l.item.title ?? x.listing_id.slice(0, 8));
      } catch {
        map[x.listing_id] = x.listing_id.slice(0, 8);
      }
    }
    setTitles(map);
  }, [api]);

  React.useEffect(() => {
    if (user) load().catch((e: unknown) => setNotice(e instanceof Error ? e.message : 'Load failed.'));
  }, [user, load]);

  const act = async (id: string, body: Record<string, unknown>, label: string) => {
    setNotice(null);
    try {
      await api.patch(`/api/listings/viewings/${id}`, body);
      setNotice(`${label} ✓`);
      await load();
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Action failed.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Viewings</h1>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      <ul className="mt-4 space-y-3">
        {items.map((v) => (
          <li key={v.id} className="rounded-3xl border border-border bg-card p-4">
            <p className="font-bold">
              <Link href={`/realtor/listings/${v.listing_id}`} className="hover:text-emerald-600">{titles[v.listing_id] ?? v.listing_id.slice(0, 8)}</Link>
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {v.scheduled_at.slice(0, 16).replace('T', ' ')} · {v.user_uid.slice(0, 8)}… · {v.status}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button onClick={() => act(v.id, { action: 'accept' }, 'Accepted')} className="h-10 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white">Accept</button>
              <button onClick={() => act(v.id, { action: 'decline' }, 'Declined')} className="h-10 rounded-xl bg-muted px-4 text-xs font-bold">Decline</button>
              <button onClick={() => act(v.id, { action: 'complete' }, 'Completed')} className="h-10 rounded-xl bg-muted px-4 text-xs font-bold">Complete</button>
              <input
                type="datetime-local"
                value={resched[v.id] ?? ''}
                onChange={(e) => setResched((r) => ({ ...r, [v.id]: e.target.value }))}
                aria-label="New slot"
                className="h-10 rounded-xl border border-border bg-background px-3 text-xs"
              />
              <button
                onClick={() => {
                  const s = resched[v.id];
                  if (!s) {
                    setNotice('Pick a new slot first.');
                    return;
                  }
                  void act(v.id, { action: 'reschedule', scheduled_at: new Date(s).toISOString() }, 'Rescheduled');
                }}
                className="h-10 rounded-xl bg-muted px-4 text-xs font-bold"
              >
                Reschedule
              </button>
            </div>
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="mt-8 text-center text-sm text-muted-foreground">No upcoming viewings.</p>}
    </div>
  );
}
