'use client';

/** /realtor/inquiries — all threads across my listings + replies (Phase: realtor panel). */
import * as React from 'react';
import Link from 'next/link';
import { useAuthedFetch } from '@/hooks/useAuthedFetch';
import { useUser } from '@/firebase';

interface Thread {
  threadId: string;
  listingId: string;
  listingTitle: string;
  message: string;
  userUid: string;
  createdAt: string;
}

export default function RealtorInboxPage() {
  const api = useAuthedFetch();
  const { user } = useUser();
  const [threads, setThreads] = React.useState<Thread[]>([]);
  const [reply, setReply] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const mine = await api.get<{ items: Array<{ id: string; title: string }> }>('/api/listings?mine=1&limit=100');
    const out: Thread[] = [];
    for (const l of mine.items ?? []) {
      try {
        const t = await api.get<{ items: Array<{ id: string; user_uid: string; message: string; created_at: string }> }>(
          `/api/listings/${l.id}/inquiries`,
        );
        for (const m of t.items ?? []) {
          out.push({ threadId: m.id, listingId: l.id, listingTitle: l.title, message: m.message, userUid: m.user_uid, createdAt: m.created_at });
        }
      } catch { /* per-listing failure tolerated */ }
    }
    out.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    setThreads(out);
  }, [api]);

  React.useEffect(() => {
    if (user) load().catch((e: unknown) => setNotice(e instanceof Error ? e.message : 'Load failed.'));
  }, [user, load]);

  const sendReply = async (t: Thread) => {
    const message = (reply[t.threadId] ?? '').trim();
    if (!message) return;
    try {
      await api.post(`/api/listings/${t.listingId}/inquiries/${t.threadId}/reply`, { message });
      setReply((r) => ({ ...r, [t.threadId]: '' }));
      setNotice('Reply sent ✓');
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Reply failed.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Inbox</h1>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
      <ul className="mt-4 space-y-3">
        {threads.map((t) => (
          <li key={t.threadId} className="rounded-3xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              <Link href={`/realtor/listings/${t.listingId}`} className="font-bold text-emerald-600 hover:underline">{t.listingTitle}</Link>
              {' '}· {t.userUid.slice(0, 8)}… · {t.createdAt.slice(0, 16).replace('T', ' ')}
            </p>
            <p className="mt-1 text-sm">{t.message}</p>
            <div className="mt-2 flex gap-2">
              <input
                value={reply[t.threadId] ?? ''}
                onChange={(e) => setReply((r) => ({ ...r, [t.threadId]: e.target.value }))}
                placeholder="Reply…"
                maxLength={2000}
                aria-label={`Reply to ${t.listingTitle}`}
                className="h-11 flex-1 rounded-xl border border-border bg-background px-3 text-sm"
              />
              <button onClick={() => sendReply(t)} className="h-11 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white">Send</button>
            </div>
          </li>
        ))}
      </ul>
      {threads.length === 0 && <p className="mt-8 text-center text-sm text-muted-foreground">No inquiries yet. Publish listings to get leads.</p>}
    </div>
  );
}
