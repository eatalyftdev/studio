'use client';

/**
 * Dashboard Bottom Section — Track Parcel card + Popular Bus Routes card.
 * Rendered side-by-side on mobile. Track Parcel only shows if user has an active parcel.
 */

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { Bus, Clock, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ActiveParcel {
  trackingCode: string;
  status: string;
  etaMinutes?: number;
}

interface BusRoute {
  id: string;
  origin: string;
  destination: string;
  durationMinutes?: number;
  priceXaf?: number;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  picked_up:         { label: 'Picked Up',       color: 'text-blue-500' },
  in_transit:        { label: 'In Transit',       color: 'text-orange-500' },
  out_for_delivery:  { label: 'Out for Delivery', color: 'text-[#1FAE5C]' },
};

function formatDuration(mins?: number) {
  if (!mins) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m > 0 ? m + 'm' : ''}`.trim() : `${m}m`;
}

export function BottomSection() {
  const { user } = useUser();
  const firestore = useFirestore();
  const [parcel, setParcel] = useState<ActiveParcel | null | undefined>(undefined);
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);

  // Fetch active parcel
  useEffect(() => {
    if (!user || !firestore) { setParcel(null); return; }
    getDocs(query(
      collection(firestore, 'parcels'),
      where('senderId', '==', user.uid),
      where('status', 'in', ['picked_up', 'in_transit', 'out_for_delivery']),
      orderBy('createdAt', 'desc'),
      limit(1),
    )).then(snap => {
      if (snap.empty) { setParcel(null); return; }
      const d = snap.docs[0].data();
      setParcel({
        trackingCode: d.trackingCode || d.id?.slice(-8).toUpperCase() || 'EA000000',
        status:       d.status || 'in_transit',
        etaMinutes:   d.etaMinutes,
      });
    }).catch(() => setParcel(null));
  }, [user, firestore]);

  // Fetch popular routes
  useEffect(() => {
    if (!firestore) { setLoadingRoutes(false); return; }
    getDocs(query(
      collection(firestore, 'bus_routes'),
      orderBy('bookingCount', 'desc'),
      limit(3),
    )).then(snap => {
      setRoutes(snap.docs.map(d => ({
        id:              d.id,
        origin:          d.data().origin      || 'Bamenda',
        destination:     d.data().destination || 'Douala',
        durationMinutes: d.data().durationMinutes || d.data().duration_minutes,
        priceXaf:        d.data().priceXaf    || d.data().price_xaf || d.data().fare,
      })));
    }).catch(() => {
      // Fallback popular routes (static seed)
      setRoutes([
        { id: '1', origin: 'Bamenda',  destination: 'Douala',   durationMinutes: 450, priceXaf: 6500 },
        { id: '2', origin: 'Bamenda',  destination: 'Yaoundé',  durationMinutes: 390, priceXaf: 5500 },
        { id: '3', origin: 'Douala',   destination: 'Bafoussam', durationMinutes: 180, priceXaf: 3000 },
      ]);
    }).finally(() => setLoadingRoutes(false));
  }, [firestore]);

  const hasParcel = parcel !== null && parcel !== undefined;
  const statusInfo = parcel ? (STATUS_LABELS[parcel.status] || { label: parcel.status, color: 'text-gray-500' }) : null;

  return (
    <div className="px-4">
      <div className={cn('grid gap-2', hasParcel ? 'grid-cols-2' : 'grid-cols-1')}>
        {/* Track Your Parcel — only if active */}
        {hasParcel && parcel && statusInfo && (
          <Link
            href={`/parcel`}
            className="bg-white rounded-2xl border border-gray-100 p-3 shadow-sm flex flex-col gap-2 active:scale-[0.98] transition-transform overflow-hidden relative"
          >
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Track Your Parcel</p>
            <p className="text-[12px] font-black text-gray-900">{parcel.trackingCode}</p>
            <p className={cn('text-[11px] font-black', statusInfo.color)}>{statusInfo.label}</p>
            {parcel.etaMinutes != null && (
              <p className="text-[9px] font-bold text-gray-500">
                Arriving in {parcel.etaMinutes} min{parcel.etaMinutes !== 1 ? 's' : ''}
              </p>
            )}
            {/* Delivery illustration */}
            <div className="mt-1 relative h-14">
              <Image
                src="https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?auto=format&fit=crop&w=300&q=70"
                alt="Delivery"
                fill
                className="object-cover object-center rounded-xl opacity-80"
                sizes="150px"
              />
              {/* Dotted route line overlay */}
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 120 56" fill="none">
                <circle cx="20" cy="40" r="4" fill="#E31E24" />
                <circle cx="100" cy="16" r="4" fill="#1FAE5C" />
                <path d="M20,40 C60,40 60,16 100,16" stroke="white" strokeWidth="1.5" strokeDasharray="4 3" />
              </svg>
            </div>
          </Link>
        )}

        {/* Popular Bus Routes */}
        <div className={cn('bg-white rounded-2xl border border-gray-100 p-3 shadow-sm', !hasParcel && 'w-full')}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[11px] font-black text-gray-900 uppercase tracking-tight">Popular Bus Routes</p>
            <Link href="/bus" className="text-[9px] font-black text-[#E31E24] uppercase tracking-widest">View All</Link>
          </div>

          {loadingRoutes ? (
            <div className="space-y-2">
              {[1, 2].map(i => <div key={i} className="h-8 rounded-xl bg-gray-100 animate-pulse" />)}
            </div>
          ) : routes.length === 0 ? (
            <p className="text-[10px] text-gray-400 py-2">No routes available</p>
          ) : (
            <div className="space-y-1.5">
              {routes.slice(0, hasParcel ? 3 : 5).map(r => (
                <Link key={r.id} href={`/bus`}
                  className="flex items-center gap-2 py-1.5 border-b border-gray-50 last:border-0 active:opacity-70">
                  <div className="size-6 rounded-lg bg-[#E31E24]/10 flex items-center justify-center shrink-0">
                    <Bus size={11} className="text-[#E31E24]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-black text-gray-900 truncate">
                      {r.origin} → {r.destination}
                    </p>
                    {r.durationMinutes && (
                      <p className="text-[8px] text-gray-400 flex items-center gap-0.5">
                        <Clock size={7} /> {formatDuration(r.durationMinutes)}
                      </p>
                    )}
                  </div>
                  {r.priceXaf && (
                    <span className="text-[9px] font-black text-gray-900 shrink-0">
                      XAF {r.priceXaf.toLocaleString()}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
