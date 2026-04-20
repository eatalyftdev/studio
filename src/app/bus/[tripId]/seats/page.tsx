'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { subscribeTripSeats } from '@/lib/services/busService';
import { useBusStore } from '@/store/busStore';
import { BusTrip, BusSeat } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, RefreshCw,
  MapPin, Calendar, Clock, Users, CheckCircle2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

function SeatButton({
  seat,
  isSelected,
  onToggle,
}: {
  seat: BusSeat;
  isSelected: boolean;
  onToggle: (seatNumber: string) => void;
}) {
  const isAvailable = seat.status === 'available';
  const isBooked = seat.status === 'booked' || seat.status === 'reserved';
  const isBlocked = seat.status === 'blocked';

  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={() => isAvailable && onToggle(seat.seatNumber)}
      title={isBooked ? 'Seat taken' : isBlocked ? 'Not available' : seat.seatNumber}
      className={cn(
        'aspect-square w-full rounded-lg border-2 text-[10px] font-bold transition-all duration-200 flex items-center justify-center relative',
        isAvailable && !isSelected &&
          'bg-card border-border hover:border-primary hover:text-primary cursor-pointer active:scale-95',
        isSelected &&
          'bg-primary border-primary text-white shadow-md shadow-primary/30',
        isBooked &&
          'bg-muted/60 border-muted text-muted-foreground cursor-not-allowed opacity-60',
        isBlocked &&
          'bg-muted border-muted text-muted-foreground cursor-not-allowed opacity-40',
      )}
    >
      {isBooked ? '✕' : seat.seatNumber}
      {isSelected && (
        <span className="absolute -top-1 -right-1 size-3 bg-white border border-primary rounded-full flex items-center justify-center">
          <CheckCircle2 className="size-2 text-primary" />
        </span>
      )}
    </button>
  );
}

function SeatGridSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-5 bg-muted rounded w-1/3 mx-auto" />
      {[1, 2, 3, 4].map((r) => (
        <div key={r} className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((c) => (
            <div key={c} className="aspect-square bg-muted rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function SeatSelectionPage() {
  const params = useParams();
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();
  const store = useBusStore();
  const tripId = params.tripId as string;

  const [trip, setTrip] = useState<BusTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);

  const MAX_SEATS = 5;

  const toggleSeat = useCallback(
    (seatNumber: string) => {
      setSelectedSeats((prev) => {
        if (prev.includes(seatNumber)) {
          return prev.filter((s) => s !== seatNumber);
        }
        if (prev.length >= MAX_SEATS) {
          toast({ title: `Max ${MAX_SEATS} seats per booking`, variant: 'destructive' });
          return prev;
        }
        return [...prev, seatNumber];
      });
    },
    [toast]
  );

  useEffect(() => {
    if (!db || !tripId) return;
    setLoading(true);
    setError(null);

    const unsubscribe = subscribeTripSeats(db, tripId, (updatedTrip) => {
      setTrip(updatedTrip);
      setLoading(false);

      // Remove seats that just got booked by someone else
      const nowUnavailable = updatedTrip.seats
        .filter((s) => s.status !== 'available')
        .map((s) => s.seatNumber);

      setSelectedSeats((prev) => {
        const stillValid = prev.filter((s) => !nowUnavailable.includes(s));
        if (stillValid.length < prev.length) {
          toast({
            title: 'Seat update',
            description: 'Some of your selected seats were just booked. Please reselect.',
            variant: 'destructive',
          });
        }
        return stillValid;
      });
    });

    return () => unsubscribe();
  }, [db, tripId, toast]);

  const handleProceed = () => {
    if (!trip || selectedSeats.length === 0) return;
    store.setSelectedTrip(trip);
    const params = new URLSearchParams({
      type: 'Bus',
      fare: String(trip.baseFare),
      seats: String(selectedSeats.length),
      tripId,
      seatNumbers: selectedSeats.join(','),
    });
    router.push(`/checkout?${params.toString()}`);
  };

  // Build seat grid rows from the seats array
  const seatRows: BusSeat[][] = [];
  if (trip?.seats) {
    const SEATS_PER_ROW = 4;
    const sorted = [...trip.seats].sort((a, b) =>
      a.seatNumber.localeCompare(b.seatNumber)
    );
    for (let i = 0; i < sorted.length; i += SEATS_PER_ROW) {
      seatRows.push(sorted.slice(i, i + SEATS_PER_ROW));
    }
  }

  const totalFare = (trip?.baseFare ?? 0) * selectedSeats.length;

  return (
    <div className="min-h-screen bg-background pb-36">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <Bus className="size-5 text-primary" />
            <h1 className="font-bold text-lg">Select Seats</h1>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {/* Trip summary card */}
        {trip && (
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Bus className="size-4 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-sm">{trip.busCompany ?? ''}</p>
                <p className="text-xs text-muted-foreground">{trip.busNumber ?? ''} · {trip.busType ?? ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 mb-2">
              <div className="text-center">
                <p className="font-bold">{(trip.from ?? '').substring(0, 3).toUpperCase()}</p>
                <p className="text-xs text-muted-foreground">{formatTime(trip.departureTime ?? '')}</p>
              </div>
              <div className="flex-1 flex items-center">
                <div className="h-px flex-1 border-t border-dashed border-border" />
                <ArrowRight className="size-3 text-muted-foreground mx-1" />
                <div className="h-px flex-1 border-t border-dashed border-border" />
              </div>
              <div className="text-center">
                <p className="font-bold">{(trip.to ?? '').substring(0, 3).toUpperCase()}</p>
                <p className="text-xs text-muted-foreground">{formatTime(trip.arrivalTime ?? '')}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="size-3" />
                {formatTripDate(trip.departureDate ?? '')}
              </span>
              <span className="flex items-center gap-1">
                <Users className="size-3" />
                {trip.availableSeats ?? 0} seats left
              </span>
            </div>
          </div>
        )}

        {loading && <SeatGridSkeleton />}

        {error && !loading && (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => router.refresh()}>
              <RefreshCw className="size-4 mr-2" />
              Try Again
            </Button>
          </div>
        )}

        {!loading && trip && (
          <>
            {/* Legend */}
            <div className="flex items-center justify-center gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="size-4 rounded border-2 border-border bg-card" />
                Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-4 rounded border-2 border-primary bg-primary" />
                Selected
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-4 rounded border-2 border-muted bg-muted/60 opacity-60" />
                Booked
              </span>
            </div>

            {/* Bus front indicator */}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-muted text-muted-foreground">
                <Bus className="size-3" />
                <span>Front</span>
              </div>
              <div className="h-px flex-1 bg-border" />
            </div>

            {/* Seat grid */}
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="space-y-2">
                {seatRows.map((row, rowIdx) => (
                  <div key={rowIdx} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${row.length}, 1fr)` }}>
                    {row.map((seat) => (
                      <SeatButton
                        key={seat.seatNumber}
                        seat={seat}
                        isSelected={selectedSeats.includes(seat.seatNumber)}
                        onToggle={toggleSeat}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Sticky bottom summary */}
      {trip && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border">
          <div className="max-w-2xl mx-auto px-4 py-3 space-y-2">
            {selectedSeats.length > 0 && (
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="text-muted-foreground">Selected:</span>
                  {selectedSeats.map((s) => (
                    <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                  ))}
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">{selectedSeats.length} × {formatXAF(trip.baseFare ?? 0)}</p>
                  <p className="font-bold text-primary">{formatXAF(totalFare)}</p>
                </div>
              </div>
            )}
            <Button
              className="w-full rounded-xl"
              disabled={selectedSeats.length === 0}
              onClick={handleProceed}
            >
              {selectedSeats.length === 0
                ? 'Select at least 1 seat'
                : `Proceed to Payment · ${formatXAF(totalFare)}`}
              {selectedSeats.length > 0 && <ArrowRight className="size-4 ml-2" />}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Max {MAX_SEATS} seats per booking · Live seat availability
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
