'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import SeatMap from '@/components/bus/seat-map';
import { cn, formatXAF } from '@/lib/utils';
import {
  Bus, ArrowLeft, ArrowRight, MapPin, Clock, Calendar, Users,
  Wallet, Phone, User, Ticket, CheckCircle2, Download, Share2,
  Loader2, AlertCircle, QrCode,
} from 'lucide-react';
import { format } from 'date-fns';

const QRCode = dynamic(() => import('qrcode.react').then(m => ({ default: m.QRCodeSVG })), {
  ssr: false,
  loading: () => <div className="size-36 bg-muted rounded-xl animate-pulse" />,
});

type AgencyTrip = {
  id: string;
  origin: string;
  destination: string;
  price: number;
  totalSeats: number;
  occupancy: number;
  bookedSeats: string[];
  pendingSeats: string[];
  departureAt: any;
  status: string;
  agencyId: string;
  busNumber?: string;
  busClass?: string;
  amenities?: string[];
};

type BookedTicket = {
  ticketId: string;
  ticketCode: string;
  seat: string;
  agencyId?: string;
  stationId?: string;
  basePrice?: number;
  bookingFee?: number;
  totalCharge?: number;
};

type PlatformFee = { type: 'fixed' | 'percentage'; value: number };
const FALLBACK_FEE: PlatformFee = { type: 'fixed', value: 500 };

const CLASS_LABEL: Record<string, string> = {
  vip: 'VIP', '75': 'Executive 75', '65': 'Executive 65',
  '50': 'Standard 50', '30': 'Mini 30', '18': 'Mini 18', classic: 'Classic',
};

function toDate(val: any): Date {
  if (!val) return new Date();
  if (val.toDate) return val.toDate();
  if (val.seconds) return new Date(val.seconds * 1000);
  return new Date(val);
}

function AgencyName({ agencyId }: { agencyId: string }) {
  const db = useFirestore();
  const [name, setName] = useState('');
  useEffect(() => {
    if (!db || !agencyId) return;
    getDoc(doc(db, 'agencies', agencyId)).then(s => {
      setName(s.exists() ? (s.data()?.name ?? agencyId) : agencyId);
    }).catch(() => setName(agencyId));
  }, [db, agencyId]);
  return <span>{name || agencyId}</span>;
}

const STEPS = ['seats', 'details', 'pay', 'ticket'] as const;
type Step = typeof STEPS[number];

export default function TripBookingPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const router = useRouter();
  const db = useFirestore();
  const { user, isUserLoading } = useUser();
  const { toast } = useToast();

  const [trip, setTrip] = useState<AgencyTrip | null>(null);
  const [tripLoading, setTripLoading] = useState(true);

  const [step, setStep] = useState<Step>('seats');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momopay'>('wallet');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [booking, setBooking] = useState(false);
  const [tickets, setTickets] = useState<BookedTicket[]>([]);
  const [platformFee, setPlatformFee] = useState<PlatformFee>(FALLBACK_FEE);

  // ── Live platform fee subscription ────────────────────────────────────
  // Mirrors mobile/customer/app/bus/checkout.tsx — admin updates to
  // system/settings/bus/config flow through immediately.
  useEffect(() => {
    if (!db) return;
    const unsub = onSnapshot(
      doc(db, 'system', 'settings', 'bus', 'config'),
      (snap) => {
        const d = snap.data() as { platformFee?: { type?: string; value?: number } } | undefined;
        if (d?.platformFee?.type && d.platformFee.value != null) {
          setPlatformFee({
            type: d.platformFee.type === 'percentage' ? 'percentage' : 'fixed',
            value: Number(d.platformFee.value) || 0,
          });
        } else {
          setPlatformFee(FALLBACK_FEE);
        }
      },
      () => setPlatformFee(FALLBACK_FEE)
    );
    return () => unsub();
  }, [db]);

  // ── Live trip subscription ────────────────────────────────────────────
  useEffect(() => {
    if (!db || !tripId) return;
    const ref = doc(db, 'trips', tripId);
    const unsub = onSnapshot(ref, (snap) => {
      if (!snap.exists()) { setTripLoading(false); return; }
      setTrip({ id: snap.id, ...(snap.data() as Omit<AgencyTrip, 'id'>) });
      setTripLoading(false);
    }, () => setTripLoading(false));
    return () => unsub();
  }, [db, tripId]);

  // ── Load wallet balance ───────────────────────────────────────────────
  useEffect(() => {
    if (!db || !user) return;
    const ref = doc(db, 'wallets', user.uid);
    const unsub = onSnapshot(ref, (snap) => {
      setWalletBalance(snap.exists() ? (snap.data()?.balance ?? 0) : 0);
    });
    return () => unsub();
  }, [db, user]);

  // ── Pre-fill name from profile ────────────────────────────────────────
  useEffect(() => {
    if (!user || !db || passengerName) return;
    getDoc(doc(db, 'users', user.uid)).then(s => {
      if (s.exists()) {
        const d = s.data();
        setPassengerName(d?.displayName ?? d?.name ?? '');
        setPassengerPhone(d?.phone ?? d?.phoneNumber ?? '');
      }
    }).catch(() => {});
  }, [user, db, passengerName]);

  const handleSeatToggle = useCallback((seatId: string) => {
    setSelectedSeats(prev =>
      prev.includes(seatId) ? prev.filter(s => s !== seatId) : [...prev, seatId]
    );
  }, []);

  // Per-seat platform booking fee — sourced live from system/settings/bus/config
  // (admin → Settings → Bus → Platform Fee). The same config is read server-side
  // by /api/bus/book-trip so the displayed total matches the amount actually
  // deducted for both wallet and Mobile Money payments.
  const farePerSeat = trip?.price ?? 0;
  const feePerSeat =
    platformFee.type === 'percentage'
      ? Math.round((farePerSeat * platformFee.value) / 100)
      : Math.max(0, Math.round(platformFee.value));
  const seatSubtotal = farePerSeat * selectedSeats.length;
  const bookingFee = feePerSeat * selectedSeats.length;
  const totalFare = seatSubtotal + bookingFee;

  const handleBook = async () => {
    if (!user) { router.push('/signup'); return; }
    if (booking) return;
    setBooking(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/bus/book-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ tripId, seatNumbers: selectedSeats, passengerName, passengerPhone, paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Booking failed');

      // Fetch the per-seat snapshot from the `bus` collection (where
      // /api/bus/book-trip writes basePrice / bookingFee / agencyId / stationId).
      const ticketIds = (data.ticketIds ?? []) as string[];
      const ticketCodes = (data.ticketCodes ?? []) as string[];
      const snapshots = await Promise.all(
        ticketIds.map(async (id) => {
          try {
            const s = await getDoc(doc(db!, 'bus', id));
            return s.exists() ? s.data() : null;
          } catch { return null; }
        })
      );

      const confirmedTickets: BookedTicket[] = ticketIds.map((id, i) => ({
        ticketId: id,
        ticketCode: ticketCodes[i] ?? '',
        seat: (snapshots[i]?.seatNumber as string) ?? selectedSeats[i],
        agencyId: (snapshots[i]?.agencyId as string) ?? trip?.agencyId,
        stationId: (snapshots[i]?.stationId as string) ?? '',
        basePrice: snapshots[i]?.basePrice as number | undefined,
        bookingFee: snapshots[i]?.bookingFee as number | undefined,
        totalCharge: snapshots[i]?.totalCharge as number | undefined,
      }));
      setTickets(confirmedTickets);
      setStep('ticket');
      toast({ title: 'Booking confirmed!', description: `${selectedSeats.length} ticket(s) booked successfully.` });
    } catch (err) {
      toast({ title: 'Booking failed', description: err instanceof Error ? err.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setBooking(false);
    }
  };

  const handleDownloadTicket = async () => {
    try {
      const { default: html2canvas } = await import('html2canvas');
      const el = document.getElementById('ticket-card');
      if (!el) return;
      const canvas = await html2canvas(el, { useCORS: true, scale: 2 });
      const link = document.createElement('a');
      link.download = `eatalyft-ticket-${tickets[0]?.ticketCode ?? 'ticket'}.png`;
      link.href = canvas.toDataURL();
      link.click();
    } catch { toast({ title: 'Download failed', description: 'Please take a screenshot instead.' }); }
  };

  const handleShare = async () => {
    if (!trip || !tickets.length) return;
    const depDate = format(toDate(trip.departureAt), 'EEE, MMM d yyyy');
    const text = `EataLyft Bus Ticket\n${trip.origin} → ${trip.destination}\n${depDate}\nPassenger: ${passengerName}\nSeats: ${tickets.map(t => t.seat).join(', ')}\nCode: ${tickets[0]?.ticketCode}`;
    if (navigator.share) { navigator.share({ title: 'EataLyft Ticket', text }).catch(() => null); }
    else { navigator.clipboard.writeText(text).catch(() => null); toast({ title: 'Copied to clipboard' }); }
  };

  // ── Guards ────────────────────────────────────────────────────────────
  if (tripLoading || isUserLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!trip) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-8 text-center">
        <AlertCircle className="size-12 text-muted-foreground opacity-40" />
        <p className="font-black text-xl uppercase tracking-tighter">Trip Not Found</p>
        <Button variant="outline" onClick={() => router.push('/bus')}>Browse Trips</Button>
      </div>
    );
  }

  const departureDate = toDate(trip.departureAt);
  const availableSeats = (trip.totalSeats ?? 0) - (trip.bookedSeats?.length ?? 0) - (trip.pendingSeats?.length ?? 0);
  const isSoldOut = availableSeats <= 0;
  const isCancelled = trip.status === 'cancelled' || trip.status === 'completed';

  // ── TICKET DISPLAY (step 4) ───────────────────────────────────────────
  if (step === 'ticket' && tickets.length > 0) {
    return (
      <div className="min-h-screen bg-background pb-32 font-display">
        <header className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border px-4 py-3 flex items-center gap-3">
          <div className="size-9 rounded-2xl bg-green-500/10 flex items-center justify-center">
            <CheckCircle2 className="size-5 text-green-500" />
          </div>
          <div>
            <p className="font-black text-sm uppercase tracking-tighter text-green-600">Booking Confirmed</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{tickets.length} ticket(s) issued</p>
          </div>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="icon" className="size-9 rounded-2xl" onClick={handleShare}><Share2 className="size-4" /></Button>
            <Button variant="outline" size="icon" className="size-9 rounded-2xl" onClick={handleDownloadTicket}><Download className="size-4" /></Button>
          </div>
        </header>

        <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
          {tickets.map((t, idx) => (
            <div
              key={t.ticketId}
              id={idx === 0 ? 'ticket-card' : undefined}
              className="rounded-3xl border-2 border-primary/20 bg-card overflow-hidden shadow-xl"
            >
              {/* Header strip */}
              <div className="bg-primary px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bus className="size-5 text-white" />
                  <span className="font-black text-white text-sm uppercase tracking-widest">EataLyft</span>
                </div>
                <Badge className="bg-white/20 text-white border-0 text-[10px] font-black uppercase">
                  {trip.busClass ? (CLASS_LABEL[trip.busClass] ?? trip.busClass) : 'Standard'}
                </Badge>
              </div>

              {/* Route */}
              <div className="px-6 py-5">
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <p className="font-black text-3xl tracking-tighter leading-none">{trip.origin.substring(0, 3).toUpperCase()}</p>
                    <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">{trip.origin}</p>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="h-px w-16 border-t-2 border-dashed border-primary/40" />
                    <ArrowRight className="size-4 text-primary" />
                  </div>
                  <div className="flex-1 text-right">
                    <p className="font-black text-3xl tracking-tighter leading-none">{trip.destination.substring(0, 3).toUpperCase()}</p>
                    <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">{trip.destination}</p>
                  </div>
                </div>

                {/* Details grid */}
                <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-border/50">
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Date</p>
                    <p className="font-black text-sm mt-0.5">{format(departureDate, 'MMM d, yy')}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Departure</p>
                    <p className="font-black text-sm mt-0.5">{format(departureDate, 'HH:mm')}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Seat</p>
                    <p className="font-black text-sm mt-0.5">{t.seat}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Passenger</p>
                    <p className="font-black text-xs mt-0.5 truncate">{passengerName}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Fare</p>
                    <p className="font-black text-sm mt-0.5 text-primary">{formatXAF(trip.price)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Status</p>
                    <Badge className="text-[8px] mt-0.5 bg-green-500/10 text-green-600 border-green-500/20">Confirmed</Badge>
                  </div>
                </div>

                {/* Per-seat fare breakdown — snapshot from booking time */}
                <div className="mt-5 pt-5 border-t border-dashed border-border space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-muted-foreground">Fare</span>
                    <span className="font-black">{formatXAF(t.basePrice ?? trip.price ?? 0)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-muted-foreground">Platform fee</span>
                    <span className="font-black">{formatXAF(t.bookingFee ?? 0)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm pt-1.5 border-t border-border/40">
                    <span className="font-black uppercase">Total paid</span>
                    <span className="font-black text-primary">{formatXAF(t.totalCharge ?? ((t.basePrice ?? trip.price ?? 0) + (t.bookingFee ?? 0)))}</span>
                  </div>
                </div>

                {/* Ticket code + QR */}
                <div className="flex items-center justify-between mt-5 pt-5 border-t border-dashed border-border">
                  <div>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Ticket Code</p>
                    <p className="font-black text-2xl tracking-widest text-primary mt-1">{t.ticketCode}</p>
                    <p className="text-[9px] font-bold text-muted-foreground mt-1 font-mono">{t.ticketId.substring(0, 12)}…</p>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="p-2 bg-white rounded-xl border border-border">
                      <QRCode
                        value={JSON.stringify({
                          v: 2,
                          type: 'eatalyft-bus-ticket',
                          bookingId: t.ticketId,
                          ticketCode: t.ticketCode || '',
                          agencyId: t.agencyId || trip.agencyId || '',
                          stationId: t.stationId || '',
                          tripId: trip.id,
                          seat: t.seat || '',
                          pax: passengerName || '',
                          from: trip.origin || '',
                          to: trip.destination || '',
                          dep: departureDate.toISOString(),
                        })}
                        size={96}
                        level="M"
                      />
                    </div>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Scan at boarding</p>
                  </div>
                </div>

                {/* Agency */}
                {trip.agencyId && (
                  <p className="text-[9px] font-bold text-muted-foreground mt-4 uppercase tracking-widest text-center">
                    Operated by <AgencyName agencyId={trip.agencyId} />
                    {trip.busNumber && ` • ${trip.busNumber}`}
                  </p>
                )}
              </div>
            </div>
          ))}

          <Button
            onClick={() => router.push('/bus')}
            variant="outline"
            className="w-full rounded-2xl font-black uppercase tracking-widest"
          >
            Browse More Trips
          </Button>
          <Button
            onClick={() => router.push('/history/bus')}
            className="w-full rounded-2xl font-black uppercase tracking-widest gap-2"
          >
            <Ticket className="size-4" /> My Bookings
          </Button>
        </div>
      </div>
    );
  }

  // ── BOOKING FLOW (steps 1-3) ──────────────────────────────────────────
  const stepIndex = STEPS.indexOf(step);

  return (
    <div className="min-h-screen bg-background pb-32 font-display">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border px-4 pt-12 pb-4">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <Button variant="ghost" size="icon" className="size-10 rounded-2xl bg-secondary/50"
            onClick={() => {
              if (step === 'seats') router.back();
              else setStep(STEPS[Math.max(0, stepIndex - 1)]);
            }}>
            <ArrowLeft className="size-5" />
          </Button>
          <div>
            <p className="font-black text-xs uppercase tracking-[0.25em]">
              {step === 'seats' ? 'Select Seats' : step === 'details' ? 'Passenger Details' : step === 'pay' ? 'Payment' : 'Ticket'}
            </p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
              {trip.origin} → {trip.destination}
            </p>
          </div>
          {/* Step indicators */}
          <div className="ml-auto flex items-center gap-1.5">
            {(['seats', 'details', 'pay'] as Step[]).map((s, i) => (
              <div key={s} className={cn(
                'size-2 rounded-full transition-all',
                stepIndex >= i ? 'bg-primary' : 'bg-muted'
              )} />
            ))}
          </div>
        </div>
      </header>

      {/* Trip banner */}
      <div className="max-w-2xl mx-auto px-4 pt-5 pb-2">
        <div className="rounded-2xl bg-primary/5 border border-primary/10 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <Bus className="size-5 text-primary" />
              </div>
              <div>
                {trip.agencyId && (
                  <p className="font-black text-xs uppercase tracking-tighter">
                    <AgencyName agencyId={trip.agencyId} />
                  </p>
                )}
                {trip.busNumber && <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{trip.busNumber}</p>}
              </div>
            </div>
            <div className="text-right">
              <p className="font-black text-lg text-primary tracking-tighter">{formatXAF(trip.price)}</p>
              <p className="text-[9px] font-bold text-muted-foreground uppercase">per seat</p>
            </div>
          </div>

          <div className="flex items-center gap-3 mt-3">
            <div className="text-center">
              <p className="font-black text-xl tracking-tighter">{trip.origin.substring(0, 3).toUpperCase()}</p>
              <p className="text-[9px] text-muted-foreground font-bold">{format(departureDate, 'HH:mm')}</p>
            </div>
            <div className="flex-1 flex items-center gap-1">
              <div className="h-px flex-1 border-t-2 border-dashed border-border" />
              <ArrowRight className="size-3 text-muted-foreground" />
              <div className="h-px flex-1 border-t-2 border-dashed border-border" />
            </div>
            <div className="text-center">
              <p className="font-black text-xl tracking-tighter">{trip.destination.substring(0, 3).toUpperCase()}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 mt-3 text-[10px] font-bold text-muted-foreground">
            <div className="flex items-center gap-1"><Calendar className="size-3" />{format(departureDate, 'EEE, MMM d yyyy')}</div>
            <div className="flex items-center gap-1"><Clock className="size-3" />{format(departureDate, 'HH:mm')}</div>
            <div className="flex items-center gap-1"><Users className="size-3" />{availableSeats} left</div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4">
        {/* ── STEP 1: Seat selection ────────────────────────────────────── */}
        {step === 'seats' && (
          <div className="space-y-4">
            {isCancelled && (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 flex items-center gap-3">
                <AlertCircle className="size-5 text-destructive shrink-0" />
                <p className="text-sm font-bold text-destructive">This trip has been {trip.status}.</p>
              </div>
            )}
            {isSoldOut && !isCancelled && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 flex items-center gap-3">
                <AlertCircle className="size-5 text-amber-500 shrink-0" />
                <p className="text-sm font-bold text-amber-600">All seats are sold out.</p>
              </div>
            )}

            {!isCancelled && !isSoldOut && (
              <SeatMap
                busClass={trip.busClass ?? 'classic'}
                bookedSeats={trip.bookedSeats ?? []}
                pendingSeats={trip.pendingSeats ?? []}
                selectedSeats={selectedSeats}
                pricePerSeat={trip.price ?? 0}
                onSeatClick={handleSeatToggle}
              />
            )}

            {selectedSeats.length > 0 && (
              <div className="rounded-2xl bg-primary/5 border border-primary/10 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Selected</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedSeats.map(s => (
                        <Badge key={s} variant="secondary" className="text-xs font-mono">{s}</Badge>
                      ))}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Total</p>
                    <p className="font-black text-xl text-primary tracking-tighter">{formatXAF(totalFare)}</p>
                  </div>
                </div>
              </div>
            )}

            <Button
              className="w-full rounded-2xl font-black uppercase tracking-widest h-14 gap-2 shadow-lg shadow-primary/20"
              disabled={selectedSeats.length === 0 || isCancelled || isSoldOut}
              onClick={() => {
                if (!user) { router.push('/signup'); return; }
                setStep('details');
              }}
            >
              Continue <ArrowRight className="size-4" />
            </Button>
          </div>
        )}

        {/* ── STEP 2: Passenger details ────────────────────────────────── */}
        {step === 'details' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <p className="font-black text-xs uppercase tracking-[0.25em] text-muted-foreground">Passenger Information</p>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                    <User className="size-3" /> Full Name
                  </label>
                  <Input
                    value={passengerName}
                    onChange={e => setPassengerName(e.target.value)}
                    placeholder="Enter passenger full name"
                    className="rounded-xl font-bold h-12"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                    <Phone className="size-3" /> Phone Number
                  </label>
                  <Input
                    value={passengerPhone}
                    onChange={e => setPassengerPhone(e.target.value)}
                    placeholder="+237 6XX XXX XXX"
                    type="tel"
                    className="rounded-xl font-bold h-12"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Booking Summary</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">Route</span>
                  <span className="font-black">{trip.origin} → {trip.destination}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">Departure</span>
                  <span className="font-black">{format(departureDate, 'MMM d, HH:mm')}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">Seats</span>
                  <span className="font-black">{selectedSeats.join(', ')}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-border">
                  <span className="font-black">Total</span>
                  <span className="font-black text-primary text-lg">{formatXAF(totalFare)}</span>
                </div>
              </div>
            </div>

            <Button
              className="w-full rounded-2xl font-black uppercase tracking-widest h-14 gap-2 shadow-lg shadow-primary/20"
              disabled={!passengerName.trim() || !passengerPhone.trim()}
              onClick={() => setStep('pay')}
            >
              Continue to Payment <ArrowRight className="size-4" />
            </Button>
          </div>
        )}

        {/* ── STEP 3: Payment ──────────────────────────────────────────── */}
        {step === 'pay' && (
          <div className="space-y-4">
            <div className="space-y-3">
              {/* Wallet option */}
              <button
                type="button"
                onClick={() => setPaymentMethod('wallet')}
                className={cn(
                  'w-full rounded-2xl border-2 p-4 text-left transition-all',
                  paymentMethod === 'wallet'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card hover:border-primary/40'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Wallet className="size-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-black text-sm">EataLyft Wallet</p>
                      <p className="text-[10px] font-bold text-muted-foreground">
                        Balance: {walletBalance !== null ? formatXAF(walletBalance) : '…'}
                      </p>
                    </div>
                  </div>
                  <div className={cn(
                    'size-5 rounded-full border-2 flex items-center justify-center transition-all',
                    paymentMethod === 'wallet' ? 'border-primary bg-primary' : 'border-muted-foreground'
                  )}>
                    {paymentMethod === 'wallet' && <div className="size-2 rounded-full bg-white" />}
                  </div>
                </div>
                {paymentMethod === 'wallet' && walletBalance !== null && walletBalance < totalFare && (
                  <p className="mt-2 text-[10px] font-bold text-destructive">
                    Insufficient balance. Need {formatXAF(totalFare - walletBalance)} more.
                  </p>
                )}
              </button>

              {/* MoMo option */}
              <button
                type="button"
                onClick={() => setPaymentMethod('momopay')}
                className={cn(
                  'w-full rounded-2xl border-2 p-4 text-left transition-all',
                  paymentMethod === 'momopay'
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card hover:border-primary/40'
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
                      <Phone className="size-5 text-amber-500" />
                    </div>
                    <div>
                      <p className="font-black text-sm">Mobile Money</p>
                      <p className="text-[10px] font-bold text-muted-foreground">MTN MoMo / Orange Money</p>
                    </div>
                  </div>
                  <div className={cn(
                    'size-5 rounded-full border-2 flex items-center justify-center transition-all',
                    paymentMethod === 'momopay' ? 'border-primary bg-primary' : 'border-muted-foreground'
                  )}>
                    {paymentMethod === 'momopay' && <div className="size-2 rounded-full bg-white" />}
                  </div>
                </div>
              </button>
            </div>

            {/* Final summary */}
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Order Summary</p>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">{selectedSeats.length} × Seat</span>
                  <span className="font-black">{formatXAF(trip.price)} each</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">Subtotal</span>
                  <span className="font-black">{formatXAF(seatSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground font-bold">
                    Booking Fee ({selectedSeats.length} × {platformFee.type === 'percentage'
                      ? `${platformFee.value}%`
                      : formatXAF(platformFee.value)})
                  </span>
                  <span className="font-black">{formatXAF(bookingFee)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-border">
                  <span className="font-black uppercase">Total Due</span>
                  <span className="font-black text-primary text-xl tracking-tighter">{formatXAF(totalFare)}</span>
                </div>
                <p className="text-[10px] font-bold text-muted-foreground pt-1 leading-relaxed">
                  Includes a non-refundable platform fee of {platformFee.type === 'percentage'
                    ? `${platformFee.value}%`
                    : formatXAF(platformFee.value)} per seat.
                  {paymentMethod === 'momopay' && ' Mobile Money may add a small operator surcharge.'}
                </p>
              </div>
            </div>

            <Button
              className="w-full rounded-2xl font-black uppercase tracking-widest h-14 gap-2 shadow-lg shadow-primary/20"
              onClick={handleBook}
              disabled={booking || (paymentMethod === 'wallet' && walletBalance !== null && walletBalance < totalFare)}
            >
              {booking ? <><Loader2 className="size-4 animate-spin" /> Processing…</> : <><QrCode className="size-4" /> Confirm & Get Ticket</>}
            </Button>

            <p className="text-center text-[10px] font-bold text-muted-foreground">
              By booking you agree to EataLyft's terms. Tickets are non-refundable after departure.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
