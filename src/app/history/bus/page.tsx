'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser } from '@/firebase';
import { getUserBookings } from '@/lib/services/busService';
import { BusBooking } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, RefreshCw,
  Calendar, Ticket, Clock, CheckCircle2, XCircle, RotateCcw,
} from 'lucide-react';
import Link from 'next/link';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  confirmed: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  pending: { label: 'Pending', color: 'bg-amber-500/10 text-amber-600 border-amber-500/30', icon: Clock },
  cancelled: { label: 'Cancelled', color: 'bg-red-500/10 text-red-600 border-red-500/30', icon: XCircle },
  refunded: { label: 'Refunded', color: 'bg-purple-500/10 text-purple-600 border-purple-500/30', icon: RotateCcw },
};

function BookingCard({ booking }: { booking: BusBooking }) {
  const cfg = STATUS_CONFIG[booking.bookingStatus ?? 'pending'] ?? STATUS_CONFIG.pending;
  const Icon = cfg.icon;

  return (
    <Link href={`/history/bus/${booking.id}`} className="block">
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3 hover:border-primary/40 transition-all duration-200 active:scale-[0.98]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Bus className="size-4 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-sm">{booking.busCompany ?? ''}</p>
              <p className="text-xs text-muted-foreground">{booking.busNumber ?? ''}</p>
            </div>
          </div>
          <Badge variant="outline" className={cn('text-xs', cfg.color)}>
            <Icon className="size-3 mr-1" />
            {cfg.label}
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="font-bold text-sm">{(booking.from ?? '').substring(0, 3).toUpperCase()}</p>
            <p className="text-xs text-muted-foreground">{formatTime(booking.departureTime ?? '')}</p>
          </div>
          <div className="flex-1 flex items-center">
            <div className="h-px flex-1 border-t border-dashed border-border" />
            <ArrowRight className="size-3 text-muted-foreground mx-1" />
            <div className="h-px flex-1 border-t border-dashed border-border" />
          </div>
          <div className="text-center">
            <p className="font-bold text-sm">{(booking.to ?? '').substring(0, 3).toUpperCase()}</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Calendar className="size-3" />
            <span>{formatTripDate(booking.departureDate ?? '')}</span>
          </div>
          <div className="flex items-center gap-3">
            <span>{booking.numberOfSeats ?? 0} seat{(booking.numberOfSeats ?? 0) !== 1 ? 's' : ''}</span>
            <span className="font-semibold text-foreground">{formatXAF(booking.totalFare ?? 0)}</span>
          </div>
        </div>

        {booking.seatNumbers && booking.seatNumbers.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {booking.seatNumbers.map((s) => (
              <Badge key={s} variant="secondary" className="text-xs font-mono">{s}</Badge>
            ))}
          </div>
        )}

        <p className="text-xs text-muted-foreground font-mono">{booking.ticketCode ?? ''}</p>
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

  const [bookings, setBookings] = useState<BusBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!db || !user) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getUserBookings(db, user.uid, 'customer');
      setBookings(result);
    } catch {
      setError('Failed to load bookings. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [db, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = new Date().toISOString().split('T')[0];
  const upcoming = bookings.filter(
    (b) => b.bookingStatus !== 'cancelled' && (b.departureDate ?? '') >= today
  );
  const past = bookings.filter(
    (b) => b.bookingStatus !== 'cancelled' && (b.departureDate ?? '') < today
  );
  const cancelled = bookings.filter((b) => b.bookingStatus === 'cancelled');

  const Section = ({ title, items }: { title: string; items: BusBooking[] }) =>
    items.length > 0 ? (
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
        {items.map((b) => <BookingCard key={b.id} booking={b} />)}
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
            <Button variant="outline" onClick={load} size="sm">
              <RefreshCw className="size-4 mr-2" />
              Try Again
            </Button>
          </div>
        )}

        {!loading && !isUserLoading && !error && bookings.length === 0 && (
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

        {!loading && bookings.length > 0 && (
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
