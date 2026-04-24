'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { formatXAF, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bus, ChevronLeft, ArrowRight, AlertCircle, Download, Share2,
  Calendar, User, Phone, Clock, CheckCircle2, XCircle, RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

const QRCode = dynamic(() => import('qrcode.react').then((m) => ({ default: m.QRCodeSVG })), {
  ssr: false,
  loading: () => <div className="size-24 bg-muted rounded animate-pulse" />,
});

type BusTicket = {
  id: string;
  tripId?: string;
  agencyId?: string;
  agencyName?: string;
  customerName?: string;
  customerPhone?: string;
  from?: string;
  to?: string;
  seatNumber?: string;
  price?: number;
  basePrice?: number;
  bookingFee?: number;
  totalCharge?: number;
  busNumber?: string;
  busClass?: string;
  stationId?: string;
  stationName?: string;
  stationLocation?: string;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  checkedIn?: boolean;
  ticketCode?: string;
  departureAt?: { toDate?: () => Date; seconds?: number };
  departureDate?: { toDate?: () => Date; seconds?: number };
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  booked: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  confirmed: { label: 'Confirmed', color: 'bg-green-500/10 text-green-600 border-green-500/30', icon: CheckCircle2 },
  pending: { label: 'Pending', color: 'bg-amber-500/10 text-amber-600 border-amber-500/30', icon: Clock },
  cancelled: { label: 'Cancelled', color: 'bg-red-500/10 text-red-600 border-red-500/30', icon: XCircle },
  refunded: { label: 'Refunded', color: 'bg-purple-500/10 text-purple-600 border-purple-500/30', icon: RotateCcw },
  used: { label: 'Used', color: 'bg-muted text-muted-foreground border-border', icon: CheckCircle2 },
};

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-500/10 text-green-600',
  pending: 'bg-amber-500/10 text-amber-600',
  failed: 'bg-red-500/10 text-red-600',
  refunded: 'bg-purple-500/10 text-purple-600',
};

function toDate(val: BusTicket['departureAt']): Date | null {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (typeof val.seconds === 'number') return new Date(val.seconds * 1000);
  return null;
}

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();
  const bookingId = params.bookingId as string;

  const [ticket, setTicket] = useState<BusTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!db || !bookingId) { setLoading(false); setNotFound(true); return; }
    const unsub = onSnapshot(
      doc(db, 'bus', bookingId),
      (snap) => {
        if (!snap.exists()) { setNotFound(true); setTicket(null); }
        else { setTicket({ id: snap.id, ...(snap.data() as Omit<BusTicket, 'id'>) }); setNotFound(false); }
        setLoading(false);
      },
      () => { setNotFound(true); setLoading(false); }
    );
    return () => unsub();
  }, [db, bookingId]);

  const handleDownload = async () => {
    try {
      const { default: html2canvas } = await import('html2canvas');
      const el = document.getElementById('ticket-card');
      if (!el) return;
      const canvas = await html2canvas(el, { useCORS: true, scale: 2 });
      const link = document.createElement('a');
      link.download = `eatalyft-ticket-${ticket?.ticketCode ?? 'ticket'}.png`;
      link.href = canvas.toDataURL();
      link.click();
    } catch {
      alert('Download failed. Please take a screenshot instead.');
    }
  };

  const handleShare = async () => {
    if (!ticket) return;
    const dep = toDate(ticket.departureAt) ?? toDate(ticket.departureDate);
    const text = `EataLyft Bus Ticket\n${ticket.from} → ${ticket.to}\n${dep ? format(dep, 'EEE, MMM d yyyy HH:mm') : ''}\nTicket: ${ticket.ticketCode}`;
    if (navigator.share) {
      await navigator.share({ title: 'EataLyft Ticket', text }).catch(() => null);
    } else {
      await navigator.clipboard.writeText(text).catch(() => null);
      toast({ title: 'Copied to clipboard' });
    }
  };

  const cfg = ticket ? (STATUS_CONFIG[ticket.status ?? 'pending'] ?? STATUS_CONFIG.pending) : null;
  const dep = ticket ? (toDate(ticket.departureAt) ?? toDate(ticket.departureDate)) : null;

  // v2 structured payload — understood by /api/agency/validate-ticket
  const qrPayload = ticket ? JSON.stringify({
    v: 2,
    type: 'eatalyft-bus-ticket',
    bookingId: ticket.id,
    ticketCode: ticket.ticketCode || '',
    agencyId: ticket.agencyId || '',
    stationId: ticket.stationId || '',
    tripId: ticket.tripId || '',
    seat: ticket.seatNumber || '',
    pax: ticket.customerName || '',
    from: ticket.from || '',
    to: ticket.to || '',
    dep: dep ? dep.toISOString() : '',
  }) : '';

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

        {ticket && !loading && cfg && (
          <>
            {/* Status banner */}
            <div className={cn('rounded-2xl border p-4 flex items-center gap-3', cfg.color)}>
              <cfg.icon className="size-5 flex-shrink-0" />
              <div>
                <p className="font-semibold text-sm">{ticket.checkedIn ? 'Already Boarded' : cfg.label}</p>
                <p className="text-xs opacity-80">
                  {ticket.checkedIn
                    ? 'This ticket has already been used'
                    : ticket.status === 'cancelled'
                      ? 'This booking has been cancelled'
                      : (ticket.paymentStatus === 'paid')
                        ? 'Show QR code at boarding'
                        : 'Payment pending confirmation'}
                </p>
              </div>
            </div>

            {/* Ticket card */}
            <div id="ticket-card" className="rounded-2xl overflow-hidden border border-border bg-card shadow-md">
              <div className="bg-primary p-4 text-white">
                <div className="flex items-center gap-2 mb-2">
                  <Bus className="size-4" />
                  <span className="font-bold text-sm">{ticket.agencyName || 'EataLyft'}</span>
                  <Badge className="ml-auto bg-white/20 text-white border-white/30 text-xs">
                    {(ticket.status ?? '').toUpperCase()}
                  </Badge>
                </div>
                <p className="font-mono text-lg font-bold tracking-widest">{ticket.ticketCode ?? ''}</p>
                <p className="text-white/80 text-xs">{ticket.busNumber ?? ''}</p>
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
                      <p className="font-bold">{(ticket.from ?? '').substring(0, 3).toUpperCase()}</p>
                    </div>
                    <div className="flex-1 flex items-center">
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                      <ArrowRight className="size-3 text-muted-foreground mx-1" />
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                    </div>
                    <div className="text-center">
                      <p className="font-bold">{(ticket.to ?? '').substring(0, 3).toUpperCase()}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-muted-foreground">
                    {dep && <p className="flex items-center gap-1.5"><Calendar className="size-3" />{format(dep, 'EEE, MMM d yyyy · HH:mm')}</p>}
                    <p className="flex items-center gap-1.5"><User className="size-3" />{ticket.customerName ?? ''}</p>
                    {ticket.customerPhone && <p className="flex items-center gap-1.5"><Phone className="size-3" />{ticket.customerPhone}</p>}
                    <p className="flex items-center gap-1.5"><Bus className="size-3" />{ticket.busNumber ?? '—'}</p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Seat</p>
                    <Badge variant="secondary" className="font-mono text-sm">{ticket.seatNumber ?? '—'}</Badge>
                  </div>

                  {/* Fare snapshot */}
                  <div className="space-y-1 pt-2 border-t border-border text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fare</span>
                      <span className="font-semibold">{formatXAF(ticket.basePrice ?? ticket.price ?? 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Platform fee</span>
                      <span className="font-semibold">{formatXAF(ticket.bookingFee ?? 0)}</span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-border/40">
                      <div className="text-muted-foreground">
                        <p className="capitalize">
                          {(ticket.paymentMethod ?? '').replace('momopay', 'MoMo Pay')}
                        </p>
                        <span className={cn('px-1.5 py-0.5 rounded text-[10px] font-semibold', PAYMENT_STATUS_COLORS[ticket.paymentStatus ?? 'pending'] ?? '')}>
                          {(ticket.paymentStatus ?? '').toUpperCase()}
                        </span>
                      </div>
                      <p className="font-bold text-primary">{formatXAF(ticket.totalCharge ?? ticket.price ?? 0)}</p>
                    </div>
                  </div>
                </div>

                <div className="col-span-2 flex flex-col items-center justify-center gap-2">
                  <Suspense fallback={<div className="size-24 bg-muted rounded animate-pulse" />}>
                    <div className={cn('p-2 bg-white rounded-xl border border-border', ticket.checkedIn && 'opacity-40')}>
                      <QRCode value={qrPayload} size={104} level="M" />
                    </div>
                  </Suspense>
                  <p className="text-[10px] text-muted-foreground text-center">
                    {ticket.checkedIn ? 'Already used' : 'Scan at boarding'}
                  </p>
                </div>
              </div>

              <div className="bg-muted/50 px-4 py-2">
                <p className="font-mono text-xs text-center text-muted-foreground tracking-wider">{ticket.ticketCode ?? ''}</p>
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
          </>
        )}
      </div>
    </div>
  );
}
