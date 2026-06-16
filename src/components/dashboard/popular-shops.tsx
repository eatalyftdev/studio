'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { collection, query, where, getDocs, limit, orderBy } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Store, ChevronRight, Sparkles } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

type Shop = {
  id: string;
  shopName?: string;
  name?: string;
  shop_type?: string;
  logoUrl?: string;
  rating?: number;
  isVerified?: boolean;
};

function ShopPill({ shop }: { shop: Shop }) {
  const name = shop.shopName || shop.name || 'Shop';
  const type = shop.shop_type || 'Shop';
  const logo = shop.logoUrl;
  const hasLogo = logo && logo.startsWith('http');

  return (
    <Link href={`/shop/${shop.id}`} className="flex-shrink-0 flex flex-col items-center gap-2 group active:scale-95 transition-transform">
      <div className="relative size-16 rounded-2xl border border-gray-100 shadow-sm overflow-hidden bg-white group-active:scale-95">
        {hasLogo ? (
          <Image src={logo!} alt={name} fill className="object-cover" unoptimized />
        ) : (
          <div className="w-full h-full bg-primary/10 flex items-center justify-center">
            <Store size={22} className="text-primary" />
          </div>
        )}
        {shop.isVerified && (
          <div className="absolute bottom-0 right-0 size-5 bg-primary rounded-tl-lg flex items-center justify-center">
            <Sparkles size={10} className="text-white" />
          </div>
        )}
      </div>
      <span className="text-[10px] font-black text-center max-w-[64px] truncate text-foreground">{name}</span>
      <span className="text-[9px] text-muted-foreground font-bold truncate max-w-[64px]">{type}</span>
    </Link>
  );
}

export function PopularShops() {
  const firestore = useFirestore();
  const [shops, setShops] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firestore) return;
    (async () => {
      try {
        const q = query(collection(firestore, 'shops'), where('status', '==', 'active'), limit(10));
        const snap = await getDocs(q);
        setShops(snap.docs.map(d => ({ id: d.id, ...d.data() })) as Shop[]);
      } catch {
        try {
          const snap = await getDocs(query(collection(firestore, 'shops'), limit(10)));
          setShops(snap.docs.map(d => ({ id: d.id, ...d.data() })) as Shop[]);
        } catch {}
      } finally {
        setLoading(false);
      }
    })();
  }, [firestore]);

  if (!loading && shops.length === 0) return null;

  return (
    <div className="px-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black tracking-tight">Esse Shop</h2>
        <Link href="/shop" className="flex items-center gap-1 text-[10px] font-black text-primary uppercase tracking-widest">
          See All <ChevronRight size={12} />
        </Link>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex-shrink-0 flex flex-col items-center gap-2">
              <div className="size-16 rounded-2xl bg-gray-100 animate-pulse" />
              <div className="h-3 w-12 bg-gray-100 rounded-full animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
          {shops.map(shop => <ShopPill key={shop.id} shop={shop} />)}
          <Link href="/shop" className="flex-shrink-0 flex flex-col items-center gap-2 group">
            <div className="size-16 rounded-2xl border-2 border-dashed border-primary/30 flex items-center justify-center bg-primary/5 group-hover:bg-primary/10 transition-colors">
              <ChevronRight size={20} className="text-primary" />
            </div>
            <span className="text-[10px] font-black text-primary">More</span>
          </Link>
        </div>
      )}
    </div>
  );
}
