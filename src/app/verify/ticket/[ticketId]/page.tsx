'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Bus, CheckCircle2, XCircle, Clock, ArrowRight, MapPin,
  Calendar, User, Phone, Ticket, Shield, Loader2, AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';

type BusTicket = {
  id: string;
  tripId: string;
  agencyId: string;
  userId: string;
  customerName: string;
  customerPhone?: string;
  from: string;
  to: string;
  seatNumber: string;
  price: number;
  status: 'booked' | 'used' | 'cancelled' | 'expired';
  paymentStatus?: string;
  paymentMethod?: string;
  checkedIn: boolean;
  checkedInAt?: any;
  checkedInBy?: string;
  ticketCode?: string;
  departureAt?: any;
  departureDate?: any;
  bookedByRole?: string;
  createdAt?: any;
};

type AgencyTrip = {
  origin: string;
  destination: string;
  departureAt: any;
  status: string;
  agencyId: string;
  busNumber?: string;
  busClass?: string;
  price: number;
};

function toDate(val: any): Date {
  if (!val) return new Date();
  if (val.toDate) return val.toDate();
  if (val.seconds) return new Date(val.seconds * 1000);
  return new Date(val);
}

const STATUS: Record<string, { label: string; cls: string; icon: React.ElementType; border: string }> = {
  booked: {
    label: 'Valid Ticket',
    cls: 'text-green-600',
    border: 'border-green-500/30',
    icon: CheckCircle2,
  },
  used: {
    label: 'Already Used',
    cls: 'text-blue-600',
    border: 'border-blue-500/30',
    icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'text-red-600',
    border: 'border-red-500/30',
    icon: XCircle,
  },
  expired: {
    label: 'Expired',
    cls: 'text-muted-foreground',
    border: 'border-border',
    icon: Clock,
  },
};

export default function TicketVerifyPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const db = useFirestore();

  const [ticket, setTicket] = useState<BusTicket | null>(null);
  const [trip, setTrip] = useState<AgencyTrip | null>(null);
  const [agencyName, setAgencyName] = useState('');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Live subscription to ticket
  useEffect(() => {
    if (!db || !ticketId) return;
    const ref = doc(db, 'bus', ticketId);
    const unsub = onSnapshot(ref, async (snap) => {
      if (!snap.exists()) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const data = { ...(snap.data() as Omit<BusTicket, 'id'>), id: snap.id };
      setTicket(data);
      setLoading(false);

      // Fetch trip info
      if (data.tripId) {
        try {
          const tripSnap = await getDoc(doc(db, 'trips', data.tripId));
          if (tripSnap.exists()) setTrip(tripSnap.data() as AgencyTrip);
        } catch { /* ignore */ }
      }

      // Fetch agency name
      if (data.agencyId) {
        try {
          const agSnap = await getDoc(doc(db, 'agencies', data.agencyId));
          if (agSnap.exists()) setAgencyName(agSnap.data()?.name ?? data.agencyId);
        } catch { /* ignore */ }
      }
    }, () => { setNotFound(true); setLoading(false); });
    return () => unsub();
  }, [db, ticketId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Verifying ticket…</p>
        </div>
      </div>
    );
  }

  if (notFound || !ticket) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-8 text-center bg-background font-display">
        <div className="size-20 rounded-[2rem] bg-destructive/10 flex items-center justify-center">
          <AlertCircle className="size-10 text-destructive" />
        </div>
        <div>
          <p className="font-black text-2xl uppercase tracking-tighter text-destructive">Ticket Not Found</p>
          <p className="text-sm text-muted-foreground mt-2">This QR code does not match any ticket in our system.</p>
        </div>
        <Link href="/">
          <Button variant="outline" className="rounded-2xl font-black uppercase tracking-widest">Go to EataLyft</Button>
        </Link>
      </div>
    );
  }

  const status = ticket.status ?? 'booked';
  const cfg = STATUS[status] ?? STATUS.booked;
  const StatusIcon = cfg.icon;
  const departureDate = toDate(ticket.departureAt ?? ticket.departureDate ?? trip?.departureAt);
  const origin = ticket.from || trip?.origin || '';
  const destination = ticket.to || trip?.destination || '';

  const isValid = status === 'booked';

  return (
    <div className="min-h-screen bg-background font-display">
      {/* Status banner */}
      <div className={cn(
        'w-full py-6 flex flex-col items-center gap-2',
        isValid ? 'bg-green-500/10' : status === 'used' ? 'bg-blue-500/10' : 'bg-destructive/10'
      )}>
        <StatusIcon className={cn('size-10', cfg.cls)} />
        <p className={cn('font-black text-xl uppercase tracking-tighter', cfg.cls)}>{cfg.label}</p>
        {ticket.checkedIn && (
          <Badge className="bg-green-500/20 text-green-700 border-green-500/30 text-[10px] font-black uppercase">
            Checked In {ticket.checkedInAt ? `· ${format(toDate(ticket.checkedInAt), 'MMM d, HH:mm')}` : ''}
          </Badge>
        )}
      </div>

      <div className="max-w-md mx-auto px-4 py-6 space-y-4">
        {/* Main ticket card */}
        <div className={cn('rounded-3xl border-2 bg-card overflow-hidden shadow-lg', cfg.border)}>
          {/* Header */}
          <div className="bg-foreground px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bus className="size-5 text-background" />
              <span className="font-black text-background text-sm uppercase tracking-widest">EataLyft Bus</span>
            </div>
            {ticket.ticketCode && (
              <span className="font-mono font-black text-background/80 text-sm tracking-widest">{ticket.ticketCode}</span>
            )}
          </div>

          {/* Route */}
          <div className="px-6 py-5">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <p className="font-black text-3xl tracking-tighter leading-none">{origin.substring(0, 3).toUpperCase()}</p>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">{origin}</p>
              </div>
              <div className="flex items-center gap-1">
                <div className="h-px w-10 border-t-2 border-dashed border-muted" />
                <ArrowRight className="size-4 text-muted-foreground" />
              </div>
              <div className="flex-1 text-right">
                <p className="font-black text-3xl tracking-tighter leading-none">{destination.substring(0, 3).toUpperCase()}</p>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">{destination}</p>
              </div>
            </div>

            {/* Details grid */}
            <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-border/50">
              <div>
                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Date</p>
                <p className="font-black text-sm mt-0.5">{format(departureDate, 'MMM d, yy')}</p>
              </div>
              <div>
                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Time</p>
                <p className="font-black text-sm mt-0.5">{format(departureDate, 'HH:mm')}</p>
              </div>
              <div>
                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Seat</p>
                <p className="font-black text-sm mt-0.5">{ticket.seatNumber}</p>
              </div>
            </div>

            {/* Passenger info */}
            <div className="mt-4 pt-4 border-t border-border/50 space-y-2">
              <div className="flex items-center gap-2">
                <User className="size-3.5 text-muted-foreground" />
                <p className="font-bold text-sm">{ticket.customerName}</p>
              </div>
              {ticket.customerPhone && (
                <div className="flex items-center gap-2">
                  <Phone className="size-3.5 text-muted-foreground" />
                  <p className="font-bold text-sm text-muted-foreground">{ticket.customerPhone}</p>
                </div>
              )}
              {agencyName && (
                <div className="flex items-center gap-2">
                  <Bus className="size-3.5 text-muted-foreground" />
                  <p className="font-bold text-sm text-muted-foreground">{agencyName}{trip?.busNumber ? ` · ${trip.busNumber}` : ''}</p>
                </div>
              )}
            </div>

            {/* Ticket ID */}
            <div className="mt-4 pt-4 border-t border-dashed border-border/50">
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Ticket ID</p>
              <p className="font-mono text-xs text-muted-foreground mt-0.5 break-all">{ticket.id}</p>
            </div>
          </div>
        </div>

        {/* Payment info */}
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-3">Payment Details</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Amount</p>
              <p className="font-black text-base text-primary mt-0.5">₣{(ticket.price ?? 0).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Method</p>
              <p className="font-black text-sm mt-0.5 capitalize">{ticket.paymentMethod ?? '—'}</p>
            </div>
            <div>
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Payment</p>
              <Badge variant="outline" className={cn(
                'text-[9px] font-black mt-0.5',
                ticket.paymentStatus === 'paid'
                  ? 'text-green-600 border-green-500/30 bg-green-500/10'
                  : 'text-amber-600 border-amber-500/30 bg-amber-500/10'
              )}>
                {ticket.paymentStatus ?? 'Pending'}
              </Badge>
            </div>
            <div>
              <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Booked Via</p>
              <p className="font-bold text-xs mt-0.5 capitalize text-muted-foreground">
                {ticket.bookedByRole === 'sub_agent' ? 'Station Agent' : ticket.bookedByRole === 'agency_manager' ? 'Manager' : 'Customer App'}
              </p>
            </div>
          </div>
        </div>

        {/* Verification seal */}
        <div className="flex items-center justify-center gap-2 py-3">
          <Shield className="size-4 text-muted-foreground" />
          <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">
            Verified by EataLyft · Real-time data
          </p>
        </div>
      </div>
    </div>
  );
}
