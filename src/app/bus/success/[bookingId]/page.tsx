'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { getBookingById } from '@/lib/services/busService';
import { BusBooking } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2, Bus, ArrowRight, ChevronLeft, Download,
  Share2, History, MapPin, Calendar, Clock, User, Phone,
  CreditCard, QrCode, AlertCircle,
} from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';

const QRCode = dynamic(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })), {
  ssr: false,
  loading: () => <div className="size-24 bg-muted rounded animate-pulse" />,
});

const BOOKING_STATUS_STYLES: Record<string, string> = {
  confirmed: 'bg-green-500/10 text-green-600 border-green-500/30',
  pending: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  cancelled: 'bg-red-500/10 text-red-600 border-red-500/30',
  refunded: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
};

const PAYMENT_STATUS_STYLES: Record<string, string> = {
  paid: 'bg-green-500/10 text-green-600',
  pending: 'bg-amber-500/10 text-amber-600',
  failed: 'bg-red-500/10 text-red-600',
  refunded: 'bg-purple-500/10 text-purple-600',
};

function TicketContent({ booking }: { booking: BusBooking }) {
  const ticketRef = useRef<HTMLDivElement>(null);

  const qrPayload = JSON.stringify({
    ticketCode: booking.ticketCode,
    bookingId: booking.id,
    tripId: booking.tripId,
  });

  const handleDownload = async () => {
    try {
      const { default: html2canvas } = await import('html2canvas');
      if (!ticketRef.current) return;
      const canvas = await html2canvas(ticketRef.current, { useCORS: true, scale: 2 });
      const link = document.createElement('a');
      link.download = `eatalyft-ticket-${booking.ticketCode}.png`;
      link.href = canvas.toDataURL();
      link.click();
    } catch {
      alert('Download failed. Please take a screenshot instead.');
    }
  };

  const handleShare = async () => {
    const text = `EataLyft Bus Ticket\n${booking.from} → ${booking.to}\n${formatTripDate(booking.departureDate ?? '')}\nTicket: ${booking.ticketCode}`;
    if (navigator.share) {
      await navigator.share({ title: 'EataLyft Ticket', text }).catch(() => null);
    } else {
      await navigator.clipboard.writeText(text).catch(() => null);
      alert('Ticket details copied to clipboard!');
    }
  };

  return (
    <div className="space-y-4">
      {/* Confirmed banner */}
      <div className="flex flex-col items-center gap-2 py-4">
        <div className="size-14 rounded-full bg-green-500/10 flex items-center justify-center">
          <CheckCircle2 className="size-8 text-green-500" />
        </div>
        <h1 className="text-xl font-bold">Booking Confirmed!</h1>
        <p className="text-sm text-muted-foreground text-center">
          Your ticket has been issued. Show the QR code at boarding.
        </p>
      </div>

      {/* Ticket card */}
      <div ref={ticketRef} className="rounded-2xl overflow-hidden border border-border bg-card shadow-md">
        {/* Green header */}
        <div className="bg-gradient-to-r from-green-600 to-emerald-500 p-4 text-white">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Bus className="size-5" />
              <span className="font-bold">EataLyft</span>
            </div>
            <Badge className="bg-white/20 text-white border-white/30 text-xs">
              {(booking.bookingStatus ?? '').toUpperCase()}
            </Badge>
          </div>
          <p className="font-mono text-xl font-bold tracking-widest">{booking.ticketCode ?? ''}</p>
          <p className="text-green-100 text-xs mt-0.5">{booking.busCompany ?? ''} · {booking.busType ?? ''}</p>
        </div>

        {/* Perforation divider */}
        <div className="flex items-center">
          <div className="size-4 -ml-2 rounded-full bg-background border border-border" />
          <div className="flex-1 border-t-2 border-dashed border-border mx-1" />
          <div className="size-4 -mr-2 rounded-full bg-background border border-border" />
        </div>

        {/* Body */}
        <div className="p-4 grid grid-cols-5 gap-4">
          {/* Left: info */}
          <div className="col-span-3 space-y-3">
            {/* Route */}
            <div className="flex items-center gap-2">
              <div className="text-center">
                <p className="font-bold text-base">{(booking.from ?? '').substring(0, 3).toUpperCase()}</p>
                <p className="text-xs text-muted-foreground">{formatTime(booking.departureTime ?? '')}</p>
              </div>
              <div className="flex-1 flex items-center">
                <div className="h-px flex-1 border-t border-dashed border-border" />
                <ArrowRight className="size-3 text-muted-foreground mx-1" />
                <div className="h-px flex-1 border-t border-dashed border-border" />
              </div>
              <div className="text-center">
                <p className="font-bold text-base">{(booking.to ?? '').substring(0, 3).toUpperCase()}</p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Calendar className="size-3 flex-shrink-0" />
                <span>{formatTripDate(booking.departureDate ?? '')}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <User className="size-3 flex-shrink-0" />
                <span className="truncate">{booking.passengerName ?? ''}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Phone className="size-3 flex-shrink-0" />
                <span>{booking.passengerPhone ?? ''}</span>
              </div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Bus className="size-3 flex-shrink-0" />
                <span>{booking.busNumber ?? ''}</span>
              </div>
            </div>

            {/* Seats */}
            <div>
              <p className="text-xs text-muted-foreground mb-1">Seats</p>
              <div className="flex flex-wrap gap-1">
                {(booking.seatNumbers ?? []).map((s) => (
                  <Badge key={s} variant="secondary" className="text-xs font-mono">{s}</Badge>
                ))}
              </div>
            </div>

            {/* Payment */}
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <div className="text-xs text-muted-foreground">
                <p className="capitalize">{(booking.paymentMethod ?? '').replace('momopay', 'MoMo Pay')}</p>
                <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold', PAYMENT_STATUS_STYLES[booking.paymentStatus ?? 'pending'] ?? '')}>
                  {(booking.paymentStatus ?? '').toUpperCase()}
                </span>
              </div>
              <p className="font-bold text-sm text-primary">{formatXAF(booking.totalFare ?? 0)}</p>
            </div>
          </div>

          {/* Right: QR */}
          <div className="col-span-2 flex flex-col items-center justify-center gap-2">
            <Suspense fallback={<div className="size-24 bg-muted rounded animate-pulse" />}>
              <QRCode value={qrPayload} size={96} />
            </Suspense>
            <p className="text-[10px] text-muted-foreground text-center">Scan at boarding</p>
          </div>
        </div>

        {/* Bottom strip */}
        <div className="bg-muted/50 px-4 py-2">
          <p className="font-mono text-xs text-center text-muted-foreground tracking-wider">
            {booking.ticketCode ?? ''}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={handleDownload} className="rounded-xl">
          <Download className="size-4 mr-2" />
          Download
        </Button>
        <Button variant="outline" onClick={handleShare} className="rounded-xl">
          <Share2 className="size-4 mr-2" />
          Share
        </Button>
      </div>
      <Link href="/history/bus">
        <Button variant="ghost" className="w-full rounded-xl">
          <History className="size-4 mr-2" />
          View All Bookings
        </Button>
      </Link>
      <Link href="/bus">
        <Button className="w-full rounded-xl">
          <Bus className="size-4 mr-2" />
          Book Another Trip
        </Button>
      </Link>
    </div>
  );
}

export default function BusSuccessPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const db = useFirestore();

  const bookingId = (params.bookingId as string) ?? searchParams?.get('bookingId') ?? '';
  const [booking, setBooking] = useState<BusBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!db || !bookingId) { setLoading(false); setNotFound(true); return; }
    getBookingById(db, bookingId).then((b) => {
      if (!b) setNotFound(true);
      else setBooking(b);
    }).catch(() => setNotFound(true)).finally(() => setLoading(false));
  }, [db, bookingId]);

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.push('/bus')} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <h1 className="font-bold text-lg">Your Ticket</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4">
        {loading && (
          <div className="animate-pulse space-y-4">
            <div className="h-32 bg-muted rounded-2xl" />
            <div className="h-48 bg-muted rounded-2xl" />
            <div className="h-10 bg-muted rounded-xl" />
          </div>
        )}

        {notFound && !loading && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="font-semibold">Booking not found</p>
            <p className="text-sm text-muted-foreground">
              We couldn&apos;t find this booking. It may have been removed or the link is invalid.
            </p>
            <Link href="/history/bus">
              <Button variant="outline">View My Bookings</Button>
            </Link>
          </div>
        )}

        {booking && !loading && <TicketContent booking={booking} />}
      </div>
    </div>
  );
}
