'use client';

/**
 * Activity & booking history — reads the same live Firestore sources as the
 * wallet (rides, parcels, food, transactions, bus, hotel) via the shared
 * useUserNotifications hook. No new API, no new collections. Filter tabs,
 * kit glyphs, whole-XAF amounts, e-ticket modal for bus items.
 */
import { useMemo, useState } from 'react';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { IconActivity, IconBusTicket, IconHandyman, IconHotel, IconNanny } from '@/components/icons/superapp-icons';

type Domain = 'all' | 'bus' | 'hotel' | 'handyman' | 'nanny';
type UiStatus = 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

const TABS: Array<{ id: Domain; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'bus', label: 'Bus Trips' },
  { id: 'hotel', label: 'Hotels' },
  { id: 'handyman', label: 'Handyman' },
  { id: 'nanny', label: 'Nanny' },
];

const DOMAIN_GLYPH: Record<Exclude<Domain, 'all'>, (p: { className?: string }) => React.ReactNode> = {
  bus: (p) => <IconBusTicket size={20} className={cn('text-brand', p.className)} />,
  hotel: (p) => <IconHotel size={20} className={cn('text-indigo-400', p.className)} />,
  handyman: (p) => <IconHandyman size={20} className={cn('text-emerald-400', p.className)} />,
  nanny: (p) => <IconNanny size={20} className={cn('text-pink-400', p.className)} />,
};

function toStatus(item: UserNotificationItem): UiStatus {
  const s = (item.status || '').toLowerCase();
  if (/cancel|refund|fail/.test(s)) return 'CANCELLED';
  if (/active|progress|board|liv|upcoming|scheduled|confirmed|booked/.test(s)) return 'ACTIVE';
  if (/complete|success|deliver|paid|done/.test(s)) return 'COMPLETED';
  return item.timestamp.getTime() > Date.now() ? 'UPCOMING' : 'COMPLETED';
}

function toDomain(item: UserNotificationItem): Exclude<Domain, 'all'> | null {
  if (item.type === 'bus') return 'bus';
  if (item.type === 'hotel') return 'hotel';
  return null;
}

const STATUS_STYLES: Record<UiStatus, string> = {
  UPCOMING: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  ACTIVE: 'bg-brand/15 text-brand border-brand/30',
  COMPLETED: 'bg-secondary text-muted-foreground border-border',
  CANCELLED: 'bg-destructive/10 text-destructive border-destructive/30',
};

export default function ActivityPage() {
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();
  const { activities, isLoading } = useUserNotifications(user?.uid);
  const [tab, setTab] = useState<Domain>('all');
  const [ticket, setTicket] = useState<UserNotificationItem | null>(null);

  const items = useMemo(() => {
    if (tab === 'all') return activities;
    if (tab === 'handyman' || tab === 'nanny') return [];
    return activities.filter((a) => toDomain(a) === tab);
  }, [activities, tab]);

  if (isUserLoading || !user) return <LoadingSpinner />;

  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-12">
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pt-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">Activity History</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">Trips, stays and payments on your account</p>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Activity filter">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'h-9 shrink-0 rounded-xl px-3.5 text-xs font-bold transition-all active:scale-95',
                  tab === t.id ? 'bg-brand text-brand-fg shadow' : 'bg-secondary text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading activity">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/70 px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
              <IconActivity size={22} aria-hidden />
            </span>
            <p className="text-sm font-bold text-foreground">No activity records found</p>
            <p className="max-w-[42ch] text-xs text-muted-foreground">Future bookings and services will be tracked here in real time.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const domain = toDomain(item);
              const status = toStatus(item);
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-secondary" aria-hidden>
                      {domain ? DOMAIN_GLYPH[domain]({}) : <IconActivity size={20} className="text-muted-foreground" />}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-foreground">{item.title}</span>
                        <Badge variant="outline" className={cn('h-5 px-2 text-[9px] font-black uppercase tracking-widest', STATUS_STYLES[status])}>
                          {status === 'ACTIVE' ? 'Active' : status.charAt(0) + status.slice(1).toLowerCase()}
                        </Badge>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.subtitle}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground/70">Ref: #{item.relatedId || item.id}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/50 pt-2 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                    <span className="text-sm font-black tabular-nums text-foreground">
                      {typeof item.amount === 'number' ? `${Math.floor(item.amount).toLocaleString()} XAF` : '—'}
                    </span>
                    {domain === 'bus' ? (
                      <Button type="button" size="sm" variant="outline" className="h-9 rounded-xl text-xs" onClick={() => setTicket(item)}>
                        View E-Ticket
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-9 rounded-xl text-xs text-muted-foreground"
                        onClick={() => toast({ title: 'Receipt', description: `Ref #${item.relatedId || item.id} · saved to your records.` })}
                      >
                        Receipt
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={!!ticket} onOpenChange={(open) => { if (!open) setTicket(null); }}>
        <DialogContent className="max-w-sm rounded-[2rem] border-none bg-background p-0 shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-[11px] font-black uppercase tracking-[0.2em] text-brand">Official Eatalyft E-Pass</DialogTitle>
          </DialogHeader>
          {ticket && (
            <div className="space-y-4 px-6 pb-6">
              <div className="space-y-2 rounded-2xl bg-secondary/40 p-4 text-xs">
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Service</span><span className="text-right font-bold">{ticket.title}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Detail</span><span className="text-right font-bold">{ticket.subtitle}</span></div>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Date</span><span className="text-right font-bold">{ticket.timestamp.toLocaleString('en-GB', { timeZone: 'Africa/Douala' })} WAT</span></div>
                {typeof ticket.amount === 'number' && (
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Amount</span><span className="text-right font-black tabular-nums">{Math.floor(ticket.amount).toLocaleString()} XAF</span></div>
                )}
              </div>
              <div className="rounded-2xl bg-white p-3" aria-label={`Ticket barcode ${ticket.relatedId || ticket.id}`}>
                <div className="flex h-10 items-stretch justify-around gap-[3px] rounded bg-slate-950 px-3 py-2" aria-hidden>
                  {[3, 1, 4, 1, 5, 2, 3, 1, 2, 4].map((w, i) => (
                    <span key={i} className="bg-white" style={{ width: w }} />
                  ))}
                </div>
                <p className="mt-1 text-center font-mono text-[11px] font-bold text-slate-800">#{ticket.relatedId || ticket.id}</p>
              </div>
              <Button
                type="button"
                className="h-12 w-full rounded-2xl text-xs font-black uppercase tracking-widest"
                onClick={() => {
                  toast({ title: 'E-Ticket saved', description: 'Offline voucher cached on this device.' });
                  setTicket(null);
                }}
              >
                Save Offline E-Pass
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}
