'use client';

/**
 * Unified Activity (Transactions | Bookings | Notifications) — one tabbed
 * page on the shared activity lib. Transactions + bookings read the same
 * live Firestore sources as the wallet (no new API, no new collections);
 * notifications read the bell API. Skeleton, empty and error states per tab.
 * /profile/history redirects here (single hop, no duplicate pages).
 */
import { useEffect, useMemo, useState } from 'react';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import LoadingSpinner from '@/components/loading-spinner';
import { DashboardShell } from '@/components/dashboard/shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { IconActivity, IconBell, IconBusTicket, IconHandyman, IconHotel, IconNanny, IconReceipt } from '@/components/icons/superapp-icons';
import { mapActivityItem, relativeTime, type ActivityViewItem } from '@/lib/activity';

type Tab = 'transactions' | 'bookings' | 'notifications';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'transactions', label: 'Transactions' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'notifications', label: 'Notifications' },
];

const BOOKING_TYPES = new Set(['ride', 'parcel', 'food', 'bus', 'hotel', 'handyman', 'nanny', 'ticket']);
const TXN_TYPES = new Set(['transaction', 'payment', 'credit', 'debit']);

const GLYPH: Record<string, (p: { className?: string }) => React.ReactNode> = {
  bus: (p) => <IconBusTicket size={20} className={cn('text-brand', p.className)} />,
  ticket: (p) => <IconBusTicket size={20} className={cn('text-brand', p.className)} />,
  hotel: (p) => <IconHotel size={20} className={cn('text-indigo-400', p.className)} />,
  handyman: (p) => <IconHandyman size={20} className={cn('text-emerald-400', p.className)} />,
  nanny: (p) => <IconNanny size={20} className={cn('text-pink-400', p.className)} />,
};

interface BellNote {
  id: string;
  title: string;
  body: string;
  atMs: number;
  read: boolean;
}

export default function UserActivityPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const { activities, isLoading } = useUserNotifications(user?.uid);
  const [tab, setTab] = useState<Tab>('transactions');
  const [ticket, setTicket] = useState<ActivityViewItem | null>(null);
  const [notes, setNotes] = useState<BellNote[] | null>(null);
  const [notesError, setNotesError] = useState(false);

  useEffect(() => {
    if (tab !== 'notifications' || notes !== null) return;
    fetch('/api/notifications?limit=30', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) {
          setNotesError(true);
          return;
        }
        setNotes(((j.items ?? []) as Array<Record<string, unknown>>).map((n, i) => ({
          id: String(n.id ?? i),
          title: String(n.title ?? n.type ?? 'Notification'),
          body: String(n.body ?? n.message ?? ''),
          atMs: (() => {
            const v = n.createdAt as { toDate?: () => Date } | string | undefined;
            try {
              return typeof v === 'object' && v !== null && 'toDate' in v && typeof v.toDate === 'function'
                ? (v.toDate() as Date).getTime()
                : new Date(v as string).getTime();
            } catch {
              return Date.now();
            }
          })(),
          read: (n.readAt ?? null) !== null,
        })));
      })
      .catch(() => setNotesError(true));
  }, [tab, notes]);

  const txns = useMemo(
    () =>
      (activities ?? [])
        .filter((a) => TXN_TYPES.has(String(a.type || '').toLowerCase()))
        .map((a) =>
          mapActivityItem({
            id: a.id, type: a.type, title: a.title, subtitle: a.subtitle,
            amount: a.amount, status: a.status, timestampMs: a.timestamp.getTime(), relatedId: a.relatedId,
          }),
        ),
    [activities],
  );

  const bookings: Array<{ item: UserNotificationItem; view: ActivityViewItem }> = useMemo(
    () =>
      (activities ?? [])
        .filter((a) => BOOKING_TYPES.has(String(a.type || '').toLowerCase()))
        .map((a) => ({
          item: a,
          view: mapActivityItem({
            id: a.id, type: a.type, title: a.title, subtitle: a.subtitle,
            amount: a.amount, status: a.status, timestampMs: a.timestamp.getTime(), relatedId: a.relatedId,
          }),
        })),
    [activities],
  );

  if (isUserLoading || !user) return <LoadingSpinner />;

  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-4 sm:px-6">
        <div>
          <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">Activity</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">Transactions, bookings and alerts in one place</p>
        </div>

        <div className="flex gap-1.5 rounded-2xl border border-border/60 bg-secondary/40 p-1.5" role="tablist" aria-label="Activity sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'h-10 min-h-[44px] flex-1 rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95',
                tab === t.id ? 'bg-background text-foreground shadow' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'transactions' && (
          <div role="tabpanel" aria-label="Transactions" className="space-y-2">
            {isLoading ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading transactions">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-2xl" />
                ))}
              </div>
            ) : txns.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/70 px-6 py-12 text-center">
                <IconReceipt size={26} className="text-muted-foreground" aria-hidden />
                <p className="text-sm font-bold text-foreground">No transactions yet</p>
                <p className="text-xs text-muted-foreground">Top-ups and payments will appear here.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {txns.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3.5 shadow-sm">
                    <span className={cn('text-sm font-black tabular-nums', t.credit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>
                      {t.amountXaf !== null ? `${t.credit ? '+' : '−'}${t.amountXaf.toLocaleString('en-US')}` : '—'}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">{t.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.subtitle}</span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{t.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'bookings' && (
          <div role="tabpanel" aria-label="Bookings" className="space-y-2">
            {isLoading ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading bookings">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-2xl" />
                ))}
              </div>
            ) : bookings.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/70 px-6 py-12 text-center">
                <IconActivity size={26} className="text-muted-foreground" aria-hidden />
                <p className="text-sm font-bold text-foreground">No bookings yet</p>
                <p className="text-xs text-muted-foreground">Bus tickets, stays and services will appear here.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {bookings.map(({ item, view }) => (
                  <li key={item.id} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card p-3.5 shadow-sm">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-secondary" aria-hidden>
                      {GLYPH[String(item.type || '').toLowerCase()]?.({}) ?? <IconActivity size={20} className="text-muted-foreground" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">{view.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{view.subtitle}</span>
                      <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground/70">Ref: #{view.reference}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {view.amountXaf !== null && (
                        <span className="text-sm font-black tabular-nums">{view.amountXaf.toLocaleString('en-US')} XAF</span>
                      )}
                      <Badge variant="outline" className="h-5 px-2 text-[9px] font-black uppercase tracking-widest">{view.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'notifications' && (
          <div role="tabpanel" aria-label="Notifications" className="space-y-2">
            {notesError ? (
              <div className="rounded-2xl border border-destructive/40 p-4 text-center" role="alert">
                <p className="text-sm text-muted-foreground">Could not load notifications.</p>
                <Button type="button" variant="outline" size="sm" className="mt-3 h-10 rounded-xl" onClick={() => { setNotes(null); setNotesError(false); }}>
                  Retry
                </Button>
              </div>
            ) : notes === null ? (
              <div className="space-y-2" aria-busy="true" aria-label="Loading notifications">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-2xl" />
                ))}
              </div>
            ) : notes.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/70 px-6 py-12 text-center">
                <IconBell size={26} className="text-muted-foreground" aria-hidden />
                <p className="text-sm font-bold text-foreground">All caught up</p>
                <p className="text-xs text-muted-foreground">New alerts will appear here.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    className={cn(
                      'flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-3.5 shadow-sm',
                      !n.read && 'border-brand/40',
                    )}
                  >
                    <span className={cn('mt-1 size-2 shrink-0 rounded-full', n.read ? 'bg-border' : 'bg-brand')} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">{n.title}</span>
                      {n.body ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{n.body}</span> : null}
                      <span className="mt-1 block text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        {new Date(n.atMs).toLocaleString()}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

    </DashboardShell>
  );
}
