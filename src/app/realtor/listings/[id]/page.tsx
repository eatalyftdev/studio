'use client';

/** /realtor/listings/[id] — edit listing + its inquiry threads (Phase: realtor panel). */
import * as React from 'react';
import { useParams } from 'next/navigation';
import { useAuthedFetch } from '@/hooks/useAuthedFetch';

interface Thread {
  id: string;
  user_uid: string;
  message: string;
  status: string;
  created_at: string;
}

const input = 'h-12 w-full rounded-xl border border-border bg-background px-4 text-sm font-semibold';

export default function RealtorListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const api = useAuthedFetch();
  const [item, setItem] = React.useState<Record<string, unknown> | null>(null);
  const [threads, setThreads] = React.useState<Thread[]>([]);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [price, setPrice] = React.useState('');
  const [reply, setReply] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    const j = await api.get<{ item: Record<string, unknown> }>(`/api/listings/${id}`);
    setItem(j.item);
    setTitle(String(j.item.title ?? ''));
    setDescription(String(j.item.description ?? ''));
    setPrice(String(j.item.price_minor ?? ''));
    const t = await api.get<{ items: Thread[] }>(`/api/listings/${id}/inquiries`).catch(() => ({ items: [] }));
    setThreads(t.items ?? []);
  }, [api, id]);

  React.useEffect(() => {
    load().catch((e: unknown) => setNotice(e instanceof Error ? e.message : 'Load failed.'));
  }, [load]);

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const patch: Record<string, unknown> = {};
      if (title.trim() && title !== item?.title) patch.title = title.trim();
      if (description !== (item?.description ?? '')) patch.description = description;
      if (price && Number(price) !== Number(item?.price_minor)) patch.priceMinor = Math.round(Number(price));
      await api.patch(`/api/listings/${id}`, patch);
      setNotice('Saved ✓ (content edits re-queue moderation)');
      await load();
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async (threadId: string) => {
    const message = (reply[threadId] ?? '').trim();
    if (!message) return;
    try {
      await api.post(`/api/listings/${id}/inquiries/${threadId}/reply`, { message });
      setReply((r) => ({ ...r, [threadId]: '' }));
      setNotice('Reply sent ✓');
      await load();
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Reply failed.');
    }
  };

  if (!item) return <div className="mx-auto max-w-4xl px-4 py-10"><div className="h-64 animate-pulse rounded-3xl bg-muted" /></div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="truncate text-2xl font-black tracking-tight">{String(item.title ?? '')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Status: <span className="font-bold">{String(item.status ?? '')}</span></p>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}

      <div className="mt-4 rounded-3xl border border-border bg-card p-4 sm:p-6">
        <h2 className="font-bold">Edit</h2>
        <label className="mt-3 block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rl-title">Title</label>
        <input id="rl-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${input} mt-1`} />
        <label className="mt-3 block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rl-desc">Description</label>
        <textarea id="rl-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} rows={4} className={`${input} mt-1 h-auto py-3`} />
        <label className="mt-3 block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rl-price">Price (minor units)</label>
        <input id="rl-price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className={`${input} mt-1`} />
        <button onClick={save} disabled={busy} className="mt-4 inline-flex h-11 items-center rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white disabled:opacity-50">
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <div className="mt-6 rounded-3xl border border-border bg-card p-4 sm:p-6">
        <h2 className="font-bold">Inquiries ({threads.length})</h2>
        {threads.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No inquiries yet.</p>}
        <ul className="mt-3 space-y-3">
          {threads.map((t) => (
            <li key={t.id} className="rounded-2xl bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">{t.user_uid.slice(0, 8)}… · {t.status} · {t.created_at.slice(0, 16).replace('T', ' ')}</p>
              <p className="mt-1 text-sm">{t.message}</p>
              <div className="mt-2 flex gap-2">
                <input
                  value={reply[t.id] ?? ''}
                  onChange={(e) => setReply((r) => ({ ...r, [t.id]: e.target.value }))}
                  placeholder="Reply…"
                  maxLength={2000}
                  aria-label={`Reply to inquiry ${t.id}`}
                  className="h-11 flex-1 rounded-xl border border-border bg-background px-3 text-sm"
                />
                <button onClick={() => sendReply(t.id)} className="h-11 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white">Send</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
