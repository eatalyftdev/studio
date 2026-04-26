'use client';

/**
 * Recommended For You — surfaces real Firestore content.
 * Pulls highly-rated/recent items from `restaurants` and `vendors` collections.
 * Falls back gracefully when collections are empty.
 */

import Link from 'next/link';
import Image from 'next/image';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Heart, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

type Recommendation = {
  id: string;
  name?: string;
  title?: string;
  imageUrl?: string;
  photoUrl?: string;
  category?: string;
  subtitle?: string;
  cuisine?: string;
  rating?: number;
  href?: string;
};

export function RecommendedForYou() {
  const firestore = useFirestore();

  // Source from `vendors` collection (publicly readable, managed by admin panel).
  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'), limit(12));
  }, [firestore]);

  const { data: vendors, isLoading } = useCollection<Recommendation & { businessName?: string; logoUrl?: string; coverUrl?: string; isApproved?: boolean }>(vendorsQuery);

  const items: (Recommendation & { href: string; subtitle: string })[] = (vendors || [])
    .filter(v => v.id !== '_init' && v.isApproved !== false)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 3)
    .map(v => ({
      id: v.id,
      name: v.name || v.businessName || v.title,
      imageUrl: v.imageUrl || v.coverUrl || v.photoUrl || v.logoUrl,
      href: `/food/${v.id}`,
      subtitle: v.cuisine || v.category || v.subtitle || 'Top rated',
    }));

  if (isLoading) {
    return (
      <section className="space-y-4">
        <div className="h-5 w-40 bg-secondary rounded-full animate-pulse" />
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-secondary animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between px-1">
        <h3 className="font-black text-base uppercase tracking-tighter">Recommended for you</h3>
        <Link href="/food" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1 group">
          See all <ArrowRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {items.map(item => (
          <RecommendationCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

function RecommendationCard({ item }: { item: Recommendation & { href: string; subtitle: string } }) {
  const [liked, setLiked] = useState(false);
  const img = item.imageUrl || item.photoUrl;

  return (
    <Link
      href={item.href}
      className="group relative flex flex-col rounded-2xl overflow-hidden bg-card border border-border/50 shadow-sm hover:shadow-lg active:scale-[0.97] transition-all duration-300"
    >
      <div className="relative aspect-[4/3] bg-secondary overflow-hidden">
        {img ? (
          <Image src={img} alt={item.name || ''} fill className="object-cover group-hover:scale-105 transition-transform duration-700" sizes="(max-width: 768px) 33vw, 200px" />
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
      </div>
      <div className="p-2.5">
        <p className="text-foreground text-xs font-black tracking-tight leading-tight truncate">{item.name || item.title || 'Item'}</p>
        <p className="text-muted-foreground text-[9px] font-bold uppercase tracking-widest mt-0.5 truncate">{item.subtitle}</p>
      </div>
    </Link>
  );
}
