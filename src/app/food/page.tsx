'use client';

/**
 * EataLyft Horizon — Eatz Food Discovery (mobile-first redesign).
 *
 * Maintains real proximity-based search using haversine distance and the
 * `system/settings/parcels` deliveryRadiusKm config. Search bar accepts a
 * `?q=` URL parameter so it can be deep-linked from the homepage.
 */

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useUser, useCollection, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, limit, doc, orderBy } from 'firebase/firestore';
import Image from 'next/image';
import {
  Star,
  ShoppingBag,
  Search,
  X,
  ChevronDown,
  SlidersHorizontal,
  UtensilsCrossed,
  Plus,
  MapPin,
  Bike,
  Clock,
  Grid3X3,
  ArrowLeft,
} from 'lucide-react';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { haversineDistance, cn } from '@/lib/utils';
import { useCart } from '@/context/cart-context';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import BottomNav from '@/components/bottom-nav';


type Restaurant = {
  id: string;
  name: string;
  rating?: number;
  discount?: string;
  address?: string;
  slogan?: string;
  location?: { latitude: number; longitude: number };
  distance?: number;
  photoUrl?: string;
  coverUrl?: string;
  status?: string;
  cuisine?: string[];
  estimatedPrepTime?: number;
  freeDelivery?: boolean;
};

type MenuItem = {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
  category: string;
  vendorId: string;
  vendorName?: string;
  rating?: number;
  prepMinutes?: number;
};

type FoodCategory = {
  id: string;
  name: string;
  icon?: string;       // emoji or Supabase image path
  sortOrder?: number;
  isActive?: boolean;
};

const ALL_CAT = { id: 'All', name: 'All', icon: '🛒' };
const POPULAR_CAT = { id: '__popular__', name: 'Popular', icon: '🔥' };

function FoodHubContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const { cartCount } = useCart();

  const [address, setAddress] = useState('Locating...');
  const [searchQuery, setSearchQuery] = useState(searchParams?.get('q') || '');
  const [activeCategory, setActiveCategory] = useState('All');

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login');
  }, [isUserLoading, user, router]);

  // Reverse-geocode delivery address.
  useEffect(() => {
    if (location && (window as any).google) {
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode(
        { location: { lat: location.latitude, lng: location.longitude } },
        (results: any, status: any) => {
          if (status === 'OK' && results?.[0]) {
            const c = results[0].address_components.find((a: any) =>
              a.types.includes('sublocality') || a.types.includes('locality') || a.types.includes('neighborhood'),
            );
            setAddress(c?.long_name || results[0].formatted_address.split(',')[0]);
          } else {
            setAddress('Cameroon');
          }
        },
      );
    }
  }, [location]);

  // Real-time data
  const vendorsQuery   = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors')) : null, [firestore]);
  const menuQuery      = useMemoFirebase(() => firestore ? query(collection(firestore, 'menu'), limit(48)) : null, [firestore]);
  const parcelCfgRef   = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/parcels', 'config') : null, [firestore]);
  const categoriesQ    = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_categories'), orderBy('sortOrder', 'asc')) : null, [firestore]);

  const { data: parcelCfg }   = useDoc<any>(parcelCfgRef);
  const { data: vendors, isLoading: vendorsLoading } = useCollection<Restaurant>(vendorsQuery);
  const { data: menu,    isLoading: menuLoading }    = useCollection<MenuItem>(menuQuery);
  const { data: rawCategories } = useCollection<FoodCategory>(categoriesQ);

  const categories = useMemo(() => {
    const db = (rawCategories || []).filter(c => c.id !== '_init' && c.isActive !== false);
    return [ALL_CAT, POPULAR_CAT, ...db];
  }, [rawCategories]);

  const deliveryFee     = useMemo(() => parcelCfg?.weightTiers?.[0]?.baseFare || 500, [parcelCfg]);
  const deliveryRadiusKm = useMemo(() => parcelCfg?.foodDeliveryRadiusKm || 20, [parcelCfg]);

  /* ----- Proximity filtering (haversine) ----- */
  const restaurantsWithDistance = useMemo(() => {
    if (!vendors) return [] as Restaurant[];
    let list = vendors.filter(r => r.id !== '_init');
    if (location) {
      list = list
        .map(r => r.location?.latitude && r.location?.longitude
          ? { ...r, distance: haversineDistance(location, r.location) }
          : { ...r, distance: Infinity })
        .filter(r => (r.distance ?? Infinity) <= deliveryRadiusKm);
    }
    return list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  }, [vendors, location, deliveryRadiusKm]);

  /* ----- Search match (vendors + menu items) ----- */
  const filteredRestaurants = useMemo(() => {
    let list = [...restaurantsWithDistance];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const matchedVendorIds = new Set(
        (menu || []).filter(m => m.id !== '_init' && (
          m.name?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q)
        )).map(m => m.vendorId),
      );
      list = list.filter(r =>
        r.name?.toLowerCase().includes(q) ||
        r.slogan?.toLowerCase().includes(q) ||
        r.cuisine?.some(c => c.toLowerCase().includes(q)) ||
        matchedVendorIds.has(r.id),
      );
    }
    if (activeCategory === '__popular__')  list = [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (activeCategory !== 'All')     list = list.filter(r => r.cuisine?.some(c => c.toLowerCase().includes(activeCategory.toLowerCase())));
    return list;
  }, [restaurantsWithDistance, searchQuery, activeCategory, menu]);

  // Items used for "Recommended for you" — flatten dishes from nearby vendors.
  const recommendedDishes = useMemo(() => {
    const nearbyIds = new Set(restaurantsWithDistance.map(r => r.id));
    const all = (menu || []).filter(m => m.id !== '_init' && nearbyIds.has(m.vendorId));
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return all.filter(m =>
        m.name?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q),
      ).slice(0, 8);
    }
    return all.slice(0, 5);
  }, [menu, restaurantsWithDistance, searchQuery]);

  if (isUserLoading || vendorsLoading || menuLoading) return <LoadingSpinner />;

  const popularNearby = filteredRestaurants.slice(0, 6);

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      {/* Header */}
      <header
        className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30"
        style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}
      >
        <div className="px-5 pt-3 pb-3 max-w-xl mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <Link href="/user/dashboard" className="flex items-center gap-2 active:scale-95 transition-transform">
              <span className="text-primary text-2xl font-black tracking-tighter">EATZ</span>
              <div className="flex flex-col leading-none">
                <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Delivering to you</span>
                <div className="flex items-center gap-1 text-foreground">
                  <span className="text-xs font-black tracking-tight truncate max-w-[140px]">{address}</span>
                  <ChevronDown size={11} className="text-muted-foreground" />
                </div>
              </div>
            </Link>
            <div className="flex items-center gap-2">
              <Link href="/cart" className="relative size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
                <ShoppingBag size={18} />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[9px] font-black flex items-center justify-center border-2 border-background">
                    {cartCount > 9 ? '9+' : cartCount}
                  </span>
                )}
              </Link>
              <button type="button" className="size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
                <SlidersHorizontal size={16} />
              </button>
            </div>
          </div>

          {/* Search bar — functional */}
          <form
            onSubmit={(e) => { e.preventDefault(); }}
            className="flex items-center gap-2 h-11 px-4 rounded-2xl bg-card border border-border/50 focus-within:border-primary/40 transition-colors"
          >
            <Search size={15} className="text-muted-foreground shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for restaurants or dishes..."
              className="flex-1 bg-transparent border-none outline-none text-sm font-medium text-foreground placeholder:text-muted-foreground/60 min-w-0"
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} className="text-muted-foreground hover:text-foreground">
                <X size={14} />
              </button>
            )}
          </form>
        </div>
      </header>

      <main
        className="max-w-xl mx-auto w-full px-5 pt-4 space-y-6"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0) + 7rem)' }}
      >
        {/* Promo banner */}
        <PromoCard />

        {/* Categories — Firestore-driven */}
        <section className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 shrink-0 active:scale-95 transition-all',
                activeCategory === cat.id ? 'opacity-100' : 'opacity-70 hover:opacity-100',
              )}
            >
              <div className={cn(
                'size-14 rounded-2xl flex items-center justify-center text-2xl border transition-all',
                activeCategory === cat.id
                  ? 'bg-primary text-white border-primary shadow-lg shadow-primary/30'
                  : 'bg-card border-border/50',
              )}>
                {cat.icon?.startsWith('http') || cat.icon?.includes('/') ? (
                  <img src={cat.icon} alt={cat.name} className="size-8 object-contain rounded-lg" />
                ) : (
                  <span>{cat.icon || '🍽️'}</span>
                )}
              </div>
              <span className={cn('text-[10px] font-black tracking-tight', activeCategory === cat.id ? 'text-primary' : 'text-muted-foreground')}>
                {cat.name}
              </span>
            </button>
          ))}
          <button onClick={() => router.push('/services')} className="flex flex-col items-center gap-1.5 shrink-0 active:scale-95 opacity-70 hover:opacity-100 transition-all">
            <div className="size-14 rounded-2xl bg-card border border-border/50 flex items-center justify-center text-muted-foreground">
              <Grid3X3 size={20} />
            </div>
            <span className="text-[10px] font-black tracking-tight text-muted-foreground">More</span>
          </button>
        </section>

        {/* Popular Near You */}
        {popularNearby.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-black text-base tracking-tight">Popular Near You</h3>
              <Link href="/food?q=" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline">See all</Link>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-5 px-5 pb-2 snap-x">
              {popularNearby.map(r => <PopularCard key={r.id} restaurant={r} deliveryFee={deliveryFee} />)}
            </div>
          </section>
        )}

        {/* Recommended for you */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-black text-base tracking-tight">Recommended for you</h3>
            <Link href="/food" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline">See all</Link>
          </div>
          {recommendedDishes.length > 0 ? (
            <div className="space-y-2.5">
              {recommendedDishes.map(item => <DishRow key={item.id} item={item} />)}
            </div>
          ) : filteredRestaurants.length > 0 ? (
            <div className="space-y-2.5">
              {filteredRestaurants.map(r => <RestaurantRow key={r.id} restaurant={r} deliveryFee={deliveryFee} />)}
            </div>
          ) : (
            <EmptyState />
          )}
        </section>

        {/* Eatz Express */}
        <ExpressBanner />
      </main>

      <BottomNav />
    </div>
  );
}

/* ─────────── Sub-components ─────────── */

function PromoCard() {
  return (
    <Link
      href="/food?promo=EATZ50"
      className="relative block rounded-[1.5rem] overflow-hidden bg-gradient-to-br from-primary via-red-600 to-red-700 shadow-xl shadow-primary/20 active:scale-[0.99] transition-transform"
    >
      <div className="absolute -top-8 -right-8 size-32 bg-white/10 rounded-full blur-2xl" />
      <div className="relative px-5 py-4 flex items-center gap-4">
        <div className="flex-1 min-w-0 text-white">
          <h3 className="text-2xl font-black tracking-tighter leading-none">50% OFF</h3>
          <p className="text-[11px] font-bold mt-1 opacity-90">Up to FCFA 3,000</p>
          <p className="text-[10px] font-bold mt-0.5 opacity-75">On your first 3 orders!</p>
          <span className="inline-block mt-2.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur border border-white/30 font-mono text-[11px] font-black tracking-widest">
            EATZ50
          </span>
        </div>
        <div className="size-20 rounded-2xl bg-white/15 flex items-center justify-center text-4xl shrink-0">
          🍔
        </div>
      </div>
    </Link>
  );
}

function PopularCard({ restaurant, deliveryFee }: { restaurant: Restaurant; deliveryFee: number }) {
  const photo = restaurant.photoUrl
    || restaurant.coverUrl
    || PlaceHolderImages.find(img => img.id === 'restaurant-1')?.imageUrl
    || `https://placehold.co/400x300/f20d0d/white.png?text=${encodeURIComponent(restaurant.name?.[0] || 'E')}`;
  const minPrep = restaurant.estimatedPrepTime || 25;

  return (
    <Link
      href={`/food/${restaurant.id}`}
      className="group flex-shrink-0 w-40 snap-start rounded-2xl bg-card border border-border/50 shadow-sm hover:shadow-lg active:scale-[0.97] transition-all overflow-hidden"
    >
      <div className="relative aspect-square bg-secondary">
        <Image src={photo} alt={restaurant.name} fill sizes="160px" className="object-cover group-hover:scale-105 transition-transform duration-700" />
      </div>
      <div className="p-2.5 space-y-1">
        <p className="text-foreground text-xs font-black tracking-tight truncate">{restaurant.name}</p>
        <div className="flex items-center gap-1.5 text-[10px] font-bold">
          <Star size={10} className="fill-amber-500 text-amber-500" />
          <span className="text-foreground">{(restaurant.rating || 4.5).toFixed(1)}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{minPrep}–{minPrep + 10} min</span>
        </div>
        <p className="text-muted-foreground text-[10px] font-bold">FCFA {deliveryFee.toLocaleString()}</p>
        {restaurant.freeDelivery !== false && deliveryFee === 0 && (
          <span className="inline-block text-[9px] font-black text-emerald-600 uppercase tracking-wider">Free delivery</span>
        )}
      </div>
    </Link>
  );
}

function DishRow({ item }: { item: MenuItem }) {
  const photo = item.imageUrl || `https://placehold.co/120x120/f20d0d/white.png?text=${encodeURIComponent(item.name?.[0] || '🍽️')}`;
  const prep = item.prepMinutes || 30;
  return (
    <Link href={`/food/${item.vendorId}`} className="flex items-center gap-3 p-2.5 rounded-2xl bg-card border border-border/50 hover:shadow-md active:scale-[0.99] transition-all">
      <div className="size-16 rounded-xl overflow-hidden shrink-0 bg-secondary relative">
        <Image src={photo} alt={item.name} fill sizes="64px" className="object-cover" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-foreground text-sm font-black tracking-tight truncate">{item.name}</p>
        <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest truncate">{item.vendorName || item.category}</p>
        <div className="flex items-center gap-2 mt-1 text-[10px] font-bold">
          <Star size={10} className="fill-amber-500 text-amber-500" />
          <span className="text-foreground">{(item.rating || 4.6).toFixed(1)}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{prep} min</span>
        </div>
        <p className="text-foreground text-xs font-black mt-0.5">FCFA {(item.price || 0).toLocaleString()}</p>
      </div>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); }}
        aria-label="Add to cart"
        className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white active:scale-90 transition-all shrink-0"
      >
        <Plus size={16} />
      </button>
    </Link>
  );
}

function RestaurantRow({ restaurant, deliveryFee }: { restaurant: Restaurant; deliveryFee: number }) {
  const photo = restaurant.photoUrl
    || restaurant.coverUrl
    || PlaceHolderImages.find(img => img.id === 'restaurant-1')?.imageUrl!;
  return (
    <Link href={`/food/${restaurant.id}`} className="flex items-center gap-3 p-2.5 rounded-2xl bg-card border border-border/50 hover:shadow-md active:scale-[0.99] transition-all">
      <div className="size-16 rounded-xl overflow-hidden shrink-0 bg-secondary relative">
        <Image src={photo} alt={restaurant.name} fill sizes="64px" className="object-cover" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-foreground text-sm font-black tracking-tight truncate">{restaurant.name}</p>
        <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest truncate">{restaurant.cuisine?.join(' · ') || 'Restaurant'}</p>
        <div className="flex items-center gap-2 mt-1 text-[10px] font-bold">
          <Star size={10} className="fill-amber-500 text-amber-500" />
          <span className="text-foreground">{(restaurant.rating || 4.5).toFixed(1)}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">{restaurant.estimatedPrepTime || 25} min</span>
          {restaurant.distance != null && Number.isFinite(restaurant.distance) && (
            <>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground flex items-center gap-0.5"><MapPin size={9} /> {restaurant.distance.toFixed(1)} km</span>
            </>
          )}
        </div>
      </div>
      <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider shrink-0">
        {deliveryFee === 0 ? 'Free' : `FCFA ${deliveryFee.toLocaleString()}`}
      </span>
    </Link>
  );
}

function EmptyState() {
  return (
    <div className="py-16 text-center border-2 border-dashed border-border/50 rounded-3xl flex flex-col items-center gap-3">
      <UtensilsCrossed size={36} className="text-muted-foreground/30" />
      <div className="space-y-0.5">
        <h3 className="text-sm font-black tracking-tight text-muted-foreground">Nothing nearby yet</h3>
        <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest max-w-[220px]">Try a different category or expand your search.</p>
      </div>
    </div>
  );
}

function ExpressBanner() {
  return (
    <Link
      href="/food?express=1"
      className="relative block rounded-2xl overflow-hidden bg-gradient-to-br from-rose-50 to-rose-100 dark:from-rose-950/40 dark:to-rose-900/40 border border-rose-200/50 dark:border-rose-900/40 active:scale-[0.99] transition-transform"
    >
      <div className="px-5 py-4 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <h4 className="text-foreground text-base font-black tracking-tight">EATZ EXPRESS</h4>
          <p className="text-muted-foreground text-[11px] font-bold mt-0.5">Fast delivery in 30 mins</p>
          <span className="inline-flex items-center gap-1 mt-2 text-primary text-[11px] font-black uppercase tracking-widest">
            Order now <span aria-hidden>→</span>
          </span>
        </div>
        <div className="relative size-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-3xl">
          🛵
        </div>
        <div className="absolute top-3 right-3 size-12 rounded-full bg-white shadow-lg flex flex-col items-center justify-center border border-rose-200">
          <span className="text-primary text-sm font-black leading-none">30</span>
          <span className="text-muted-foreground text-[8px] font-bold uppercase tracking-widest">min</span>
        </div>
      </div>
    </Link>
  );
}

export default function FoodPage() {
  return (
    <div className="min-h-screen bg-[#0b0b0d] px-6 py-16 text-[#f4f4f5]">
      <div className="mx-auto flex min-h-[70vh] max-w-2xl items-center">
        <div className="w-full rounded-[2rem] border border-white/10 bg-white/[0.03] p-8 md:p-12">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-white"><ArrowLeft size={16} />Back to EataLyft</Link>
          <div className="mt-12 grid size-16 place-items-center rounded-2xl bg-[#c05a41]/15 text-[#d06a4f]"><Clock size={28} /></div>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.22em] text-[#d06a4f]">Frontend scope update</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tighter md:text-6xl">Restaurant ordering is paused.</h1>
          <p className="mt-6 text-lg leading-relaxed text-white/60">The public Eatz and restaurant catalogue has been removed while EataLyft focuses on bus booking, hotel stays, handyman services, nanny and care, Agent fulfillment, and EataPay.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Link href="/services" className="rounded-full bg-[#c05a41] px-5 py-3 text-center text-sm font-medium text-white hover:bg-[#d06a4f]">Explore active services</Link>
            <Link href="/services/parcel-service" className="rounded-full border border-white/10 px-5 py-3 text-center text-sm font-medium text-white hover:bg-white/5">Request Agent delivery</Link>
          </div>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">Legacy food records and code remain preserved; no restaurant ordering entry point is promoted in the frontend.</p>
        </div>
      </div>
    </div>
  );

  const { isLoaded, loadError } = useGoogleMaps();
  if (!isLoaded) return <LoadingSpinner />;
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <FoodHubContent />
    </Suspense>
  );
}
