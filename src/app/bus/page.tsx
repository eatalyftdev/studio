'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { getUpcomingTrips } from '@/lib/services/busService';
import { useBusStore } from '@/store/busStore';
import { BusTrip } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Bus, Search, MapPin, Clock, Wifi, Wind, Zap, ArrowRight,
  Calendar, ChevronLeft, AlertCircle, RefreshCw, History,
} from 'lucide-react';
import Link from 'next/link';

const AMENITY_ICONS: Record<string, React.ReactNode> = {
  AC: <Wind className="size-3" />,
  WiFi: <Wifi className="size-3" />,
  'USB Charging': <Zap className="size-3" />,
};

const BUS_TYPE_COLORS: Record<string, string> = {
  VIP: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  Executive: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
  Standard: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
};

function SeatBadge({ count }: { count: number }) {
  const color =
    count > 20
      ? 'text-green-600 bg-green-500/10'
      : count >= 5
        ? 'text-amber-600 bg-amber-500/10'
        : 'text-red-600 bg-red-500/10';
  return (
    <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', color)}>
      {count} seats left
    </span>
  );
}

function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 animate-pulse space-y-3">
      <div className="flex items-center gap-3">
        <div className="size-8 rounded-lg bg-muted" />
        <div className="space-y-1 flex-1">
          <div className="h-3 bg-muted rounded w-1/3" />
          <div className="h-3 bg-muted rounded w-1/4" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-6 bg-muted rounded w-16" />
        <div className="h-px flex-1 bg-muted" />
        <div className="h-6 bg-muted rounded w-16" />
      </div>
      <div className="h-3 bg-muted rounded w-1/2" />
      <div className="flex justify-between items-center pt-2 border-t border-border">
        <div className="h-6 bg-muted rounded w-24" />
        <div className="h-8 bg-muted rounded w-28" />
      </div>
    </div>
  );
}

export default function BusPage() {
  const router = useRouter();
  const db = useFirestore();
  const store = useBusStore();

  const [trips, setTrips] = useState<BusTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchFrom, setSearchFrom] = useState(store.searchFrom);
  const [searchTo, setSearchTo] = useState(store.searchTo);
  const [searchDate, setSearchDate] = useState(store.searchDate);

  const loadTrips = async () => {
    if (!db) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getUpcomingTrips(db, searchFrom || undefined, searchTo || undefined);
      const filtered = searchDate
        ? result.filter((t) => t.departureDate === searchDate)
        : result;
      setTrips(filtered);
    } catch {
      setError('Failed to load trips. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrips();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    store.setSearchFrom(searchFrom);
    store.setSearchTo(searchTo);
    store.setSearchDate(searchDate);
    loadTrips();
  };

  const handleSelectTrip = (trip: BusTrip) => {
    store.setSelectedTrip(trip);
    router.push(`/bus/${trip.id}/seats`);
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <Bus className="size-5 text-primary" />
            <h1 className="font-bold text-lg">Bus Tickets</h1>
          </div>
          <Link
            href="/history/bus"
            className="ml-auto flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <History className="size-4" />
            <span className="hidden sm:inline">My Bookings</span>
          </Link>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {/* Search */}
        <form onSubmit={handleSearch} className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-sm">
          <div className="grid grid-cols-2 gap-3">
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="From city"
                value={searchFrom}
                onChange={(e) => setSearchFrom(e.target.value)}
                className="pl-9 rounded-xl"
              />
            </div>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-primary pointer-events-none" />
              <Input
                placeholder="To city"
                value={searchTo}
                onChange={(e) => setSearchTo(e.target.value)}
                className="pl-9 rounded-xl"
              />
            </div>
          </div>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
            <Input
              type="date"
              value={searchDate}
              onChange={(e) => setSearchDate(e.target.value)}
              className="pl-9 rounded-xl"
            />
          </div>
          <Button type="submit" className="w-full rounded-xl" size="sm">
            <Search className="size-4 mr-2" />
            Search Trips
          </Button>
        </form>

        {/* States */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <CardSkeleton key={i} />)}
          </div>
        )}

        {error && !loading && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" onClick={loadTrips} size="sm">
              <RefreshCw className="size-4 mr-2" />
              Try Again
            </Button>
          </div>
        )}

        {!loading && !error && trips.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <div className="size-16 rounded-2xl bg-muted flex items-center justify-center">
              <Bus className="size-8 text-muted-foreground" />
            </div>
            <div>
              <p className="font-semibold text-lg">No trips found</p>
              <p className="text-sm text-muted-foreground mt-1">
                Try adjusting your search or check back later.
              </p>
            </div>
          </div>
        )}

        {!loading && !error && trips.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
              {trips.length} trip{trips.length !== 1 ? 's' : ''} available
            </p>
            {trips.map((trip) => (
              <div
                key={trip.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm space-y-3 hover:border-primary/40 transition-all duration-200"
              >
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Bus className="size-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm leading-tight">{trip.busCompany ?? 'Bus Company'}</p>
                      <p className="text-xs text-muted-foreground">{trip.busNumber ?? ''}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {trip.busType && (
                      <Badge
                        variant="outline"
                        className={cn('text-xs font-medium', BUS_TYPE_COLORS[trip.busType] ?? '')}
                      >
                        {trip.busType}
                      </Badge>
                    )}
                    <SeatBadge count={trip.availableSeats ?? 0} />
                  </div>
                </div>

                {/* Route display */}
                <div className="flex items-center gap-3">
                  <div className="text-center min-w-[52px]">
                    <p className="font-bold text-base">{(trip.from ?? 'N/A').substring(0, 3).toUpperCase()}</p>
                    <p className="text-xs text-muted-foreground">{formatTime(trip.departureTime ?? '')}</p>
                  </div>
                  <div className="flex-1 flex items-center">
                    <div className="h-px flex-1 border-t border-dashed border-border" />
                    <ArrowRight className="size-3 text-muted-foreground mx-1 flex-shrink-0" />
                    <div className="h-px flex-1 border-t border-dashed border-border" />
                  </div>
                  <div className="text-center min-w-[52px]">
                    <p className="font-bold text-base">{(trip.to ?? 'N/A').substring(0, 3).toUpperCase()}</p>
                    <p className="text-xs text-muted-foreground">{formatTime(trip.arrivalTime ?? '')}</p>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground">{trip.from} → {trip.to}</p>

                {/* Date + amenities row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="size-3" />
                    <span>{formatTripDate(trip.departureDate ?? '')}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {(trip.amenities ?? []).slice(0, 3).map((a) => (
                      <span
                        key={a}
                        className="flex items-center gap-0.5 text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5"
                        title={a}
                      >
                        {AMENITY_ICONS[a] ?? <Clock className="size-3" />}
                        <span className="hidden sm:inline ml-0.5">{a}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Price + CTA */}
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <div>
                    <p className="text-xl font-bold text-primary">{formatXAF(trip.baseFare ?? 0)}</p>
                    <p className="text-xs text-muted-foreground">per seat</p>
                  </div>
                  <Button
                    onClick={() => handleSelectTrip(trip)}
                    disabled={trip.availableSeats === 0}
                    className="rounded-xl"
                    size="sm"
                  >
                    {trip.availableSeats === 0 ? 'Sold Out' : (
                      <>Select Seats <ArrowRight className="size-4 ml-1" /></>
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
