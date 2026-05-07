'use client';

/**
 * EataLyft Horizon — Live Ride Tracker.
 * Real-time card that surfaces an active ride for the user.
 * Queries `rides` where userId == uid AND status in [accepted, arrived, in_progress].
 * Renders a mini-map preview, driver info, ETA. Hides when there is no active ride.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { Car, Phone, MapPin, Bus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

type ActiveRide = {
  id: string;
  status: string;
  serviceType?: 'ride' | 'bus' | 'parcel';
  driverName?: string;
  driverPhotoUrl?: string;
  driverPhone?: string;
  driverRating?: number;
  vehicleModel?: string;
  vehiclePlate?: string;
  etaMinutes?: number;
  distanceKm?: number;
  pickupLat?: number;
  pickupLng?: number;
  dropoffLat?: number;
  dropoffLng?: number;
};

const ACTIVE_STATUSES = ['accepted', 'arrived', 'in_progress', 'on_route'];

export function LiveRideTracker() {
  const { user } = useUser();
  const firestore = useFirestore();

  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, 'rides'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(5),
    );
  }, [firestore, user]);

  const { data: rides, isLoading } = useCollection<ActiveRide>(ridesQuery);

  const active = useMemo(() => rides?.find(r => ACTIVE_STATUSES.includes(r.status)), [rides]);

  if (isLoading || !active) return null;

  const isBus = active.serviceType === 'bus';

  return (
    <section className="rounded-[2.5rem] overflow-hidden bg-card border border-border/50 shadow-sm animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-black text-base uppercase tracking-tighter">Live Ride Tracking</h3>
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[9px] font-black uppercase tracking-widest">
            <span className="size-1.5 rounded-full bg-primary animate-pulse" />
            Live
          </span>
        </div>
        <Link href={`/history/${isBus ? 'bus' : 'ride'}/${active.id}`} className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline">
          View details
        </Link>
      </div>

      {/* Map preview placeholder — animated route */}
      <div className="relative h-32 mx-5 rounded-2xl overflow-hidden bg-gradient-to-br from-blue-50 via-secondary to-blue-100 border border-border/50">
        {/* Animated route line (SVG) */}
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 320 128" preserveAspectRatio="none">
          <defs>
            <linearGradient id="routeGrad" x1="0" x2="1">
              <stop offset="0" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
              <stop offset="0.5" stopColor="hsl(var(--primary))" stopOpacity="1" />
              <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path
            d="M 30 90 Q 100 30 180 70 T 290 35"
            stroke="url(#routeGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            strokeDasharray="6 6"
          >
            <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="1.2s" repeatCount="indefinite" />
          </path>
        </svg>
        {/* Vehicle indicator */}
        <div className="absolute top-1/2 left-[28%] -translate-y-1/2 size-9 rounded-xl bg-white shadow-lg flex items-center justify-center animate-pulse">
          {isBus ? <Bus size={16} className="text-primary" /> : <Car size={16} className="text-primary" />}
        </div>
        {/* Destination pin */}
        <div className="absolute top-[20%] right-[6%] size-7 rounded-full bg-primary shadow-lg flex items-center justify-center">
          <MapPin size={12} className="text-white" />
        </div>
      </div>

      {/* Driver info row */}
      <div className="p-5 flex items-center gap-3">
        <Avatar className="size-12 border-2 border-primary/20">
          <AvatarImage src={active.driverPhotoUrl} />
          <AvatarFallback className="bg-secondary text-foreground font-black text-sm">
            {(active.driverName || '?').slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-70">Driver</p>
          <p className="text-sm font-black uppercase tracking-tighter truncate">
            {active.driverName || 'Pilot Assigned'}
            {active.driverRating != null && (
              <span className="text-amber-500 ml-1.5 text-xs">★ {active.driverRating.toFixed(1)}</span>
            )}
          </p>
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">
            {active.vehicleModel || 'Vehicle'} {active.vehiclePlate ? `· ${active.vehiclePlate}` : ''}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          {active.etaMinutes != null && (
            <span className="text-foreground text-base font-black tracking-tighter leading-none">{active.etaMinutes} min</span>
          )}
          {active.distanceKm != null && (
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{active.distanceKm.toFixed(1)} km away</span>
          )}
        </div>

        {active.driverPhone && (
          <a
            href={`tel:${active.driverPhone}`}
            className="ml-2 size-11 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/30 active:scale-95 transition-all shrink-0"
          >
            <Phone size={18} />
          </a>
        )}
      </div>
    </section>
  );
}
