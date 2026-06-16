'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search, Store, ShoppingBag, Star, MapPin, ChevronRight, Sparkles, Plus } from 'lucide-react';
import BottomNav from '@/components/bottom-nav';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';

const CATEGORIES = ['All', 'Fashion', 'Electronics', 'Grocery', 'Pharmacy', 'Beauty', 'Home Decor', 'Books'];

type Shop = {
  id: string;
  shopName?: string;
  name?: string;
  shop_type?: string;
  shopType?: string;
  address?: string;
  city?: string;
  logoUrl?: string;
  bannerUrl?: string;
  photoUrl?: string;
  rating?: number;
  isVerified?: boolean;
  status?: string;
};

function ShopCard({ shop }: { shop: Shop }) {
  const name = shop.shopName || shop.name || 'Shop';
  const type = shop.shop_type || shop.shopType || 'General';
  const logo = shop.logoUrl || shop.photoUrl;
  const banner = shop.bannerUrl;

  return (
    <Link href={`/shop/${shop.id}`} className="block group">
      <div className="bg-white rounded-3xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 border border-gray-100 active:scale-[0.98]">
        <div className="relative h-28 bg-gradient-to-br from-primary/10 to-primary/5 overflow-hidden">
          {banner && banner.startsWith('http') ? (
            <Image src={banner} alt={name} fill className="object-cover" unoptimized />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <Store size={36} className="text-primary/20" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
          {shop.isVerified && (
            <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-1 flex items-center gap-1">
              <Sparkles size={9} className="text-primary" />
              <span className="text-[9px] font-black text-primary uppercase tracking-widest">Verified</span>
            </div>
          )}
        </div>
        <div className="p-4 flex items-center gap-3 -mt-5 relative">
          <div className="size-12 rounded-xl border-4 border-white shadow-md overflow-hidden bg-white flex-shrink-0">
            {logo && logo.startsWith('http') ? (
              <Image src={logo} alt={name} width={48} height={48} className="object-cover w-full h-full" unoptimized />
            ) : (
              <div className="w-full h-full bg-primary/10 flex items-center justify-center">
                <Store size={18} className="text-primary" />
              </div>
            )}
          </div>
          <div className="flex-1 mt-4 min-w-0">
            <h3 className="font-black text-sm text-foreground truncate">{name}</h3>
            <div className="flex items-center gap-2 mt-0.5">
              <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest px-2 py-0 rounded-full h-5">
                {type}
              </Badge>
              {shop.rating && (
                <div className="flex items-center gap-1">
                  <Star size={10} className="fill-amber-400 text-amber-400" />
                  <span className="text-[10px] font-bold text-muted-foreground">{shop.rating.toFixed(1)}</span>
                </div>
              )}
            </div>
            {shop.city && (
              <div className="flex items-center gap-1 mt-0.5">
                <MapPin size={9} className="text-muted-foreground flex-shrink-0" />
                <span className="text-[9px] text-muted-foreground truncate">{shop.city}</span>
              </div>
            )}
          </div>
          <ChevronRight size={16} className="text-muted-foreground mt-4 flex-shrink-0 group-hover:text-primary transition-colors" />
        </div>
      </div>
    </Link>
  );
}

export default function ShopDiscoveryPage() {
  const firestore = useFirestore();
  const [shops, setShops] = useState<Shop[]>([]);
  const [filtered, setFiltered] = useState<Shop[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  useEffect(() => {
    if (!firestore) return;
    (async () => {
      try {
        const q = query(collection(firestore, 'shops'), where('status', '==', 'active'), limit(50));
        const snap = await getDocs(q);
        const data = snap.docs.map(d => ({ id: d.id, ...d.data() })) as Shop[];
        setShops(data);
        setFiltered(data);
      } catch {
        try {
          const snap = await getDocs(query(collection(firestore, 'shops'), limit(50)));
          const data = snap.docs.map(d => ({ id: d.id, ...d.data() })) as Shop[];
          setShops(data);
          setFiltered(data);
        } catch {}
      } finally {
        setLoading(false);
      }
    })();
  }, [firestore]);

  useEffect(() => {
    let result = shops;
    if (activeCategory !== 'All') {
      result = result.filter(s => (s.shop_type || s.shopType || '').toLowerCase().includes(activeCategory.toLowerCase()));
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(s =>
        (s.shopName || s.name || '').toLowerCase().includes(q) ||
        (s.shop_type || s.shopType || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q)
      );
    }
    setFiltered(result);
  }, [search, activeCategory, shops]);

  return (
    <div className="min-h-screen pb-32" style={{ backgroundColor: '#F6F6F8' }}>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xl border-b border-gray-100" style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
        <div className="max-w-xl mx-auto w-full px-5 pt-3 pb-3 flex items-center justify-between">
          <Link href="/user/dashboard" className="size-10 rounded-full bg-gray-100 flex items-center justify-center">
            <ArrowLeft size={18} />
          </Link>
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center">
              <ShoppingBag size={16} className="text-primary" />
            </div>
            <h1 className="text-base font-black tracking-tight">Esse Shop</h1>
          </div>
          <Link href="/shop/signup" className="h-8 px-3 rounded-full bg-primary text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
            <Plus size={12} /> Open
          </Link>
        </div>
        <div className="max-w-xl mx-auto w-full px-5 pb-3">
          <div className="relative">
            <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search shops, products…" className="pl-10 h-11 bg-gray-100 border-none rounded-2xl text-sm" />
          </div>
        </div>
        <div className="max-w-xl mx-auto w-full px-5 pb-4 overflow-x-auto no-scrollbar">
          <div className="flex gap-2">
            {CATEGORIES.map(cat => (
              <button key={cat} onClick={() => setActiveCategory(cat)} className={cn(
                'flex-shrink-0 h-7 px-3.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all',
                activeCategory === cat ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-gray-100 text-gray-500'
              )}>{cat}</button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto w-full px-5 pt-4 space-y-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl overflow-hidden animate-pulse">
              <div className="h-28 bg-gray-100" />
              <div className="p-4 space-y-2"><div className="h-4 bg-gray-100 rounded-full w-2/3" /><div className="h-3 bg-gray-100 rounded-full w-1/3" /></div>
            </div>
          ))
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center gap-4">
            <div className="size-20 rounded-3xl bg-primary/10 flex items-center justify-center"><Store size={36} className="text-primary" /></div>
            <div>
              <h2 className="text-xl font-black tracking-tight">No shops found</h2>
              <p className="text-sm text-muted-foreground mt-1">{search ? `No results for "${search}"` : 'No shops in this category yet.'}</p>
            </div>
            <Link href="/shop/signup" className="h-12 px-8 rounded-2xl bg-primary text-white font-black text-sm flex items-center gap-2">
              <Store size={16} /> Open your shop
            </Link>
          </div>
        ) : (
          <>
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{filtered.length} Shop{filtered.length !== 1 ? 's' : ''}</p>
            {filtered.map(shop => <ShopCard key={shop.id} shop={shop} />)}
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
