'use client';

/**
 * Supermarkets Nearby — proximity-aware list of grocery shops.
 * Reads from the `supermarkets` Firestore collection (admin-managed).
 * Uses haversine distance to filter and sort by closest.
 */

import Link from 'next/link';
import Image from 'next/image';
import { collection, query, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { ArrowRight, MapPin, Store, Clock } from 'lucide-react';
import { useMemo } from 'react';
import { useGeolocation } from '@/hooks/use-geolocation';
import { haversineDistance } from '@/lib/utils';

type Supermarket = {
  id: string;
  name?: string;
  imageUrl?: string;
  photoUrl?: string;
  coverUrl?: string;
  logoUrl?: string;
  category?: string;
  isOpen?: boolean;
  estimatedDeliveryMinutes?: number;
  location?: { latitude: number; longitude: number };
  distance?: number;
};

export function SupermarketsNearby() {
  const firestore = useFirestore();
  const { location } = useGeolocation();

  const supermarketsQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'supermarkets'), limit(40)) : null,
    [firestore],
  );
  const { data: shops, isLoading } = useCollection<Supermarket>(supermarketsQuery);

  const items = useMemo(() => {
    if (!shops) return [];
    let list = shops.filter(s => s.id !== '_init');
    if (location) {
      list = list
        .map(s => s.location?.latitude && s.location?.longitude
          ? { ...s, distance: haversineDistance(location, s.location) }
          : { ...s, distance: Infinity },
        )
        .filter(s => (s.distance ?? Infinity) <= 20)
        .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    }
    return list.slice(0, 6);
  }, [shops, location]);

  if (isLoading || items.length === 0) return null;

  return (
    <section className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between px-1">
        <div>
          <h3 className="font-black text-base tracking-tight">Supermarkets nearby</h3>
          {location && <p className="text-[10px] font-bold text-muted-foreground mt-0.5">Closest to you first</p>}
        </div>
        <Link href="/shop" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1 group">
          See all <ArrowRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-2 snap-x">
        {items.map(s => <SupermarketCard key={s.id} shop={s} />)}
      </div>
    </section>
  );
}

function SupermarketCard({ shop }: { shop: Supermarket }) {
  const img = shop.imageUrl || shop.coverUrl || shop.photoUrl || shop.logoUrl;
  return (
    <Link
      href={`/shop/${shop.id}`}
      className="group flex-shrink-0 w-44 snap-start rounded-2xl bg-card border border-border/50 shadow-sm hover:shadow-lg active:scale-[0.97] transition-all overflow-hidden"
    >
      <div className="relative aspect-[5/3] bg-secondary overflow-hidden">
        {img ? (
          <Image src={img} alt={shop.name || ''} fill sizes="180px" className="object-cover group-hover:scale-105 transition-transform duration-700" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-950/40 dark:to-emerald-900/40 flex items-center justify-center">
            <Store className="size-8 text-emerald-600/60" />
          </div>
        )}
        {shop.distance != null && Number.isFinite(shop.distance) && (
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-black flex items-center gap-0.5">
            <MapPin size={9} /> {shop.distance.toFixed(1)} km
          </span>
        )}
      </div>
      <div className="p-2.5">
        <p className="text-foreground text-xs font-black tracking-tight truncate">{shop.name || 'Supermarket'}</p>
        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold text-muted-foreground">
          {shop.estimatedDeliveryMinutes != null && (
            <span className="flex items-center gap-0.5"><Clock size={9} /> {shop.estimatedDeliveryMinutes} min</span>
          )}
          {shop.isOpen !== false ? (
            <span className="text-emerald-600">· Open</span>
          ) : (
            <span className="text-muted-foreground">· Closed</span>
          )}
        </div>
      </div>
    </Link>
  );
}
