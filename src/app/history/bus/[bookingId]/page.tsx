'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { getBookingById, cancelBooking } from '@/lib/services/busService';
import { BusBooking } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, Download, Share2,
  Calendar, User, Phone, Clock, CheckCircle2, XCircle, RotateCcw,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import { useToast } from '@/hooks/use-toast';

const QRCode = dynamic(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })), {
  ssr: false,
  loading: () => <div className="size-24 bg-muted rounded animate-pulse" />,
});

const BOOKING_STATUS: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  confirmed: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  pending: { label: 'Pending', color: 'bg-amber-500/10 text-amber-600 border-amber-500/30', icon: Clock },
  cancelled: { label: 'Cancelled', color: 'bg-red-500/10 text-red-600 border-red-500/30', icon: XCircle },
  refunded: { label: 'Refunded', color: 'bg-purple-500/10 text-purple-600 border-purple-500/30', icon: RotateCcw },
};

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-500/10 text-green-600',
  pending: 'bg-amber-500/10 text-amber-600',
  failed: 'bg-red-500/10 text-red-600',
  refunded: 'bg-purple-500/10 text-purple-600',
};

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();
  const bookingId = params.bookingId as string;

  const [booking, setBooking] = useState<BusBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!db || !bookingId) { setLoading(false); setNotFound(true); return; }
    getBookingById(db, bookingId)
      .then((b) => { if (!b) setNotFound(true); else setBooking(b); })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [db, bookingId]);

  const handleCancel = async () => {
    if (!db || !booking) return;
    if (!confirm('Cancel this booking? Your payment will be refunded to your wallet if applicable.')) return;
    setCancelling(true);
    try {
      await cancelBooking(db, booking.id);
      setBooking((prev) => prev ? { ...prev, bookingStatus: 'cancelled', paymentStatus: 'refunded' } : null);
      toast({ title: 'Booking cancelled', description: 'Refund will be processed to your wallet.' });
    } catch (err: unknown) {
      toast({ title: 'Failed to cancel', description: err instanceof Error ? err.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setCancelling(false);
    }
  };

  const handleDownload = async () => {
    try {
      const { default: html2canvas } = await import('html2canvas');
      const el = document.getElementById('ticket-card');
      if (!el) return;
      const canvas = await html2canvas(el, { useCORS: true, scale: 2 });
      const link = document.createElement('a');
      link.download = `eatalyft-ticket-${booking?.ticketCode ?? 'ticket'}.png`;
      link.href = canvas.toDataURL();
      link.click();
    } catch {
      alert('Download failed. Please take a screenshot instead.');
    }
  };

  const handleShare = async () => {
    if (!booking) return;
    const text = `EataLyft Bus Ticket\n${booking.from} → ${booking.to}\n${formatTripDate(booking.departureDate ?? '')}\nTicket: ${booking.ticketCode}`;
    if (navigator.share) {
      await navigator.share({ title: 'EataLyft Ticket', text }).catch(() => null);
    } else {
      await navigator.clipboard.writeText(text).catch(() => null);
      toast({ title: 'Copied to clipboard' });
    }
  };

  const cfg = booking ? (BOOKING_STATUS[booking.bookingStatus ?? 'pending'] ?? BOOKING_STATUS.pending) : null;

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ChevronLeft className="size-5" />
          </button>
          <h1 className="font-bold text-lg">Booking Detail</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        {loading && (
          <div className="animate-pulse space-y-4">
            <div className="h-32 bg-muted rounded-2xl" />
            <div className="h-56 bg-muted rounded-2xl" />
          </div>
        )}

        {notFound && !loading && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <AlertCircle className="size-10 text-destructive" />
            <p className="font-semibold">Booking not found</p>
            <Link href="/history/bus"><Button variant="outline">Back to My Bookings</Button></Link>
          </div>
        )}

        {booking && !loading && cfg && (
          <>
            {/* Status banner */}
            <div className={cn('rounded-2xl border p-4 flex items-center gap-3', cfg.color)}>
              <cfg.icon className="size-5 flex-shrink-0" />
              <div>
                <p className="font-semibold text-sm">{cfg.label}</p>
                <p className="text-xs opacity-80">
                  {booking.bookingStatus === 'confirmed'
                    ? 'Show QR code at boarding'
                    : booking.bookingStatus === 'cancelled'
                      ? 'This booking has been cancelled'
                      : 'Payment pending confirmation'}
                </p>
              </div>
            </div>

            {/* Ticket card */}
            <div id="ticket-card" className="rounded-2xl overflow-hidden border border-border bg-card shadow-md">
              <div className="bg-gradient-to-r from-green-600 to-emerald-500 p-4 text-white">
                <div className="flex items-center gap-2 mb-2">
                  <Bus className="size-4" />
                  <span className="font-bold text-sm">EataLyft</span>
                  <Badge className="ml-auto bg-white/20 text-white border-white/30 text-xs">
                    {(booking.bookingStatus ?? '').toUpperCase()}
                  </Badge>
                </div>
                <p className="font-mono text-lg font-bold tracking-widest">{booking.ticketCode ?? ''}</p>
                <p className="text-green-100 text-xs">{booking.busCompany ?? ''} · {booking.busType ?? ''}</p>
              </div>

              <div className="flex items-center">
                <div className="size-4 -ml-2 rounded-full bg-background border border-border" />
                <div className="flex-1 border-t-2 border-dashed border-border mx-1" />
                <div className="size-4 -mr-2 rounded-full bg-background border border-border" />
              </div>

              <div className="p-4 grid grid-cols-5 gap-4">
                <div className="col-span-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="text-center">
                      <p className="font-bold">{(booking.from ?? '').substring(0, 3).toUpperCase()}</p>
                      <p className="text-xs text-muted-foreground">{formatTime(booking.departureTime ?? '')}</p>
                    </div>
                    <div className="flex-1 flex items-center">
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                      <ArrowRight className="size-3 text-muted-foreground mx-1" />
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                    </div>
                    <div className="text-center">
                      <p className="font-bold">{(booking.to ?? '').substring(0, 3).toUpperCase()}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5"><Calendar className="size-3" />{formatTripDate(booking.departureDate ?? '')}</p>
                    <p className="flex items-center gap-1.5"><User className="size-3" />{booking.passengerName ?? ''}</p>
                    <p className="flex items-center gap-1.5"><Phone className="size-3" />{booking.passengerPhone ?? ''}</p>
                    <p className="flex items-center gap-1.5"><Bus className="size-3" />{booking.busNumber ?? ''}</p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Seats</p>
                    <div className="flex flex-wrap gap-1">
                      {(booking.seatNumbers ?? []).map((s) => (
                        <Badge key={s} variant="secondary" className="font-mono text-xs">{s}</Badge>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="text-xs">
                      <p className="text-muted-foreground capitalize">
                        {(booking.paymentMethod ?? '').replace('momopay', 'MoMo Pay')}
                      </p>
                      <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold', PAYMENT_STATUS_COLORS[booking.paymentStatus ?? 'pending'] ?? '')}>
                        {(booking.paymentStatus ?? '').toUpperCase()}
                      </span>
                    </div>
                    <p className="font-bold text-primary">{formatXAF(booking.totalFare ?? 0)}</p>
                  </div>
                </div>

                <div className="col-span-2 flex flex-col items-center justify-center gap-2">
                  <Suspense fallback={<div className="size-24 bg-muted rounded animate-pulse" />}>
                    <QRCode
                      value={JSON.stringify({ ticketCode: booking.ticketCode, bookingId: booking.id, tripId: booking.tripId })}
                      size={88}
                    />
                  </Suspense>
                  <p className="text-[10px] text-muted-foreground text-center">Scan at boarding</p>
                </div>
              </div>

              <div className="bg-muted/50 px-4 py-2">
                <p className="font-mono text-xs text-center text-muted-foreground tracking-wider">{booking.ticketCode ?? ''}</p>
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

            {booking.bookingStatus === 'confirmed' && (
              <Button
                variant="outline"
                className="w-full rounded-xl text-destructive border-destructive/30 hover:bg-destructive/5"
                onClick={handleCancel}
                disabled={cancelling}
              >
                {cancelling ? <Loader2 className="size-4 mr-2 animate-spin" /> : <XCircle className="size-4 mr-2" />}
                {cancelling ? 'Cancelling...' : 'Cancel Booking'}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
