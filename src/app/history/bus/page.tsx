'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser } from '@/firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { formatXAF, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, RefreshCw,
  Calendar, Ticket, Clock, CheckCircle2, XCircle, RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';

type BusTicket = {
  id: string;
  tripId?: string;
  agencyId?: string;
  agencyName?: string;
  from?: string;
  to?: string;
  seatNumber?: string;
  basePrice?: number;
  bookingFee?: number;
  totalCharge?: number;
  busNumber?: string;
  status?: string;
  paymentStatus?: string;
  ticketCode?: string;
  checkedIn?: boolean;
  departureAt?: { toDate?: () => Date; seconds?: number };
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  booked: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  confirmed: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  pending: { label: 'Pending', color: 'bg-amber-500/10 text-amber-600 border-amber-500/30', icon: Clock },
  cancelled: { label: 'Cancelled', color: 'bg-red-500/10 text-red-600 border-red-500/30', icon: XCircle },
  refunded: { label: 'Refunded', color: 'bg-purple-500/10 text-purple-600 border-purple-500/30', icon: RotateCcw },
  used: { label: 'Used', color: 'bg-muted text-muted-foreground border-border', icon: CheckCircle2 },
};

function toDate(val: BusTicket['departureAt']): Date | null {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (typeof val.seconds === 'number') return new Date(val.seconds * 1000);
  return null;
}

function BookingCard({ ticket }: { ticket: BusTicket }) {
  const cfg = STATUS_CONFIG[ticket.status ?? 'pending'] ?? STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  const dep = toDate(ticket.departureAt);

  return (
    <Link href={`/history/bus/${ticket.id}`} className="block">
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3 hover:border-primary/40 transition-all duration-200 active:scale-[0.98]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Bus className="size-4 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-sm">{ticket.agencyName ?? ''}</p>
              <p className="text-xs text-muted-foreground">{ticket.busNumber ?? ''}</p>
            </div>
          </div>
          <Badge variant="outline" className={cn('text-xs', cfg.color)}>
            <Icon className="size-3 mr-1" />
            {ticket.checkedIn ? 'Used' : cfg.label}
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="font-bold text-sm">{(ticket.from ?? '').substring(0, 3).toUpperCase()}</p>
            {dep && <p className="text-xs text-muted-foreground">{format(dep, 'HH:mm')}</p>}
          </div>
          <div className="flex-1 flex items-center">
            <div className="h-px flex-1 border-t border-dashed border-border" />
            <ArrowRight className="size-3 text-muted-foreground mx-1" />
            <div className="h-px flex-1 border-t border-dashed border-border" />
          </div>
          <div className="text-center">
            <p className="font-bold text-sm">{(ticket.to ?? '').substring(0, 3).toUpperCase()}</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Calendar className="size-3" />
            <span>{dep ? format(dep, 'EEE, MMM d yyyy') : '—'}</span>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="text-xs font-mono">Seat {ticket.seatNumber ?? '—'}</Badge>
            <span className="font-semibold text-foreground">{formatXAF(ticket.totalCharge ?? 0)}</span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground font-mono">{ticket.ticketCode ?? ''}</p>
      </div>
    </Link>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 animate-pulse space-y-3">
      <div className="flex items-center gap-2">
        <div className="size-8 rounded-lg bg-muted" />
        <div className="space-y-1 flex-1">
          <div className="h-3 bg-muted rounded w-1/3" />
          <div className="h-3 bg-muted rounded w-1/4" />
        </div>
        <div className="h-5 bg-muted rounded w-20" />
      </div>
      <div className="flex items-center gap-2">
        <div className="h-5 bg-muted rounded w-12" />
        <div className="h-px flex-1 bg-muted" />
        <div className="h-5 bg-muted rounded w-12" />
      </div>
      <div className="flex justify-between">
        <div className="h-3 bg-muted rounded w-24" />
        <div className="h-3 bg-muted rounded w-16" />
      </div>
    </div>
  );
}

export default function BusHistoryPage() {
  const router = useRouter();
  const db = useFirestore();
  const { user, isUserLoading } = useUser();

  const [tickets, setTickets] = useState<BusTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !user) {
      if (!isUserLoading) setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const q = query(
      collection(db, 'bus'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setTickets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusTicket, 'id'>) })));
        setLoading(false);
      },
      () => {
        setError('Failed to load bookings. Please try again.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [db, user, isUserLoading]);

  const now = new Date();
  const upcoming = tickets.filter((t) => {
    if (t.status === 'cancelled') return false;
    const d = toDate(t.departureAt);
    return d ? d.getTime() >= now.getTime() : true;
  });
  const past = tickets.filter((t) => {
    if (t.status === 'cancelled') return false;
    const d = toDate(t.departureAt);
    return d ? d.getTime() < now.getTime() : false;
  });
  const cancelled = tickets.filter((t) => t.status === 'cancelled');

  const Section = ({ title, items }: { title: string; items: BusTicket[] }) =>
    items.length > 0 ? (
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
        {items.map((t) => <BookingCard key={t.id} ticket={t} />)}
      </div>
    ) : null;

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border pt-safe">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <Ticket className="size-5 text-primary" />
            <h1 className="font-bold text-lg">My Bus Bookings</h1>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-6">
        {(loading || isUserLoading) && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <CardSkeleton key={i} />)}
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" onClick={() => window.location.reload()} size="sm">
              <RefreshCw className="size-4 mr-2" />
              Try Again
            </Button>
          </div>
        )}

        {!loading && !isUserLoading && !error && tickets.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="size-16 rounded-2xl bg-muted flex items-center justify-center">
              <Bus className="size-8 text-muted-foreground" />
            </div>
            <div>
              <p className="font-semibold text-lg">No bookings yet</p>
              <p className="text-sm text-muted-foreground mt-1">Book your first bus trip today.</p>
            </div>
            <Link href="/bus">
              <Button className="rounded-xl">
                <Bus className="size-4 mr-2" />
                Browse Trips
              </Button>
            </Link>
          </div>
        )}

        {!loading && tickets.length > 0 && (
          <>
            <Section title="Upcoming" items={upcoming} />
            <Section title="Past Trips" items={past} />
            <Section title="Cancelled" items={cancelled} />
          </>
        )}
      </div>
    </div>
  );
}
