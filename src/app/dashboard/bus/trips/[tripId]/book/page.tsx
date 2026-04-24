'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useUser } from '@/firebase';
import { subscribeTripSeats, bookSeats, getTripBookings } from '@/lib/services/busService';
import { BusTrip, BusBooking } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, Users, Calendar,
  CheckCircle2, Loader2, Phone, User, CreditCard, Wallet,
  XCircle, RotateCcw, Clock, Download,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

const MAX_SEATS = 5;

type PaymentMethod = 'wallet' | 'momopay';

function SeatBtn({
  seatNumber,
  status,
  isSelected,
  onToggle,
}: {
  seatNumber: string;
  status: string;
  isSelected: boolean;
  onToggle: (s: string) => void;
}) {
  const isAvailable = status === 'available';
  const isBooked = status === 'booked' || status === 'reserved';

  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={() => isAvailable && onToggle(seatNumber)}
      className={cn(
        'aspect-square w-full rounded-md border-2 text-[10px] font-bold transition-all duration-200 flex items-center justify-center',
        isAvailable && !isSelected && 'bg-card border-border hover:border-primary hover:text-primary cursor-pointer',
        isSelected && 'bg-primary border-primary text-white',
        isBooked && 'bg-muted/60 border-muted text-muted-foreground cursor-not-allowed opacity-60',
        status === 'blocked' && 'bg-muted border-muted text-muted-foreground cursor-not-allowed opacity-40',
      )}
    >
      {isBooked ? '✕' : seatNumber}
    </button>
  );
}

export default function StaffBusBookingPage() {
  const params = useParams();
  const router = useRouter();
  const db = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const tripId = params.tripId as string;

  const [trip, setTrip] = useState<BusTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [bookings, setBookings] = useState<BusBooking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);

  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [passengerEmail, setPassengerEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('wallet');
  const [submitting, setSubmitting] = useState(false);
  const [successDialog, setSuccessDialog] = useState(false);
  const [lastBookingId, setLastBookingId] = useState('');

  const toggleSeat = useCallback((seat: string) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seat)) return prev.filter((s) => s !== seat);
      if (prev.length >= MAX_SEATS) {
        toast({ title: `Max ${MAX_SEATS} seats`, variant: 'destructive' });
        return prev;
      }
      return [...prev, seat];
    });
  }, [toast]);

  const loadBookings = useCallback(async () => {
    if (!db || !tripId) return;
    setBookingsLoading(true);
    try {
      const result = await getTripBookings(db, tripId);
      setBookings(result);
    } catch { /* silent */ }
    finally { setBookingsLoading(false); }
  }, [db, tripId]);

  useEffect(() => {
    if (!db || !tripId) return;
    const unsub = subscribeTripSeats(db, tripId, (t) => {
      setTrip(t);
      setLoading(false);
    });
    return () => unsub();
  }, [db, tripId]);

  useEffect(() => { loadBookings(); }, [loadBookings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user || !trip) return;
    if (selectedSeats.length === 0) { toast({ title: 'Select at least 1 seat', variant: 'destructive' }); return; }
    if (!passengerName.trim() || !passengerPhone.trim()) {
      toast({ title: 'Passenger name and phone are required', variant: 'destructive' });
      return;
    }

    setSubmitting(true);
    const result = await bookSeats(db, {
      tripId,
      userId: user.uid,
      bookedBy: user.uid,
      bookedByRole: 'sub_agent',
      bookedByName: user.displayName ?? user.email ?? 'Staff',
      passengerName: passengerName.trim(),
      passengerPhone: passengerPhone.trim(),
      passengerEmail: passengerEmail.trim() || undefined,
      seatNumbers: selectedSeats,
      paymentMethod,
    });
    setSubmitting(false);

    if (result.success) {
      setLastBookingId(result.bookingId ?? '');
      setSuccessDialog(true);
      setSelectedSeats([]);
      setPassengerName('');
      setPassengerPhone('');
      setPassengerEmail('');
      loadBookings();
    } else {
      toast({ title: 'Booking failed', description: result.error, variant: 'destructive' });
    }
  };

  const seatRows: BusTrip['seats'][] = [];
  if (trip?.seats) {
    const COLS = 4;
    const sorted = [...trip.seats].sort((a, b) => a.seatNumber.localeCompare(b.seatNumber));
    for (let i = 0; i < sorted.length; i += COLS) {
      seatRows.push(sorted.slice(i, i + COLS));
    }
  }

  const totalFare = (trip?.baseFare ?? 0) * selectedSeats.length;

  const BOOKING_STATUS_ICON: Record<string, React.ElementType> = {
    confirmed: CheckCircle2, pending: Clock, cancelled: XCircle, refunded: RotateCcw,
  };
  const BOOKING_STATUS_COLOR: Record<string, string> = {
    confirmed: 'text-green-600', pending: 'text-amber-600', cancelled: 'text-red-600', refunded: 'text-purple-600',
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            <Bus className="size-5 text-primary" />
            <h1 className="font-bold text-lg">Staff Booking</h1>
          </div>
          {trip && (
            <div className="ml-auto text-sm text-muted-foreground hidden sm:block">
              {trip.from} → {trip.to} · {formatTripDate(trip.departureDate ?? '')}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-4">
        {loading && (
          <div className="animate-pulse space-y-4">
            <div className="h-24 bg-muted rounded-2xl" />
            <div className="h-64 bg-muted rounded-2xl" />
          </div>
        )}

        {!loading && trip && (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Left: Seat map + trip info */}
            <div className="space-y-4">
              {/* Trip summary */}
              <div className="rounded-2xl border border-border bg-card p-4">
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
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Calendar className="size-3" />{formatTripDate(trip.departureDate ?? '')}</span>
                  <span className="flex items-center gap-1"><Users className="size-3" />{trip.availableSeats ?? 0} available</span>
                </div>
              </div>

              {/* Seat grid */}
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="font-semibold text-sm">Seat Map</p>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1"><span className="size-3 rounded border-2 border-border bg-card" />Free</span>
                    <span className="flex items-center gap-1"><span className="size-3 rounded border-2 border-primary bg-primary" />Selected</span>
                    <span className="flex items-center gap-1"><span className="size-3 rounded border-2 border-muted bg-muted/60 opacity-60" />Booked</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3 text-xs text-muted-foreground">
                  <div className="h-px flex-1 bg-border" />
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted">
                    <Bus className="size-3" />
                    <span>Front</span>
                  </div>
                  <div className="h-px flex-1 bg-border" />
                </div>

                <div className="space-y-2">
                  {seatRows.map((row, idx) => (
                    <div key={idx} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${row.length}, 1fr)` }}>
                      {row.map((seat) => (
                        <SeatBtn
                          key={seat.seatNumber}
                          seatNumber={seat.seatNumber}
                          status={seat.status}
                          isSelected={selectedSeats.includes(seat.seatNumber)}
                          onToggle={toggleSeat}
                        />
                      ))}
                    </div>
                  ))}
                </div>

                {selectedSeats.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                    <div className="flex flex-wrap gap-1">
                      {selectedSeats.map((s) => (
                        <Badge key={s} variant="secondary" className="text-xs font-mono">{s}</Badge>
                      ))}
                    </div>
                    <p className="font-bold text-primary text-sm">{formatXAF(totalFare)}</p>
                  </div>
                )}
              </div>

              {/* Recent bookings */}
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="font-semibold text-sm mb-3">Trip Bookings ({bookings.length})</p>
                {bookingsLoading && <p className="text-xs text-muted-foreground">Loading...</p>}
                {!bookingsLoading && bookings.length === 0 && (
                  <p className="text-xs text-muted-foreground">No bookings yet for this trip.</p>
                )}
                {!bookingsLoading && bookings.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {bookings.map((b) => {
                      const Icon = BOOKING_STATUS_ICON[b.bookingStatus ?? 'pending'] ?? Clock;
                      return (
                        <div key={b.id} className="flex items-center justify-between text-xs p-2 rounded-lg bg-muted/50">
                          <div>
                            <p className="font-medium">{b.passengerName ?? ''}</p>
                            <p className="text-muted-foreground">{(b.seatNumbers ?? []).join(', ')}</p>
                          </div>
                          <div className="text-right">
                            <p className={cn('font-medium flex items-center gap-0.5', BOOKING_STATUS_COLOR[b.bookingStatus ?? 'pending'] ?? '')}>
                              <Icon className="size-3" />
                              <span className="capitalize">{b.bookingStatus}</span>
                            </p>
                            <p className="text-muted-foreground">{formatXAF(b.totalFare ?? 0)}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Booking form */}
            <div>
              <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-4 space-y-4 sticky top-20">
                <p className="font-semibold">Passenger Details</p>

                <div className="space-y-3">
                  <div>
                    <Label htmlFor="pName" className="text-xs">Full Name *</Label>
                    <div className="relative mt-1">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                      <Input
                        id="pName"
                        placeholder="Passenger full name"
                        value={passengerName}
                        onChange={(e) => setPassengerName(e.target.value)}
                        required
                        className="pl-9 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="pPhone" className="text-xs">Phone Number *</Label>
                    <div className="relative mt-1">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                      <Input
                        id="pPhone"
                        placeholder="+237 6XX XXX XXX"
                        value={passengerPhone}
                        onChange={(e) => setPassengerPhone(e.target.value)}
                        required
                        className="pl-9 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="pEmail" className="text-xs">Email (optional)</Label>
                    <Input
                      id="pEmail"
                      type="email"
                      placeholder="passenger@email.com"
                      value={passengerEmail}
                      onChange={(e) => setPassengerEmail(e.target.value)}
                      className="mt-1 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium">Payment Method</p>
                  {(['wallet', 'momopay'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={cn(
                        'w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all',
                        paymentMethod === method ? 'border-primary bg-primary/5' : 'border-border hover:border-border/80'
                      )}
                    >
                      {method === 'wallet' ? <Wallet className="size-4 text-primary" /> : <CreditCard className="size-4 text-primary" />}
                      <span className="text-sm font-medium capitalize">
                        {method === 'momopay' ? 'MoMo Pay' : 'Wallet'}
                      </span>
                      <div className={cn('ml-auto size-4 rounded-full border-2 flex items-center justify-center', paymentMethod === method ? 'border-primary bg-primary' : 'border-border')}>
                        {paymentMethod === method && <div className="size-2 rounded-full bg-white" />}
                      </div>
                    </button>
                  ))}
                </div>

                {selectedSeats.length > 0 && (
                  <div className="rounded-xl bg-muted/50 p-3 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Seats</span>
                      <span>{selectedSeats.join(', ')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fare per seat</span>
                      <span>{formatXAF(trip.baseFare ?? 0)}</span>
                    </div>
                    <div className="flex justify-between font-bold border-t border-border pt-1 mt-1">
                      <span>Total</span>
                      <span className="text-primary">{formatXAF(totalFare)}</span>
                    </div>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full rounded-xl"
                  disabled={submitting || selectedSeats.length === 0}
                >
                  {submitting ? (
                    <><Loader2 className="size-4 mr-2 animate-spin" />Processing...</>
                  ) : (
                    <>Book {selectedSeats.length > 0 ? selectedSeats.length : ''} Seat{selectedSeats.length !== 1 ? 's' : ''} · {formatXAF(totalFare)}</>
                  )}
                </Button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Success dialog */}
      <Dialog open={successDialog} onOpenChange={setSuccessDialog}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader>
            <DialogTitle>Booking Confirmed!</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="size-14 rounded-full bg-green-500/10 flex items-center justify-center">
              <CheckCircle2 className="size-8 text-green-500" />
            </div>
            <p className="text-center text-sm text-muted-foreground">
              Booking created successfully. The passenger can collect their ticket at the counter.
            </p>
            <div className="grid grid-cols-2 gap-3 w-full">
              <Button variant="outline" onClick={() => setSuccessDialog(false)} className="rounded-xl">
                Book Another
              </Button>
              {lastBookingId && (
                <Button onClick={() => { setSuccessDialog(false); router.push(`/bus/success/${lastBookingId}`); }} className="rounded-xl">
                  View Ticket
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
