'use client';

/**
 * Recommended For You — proximity-aware restaurants near the user.
 * Pulls vendors with location data, computes haversine distance to the
 * current geolocation, and surfaces the closest ones first.
 */

import Link from 'next/link';
import Image from 'next/image';
import { collection, query, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { Heart, ArrowRight, MapPin, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useGeolocation } from '@/hooks/use-geolocation';
import { haversineDistance, cn } from '@/lib/utils';
import { doc } from 'firebase/firestore';

type Vendor = {
  id: string;
  name?: string;
  businessName?: string;
  imageUrl?: string;
  photoUrl?: string;
  coverUrl?: string;
  logoUrl?: string;
  cuisine?: string[] | string;
  category?: string;
  rating?: number;
  isApproved?: boolean;
  location?: { latitude: number; longitude: number };
  distance?: number;
};

export function RecommendedForYou() {
  const firestore = useFirestore();
  const { location } = useGeolocation();

  const vendorsQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'vendors'), limit(40)) : null,
    [firestore],
  );
  const parcelCfgRef = useMemoFirebase(
    () => firestore ? doc(firestore, 'system/settings/parcels', 'config') : null,
    [firestore],
  );

  const { data: vendors, isLoading } = useCollection<Vendor>(vendorsQuery);
  const { data: parcelCfg } = useDoc<any>(parcelCfgRef);
  const radiusKm = parcelCfg?.foodDeliveryRadiusKm || 20;

  const items = useMemo(() => {
    if (!vendors) return [];
    let list = vendors.filter(v => v.id !== '_init' && v.isApproved !== false);

    if (location) {
      list = list
        .map(v => v.location?.latitude && v.location?.longitude
          ? { ...v, distance: haversineDistance(location, v.location) }
          : { ...v, distance: Infinity },
        )
        .filter(v => (v.distance ?? Infinity) <= radiusKm)
        .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    } else {
      list = list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }

    return list.slice(0, 3).map(v => ({
      id: v.id,
      name: v.name || v.businessName || 'Restaurant',
      imageUrl: v.imageUrl || v.coverUrl || v.photoUrl || v.logoUrl,
      subtitle: Array.isArray(v.cuisine) ? v.cuisine.join(' · ') : (v.cuisine || v.category || 'Top rated'),
      rating: v.rating,
      distance: v.distance,
      href: `/food/${v.id}`,
    }));
  }, [vendors, location, radiusKm]);

  if (isLoading) {
    return (
      <section className="space-y-4">
        <div className="h-5 w-40 bg-secondary rounded-full animate-pulse" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map(i => <div key={i} className="aspect-[3/4] rounded-2xl bg-secondary animate-pulse" />)}
        </div>
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between px-1">
        <div>
          <h3 className="font-black text-base tracking-tight">Restaurants near you</h3>
          {location && <p className="text-[10px] font-bold text-muted-foreground mt-0.5">Within {radiusKm} km</p>}
        </div>
        <Link href="/food" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1 group">
          See all <ArrowRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {items.map(item => <RecommendationCard key={item.id} item={item} />)}
      </div>
    </section>
  );
}

function RecommendationCard({ item }: {
  item: { id: string; name: string; imageUrl?: string; subtitle: string; rating?: number; distance?: number; href: string };
}) {
  const [liked, setLiked] = useState(false);
  return (
    <Link href={item.href} className="group relative flex flex-col rounded-2xl overflow-hidden bg-card border border-border/50 shadow-sm hover:shadow-lg active:scale-[0.97] transition-all duration-300">
      <div className="relative aspect-[4/3] bg-secondary overflow-hidden">
        {item.imageUrl ? (
          <Image src={item.imageUrl} alt={item.name} fill className="object-cover group-hover:scale-105 transition-transform duration-700" sizes="(max-width: 768px) 33vw, 200px" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-secondary to-muted flex items-center justify-center">
            <span className="text-3xl opacity-30">🍽️</span>
          </div>
        )}
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); setLiked(v => !v); }}
          className="absolute top-2 right-2 size-7 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow-sm active:scale-90 transition-all"
        >
          <Heart size={13} className={cn('transition-colors', liked ? 'fill-primary text-primary' : 'text-muted-foreground')} />
        </button>
        {item.distance != null && Number.isFinite(item.distance) && (
          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-black flex items-center gap-0.5">
            <MapPin size={9} /> {item.distance.toFixed(1)} km
          </span>
        )}
      </div>
      <div className="p-2.5">
        <p className="text-foreground text-xs font-black tracking-tight leading-tight truncate">{item.name}</p>
        <div className="flex items-center justify-between gap-1 mt-0.5">
          <p className="text-muted-foreground text-[9px] font-bold uppercase tracking-widest truncate">{item.subtitle}</p>
          {item.rating != null && (
            <span className="flex items-center gap-0.5 text-[9px] font-black text-amber-600 shrink-0">
              <Star size={9} className="fill-amber-500 text-amber-500" /> {item.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
