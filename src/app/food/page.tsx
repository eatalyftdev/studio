'use client';

import { useUser, useCollection, useDoc } from '@/firebase';
import { useRouter } from 'next/navigation';
import BottomNav from '@/components/bottom-nav';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query, limit, doc } from 'firebase/firestore';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import {
  Star,
  ShoppingBag,
  Search,
  Flame,
  Clock,
  Tag,
  Sparkles,
  X,
  ArrowLeft,
  Utensils,
  SlidersHorizontal,
  MapPin,
  ChevronDown,
  History,
  Bike,
} from 'lucide-react';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useState, useEffect, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { haversineDistance } from '@/lib/utils';
import { useCart } from '@/context/cart-context';
import { cn } from '@/lib/utils';

const libraries: ('places')[] = ['places'];

type Restaurant = {
  id: string;
  name: string;
  rating: number;
  discount?: string;
  address: string;
  slogan?: string;
  location?: { latitude: number; longitude: number };
  distance?: number;
  photoUrl?: string;
  status?: string;
  cuisine?: string[];
  estimatedPrepTime?: number;
};

type MenuItem = {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
  category: string;
  vendorId: string;
};

const categories = [
  { id: 'All',      label: 'All' },
  { id: 'Trending', label: 'Trending' },
  { id: 'Fastest',  label: 'Fastest' },
  { id: 'Offers',   label: 'Offers' },
  { id: 'Burger',   label: 'Burger' },
  { id: 'African',  label: 'African' },
  { id: 'Pizza',    label: 'Pizza' },
  { id: 'Vegan',    label: 'Vegan' },
];

function FoodPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating...');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const { cartCount } = useCart();

  useEffect(() => {
    if (!isUserLoading && !user) router.push('/login');
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode(
        { location: { lat: location.latitude, lng: location.longitude } },
        (results, status) => {
          if (status === 'OK' && results && results[0]) {
            const cityComponent = results[0].address_components.find(c =>
              c.types.includes('locality') ||
              c.types.includes('sublocality') ||
              c.types.includes('neighborhood')
            );
            setAddress(cityComponent?.long_name || results[0].formatted_address.split(',')[0]);
          } else {
            setAddress('Cameroon Hub');
          }
        }
      );
    }
  }, [location]);

  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);

  const trendingItemsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'menu'), limit(24));
  }, [firestore]);

  const parcelConfigRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/parcels', 'config');
  }, [firestore]);

  const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

  const deliveryFee = useMemo(() => {
    if (!parcelConfig?.weightTiers?.length) return null;
    return parcelConfig.weightTiers[0].baseFare as number;
  }, [parcelConfig]);

  const deliveryRadiusKm: number = useMemo(() => {
    return parcelConfig?.foodDeliveryRadiusKm ?? 20;
  }, [parcelConfig]);

  const { data: vendors, isLoading: areVendorsLoading } = useCollection<Restaurant>(vendorsQuery);
  const { data: trendingItems, isLoading: areItemsLoading } = useCollection<MenuItem>(trendingItemsQuery);

  const filteredAndSortedRestaurants = useMemo(() => {
    if (!vendors) return [];
    let result = vendors.filter(r => r.id !== '_init');

    if (location) {
      result = result.map(r => {
        if (r.location?.latitude && r.location?.longitude) {
          const dist = haversineDistance(location, r.location);
          return { ...r, distance: dist };
        }
        return { ...r, distance: Infinity };
      }).filter(r => r.distance !== Infinity && r.distance <= deliveryRadiusKm);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchedVendorIdsFromItems = new Set(
        trendingItems?.filter(item =>
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        ).map(i => i.vendorId) || []
      );
      result = result.filter(r =>
        r.name.toLowerCase().includes(q) ||
        r.slogan?.toLowerCase().includes(q) ||
        r.cuisine?.some(c => c.toLowerCase().includes(q)) ||
        matchedVendorIdsFromItems.has(r.id)
      );
    }

    if (activeCategory !== 'All') {
      if (activeCategory === 'Trending') {
        result = result.sort((a, b) => (b.rating || 0) - (a.rating || 0));
      } else if (activeCategory === 'Fastest') {
        result = result.sort((a, b) => (a.estimatedPrepTime || 99) - (b.estimatedPrepTime || 99));
      } else if (activeCategory === 'Offers') {
        result = result.filter(r => !!r.discount);
      } else {
        result = result.filter(r =>
          r.cuisine?.some(c => c.toLowerCase().includes(activeCategory.toLowerCase()))
        );
      }
    } else {
      result = result.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
    }

    return result;
  }, [vendors, location, searchQuery, activeCategory, trendingItems, deliveryRadiusKm]);

  const filteredItems = useMemo(() => {
    if (!trendingItems) return [];
    const valid = trendingItems.filter(i => i.id !== '_init');
    if (!searchQuery.trim()) return valid.slice(0, 12);
    const q = searchQuery.toLowerCase();
    return valid.filter(i =>
      i.name.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q)
    );
  }, [trendingItems, searchQuery]);

  return (
    <div className="min-h-screen bg-[#121212] text-white selection:bg-[#f20d0d] selection:text-white pb-32" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>

      {/* Top App Bar */}
      <header className="fixed top-0 w-full border-b border-white/5 bg-[#121212]/85 backdrop-blur-md flex justify-between items-center px-5 h-16 z-50 shadow-[0_0_15px_rgba(242,13,13,0.1)]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/dashboard')}
            className="text-zinc-400 hover:text-white active:scale-95 duration-200 transition-colors"
          >
            <ArrowLeft size={22} />
          </button>
          <div className="flex flex-col">
            <span className="text-[9px] font-bold text-[#f20d0d] uppercase tracking-[0.3em]">EataLyft</span>
            <div className="flex items-center gap-1">
              <MapPin size={11} className="text-[#f20d0d]" />
              <span className="text-[12px] font-bold uppercase tracking-tight truncate max-w-[140px]">{address}</span>
              <ChevronDown size={11} className="text-zinc-500" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/profile/history" className="text-zinc-400 hover:text-white transition-colors active:scale-95 duration-200">
            <History size={20} />
          </Link>
          <Link href="/cart" className="relative text-zinc-400 hover:text-white transition-colors active:scale-95 duration-200">
            <ShoppingBag size={20} />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-[#f20d0d] text-white text-[9px] font-black flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>
        </div>
      </header>

      <main className="pt-20 pb-6 px-4 max-w-5xl mx-auto">

        {/* Search Bar */}
        <div className="mb-6">
          <div className="bg-[#181818] border border-white/5 p-3.5 rounded-xl flex items-center gap-3">
            <Search size={18} className="text-zinc-500 shrink-0" />
            <input
              className="bg-transparent border-none outline-none w-full text-white text-sm placeholder:text-zinc-600 focus:ring-0"
              placeholder="Craving something fast?"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button onClick={() => setSearchQuery('')} className="text-zinc-500 hover:text-white transition-colors">
                <X size={16} />
              </button>
            ) : (
              <div className="bg-[#f20d0d] p-2 rounded-lg shadow-[0_0_10px_rgba(242,13,13,0.3)] shrink-0">
                <SlidersHorizontal size={14} className="text-white" />
              </div>
            )}
          </div>
        </div>

        {/* Category Chips */}
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar mb-8 pb-1">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                'flex-shrink-0 px-5 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold transition-all active:scale-95 duration-200',
                activeCategory === cat.id
                  ? 'bg-[#f20d0d] text-white shadow-[0_0_15px_rgba(242,13,13,0.4)]'
                  : 'bg-[#282828] border border-white/5 text-zinc-400 hover:text-white'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Trending Now */}
        {filteredItems.length > 0 && (
          <section className="mb-10">
            <div className="flex justify-between items-end mb-4 px-1">
              <h2 className="text-base font-bold uppercase tracking-tight border-l-4 border-[#f20d0d] pl-3">
                {searchQuery ? 'Matched Dishes' : 'Trending Now'}
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#f20d0d]">See All</span>
            </div>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-4 -mx-1 px-1">
              {areItemsLoading
                ? Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="relative flex-shrink-0 w-64 h-40 rounded-xl bg-[#1e1e1e] animate-pulse" />
                  ))
                : filteredItems.map(item => (
                    <Link
                      key={item.id}
                      href={`/food/${item.vendorId}`}
                      className="relative flex-shrink-0 w-64 h-40 rounded-xl overflow-hidden group"
                    >
                      <Image
                        src={item.imageUrl || `https://placehold.co/400x300/f20d0d/white.png?text=${encodeURIComponent(item.name[0])}`}
                        alt={item.name}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-110"
                        sizes="256px"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-transparent to-transparent opacity-90" />
                      <div className="absolute bottom-3 left-3">
                        <p className="text-[9px] font-bold uppercase text-[#f20d0d] tracking-[0.2em] mb-0.5">
                          {item.category}
                        </p>
                        <h3 className="text-white font-bold text-sm leading-tight line-clamp-1">{item.name}</h3>
                        <p className="text-white/60 text-[10px] mt-0.5">₣ {item.price.toLocaleString()}</p>
                      </div>
                    </Link>
                  ))}
            </div>
          </section>
        )}

        {/* Nearby Kitchens */}
        <section className="space-y-4">
          <div className="mb-5">
            <h2 className="text-base font-bold uppercase tracking-tight border-l-4 border-[#f20d0d] pl-3">
              {searchQuery ? 'Matched Kitchens' : 'Nearby Kitchens'}
            </h2>
            <p className="text-[10px] text-zinc-600 uppercase tracking-widest mt-1 pl-3">
              Verified partners within {deliveryRadiusKm} km
              {deliveryFee != null && ` · Delivery: ₣ ${deliveryFee.toLocaleString()}`}
            </p>
          </div>

          {areVendorsLoading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 rounded-xl bg-[#1e1e1e] animate-pulse" />
              ))
            : filteredAndSortedRestaurants.length > 0
            ? filteredAndSortedRestaurants.map(restaurant => {
                const image = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;
                return (
                  <Link
                    key={restaurant.id}
                    href={`/food/${restaurant.id}`}
                    className="bg-[#181818] border border-white/5 rounded-xl overflow-hidden flex items-center p-3 relative group active:scale-[0.98] duration-200 hover:border-[#f20d0d]/30 transition-all block"
                  >
                    {/* Thumbnail */}
                    <div className="w-24 h-24 rounded-lg overflow-hidden flex-shrink-0">
                      <Image
                        src={image}
                        alt={restaurant.name}
                        width={96}
                        height={96}
                        className="w-full h-full object-cover"
                        sizes="96px"
                      />
                    </div>

                    {/* Info */}
                    <div className="ml-4 flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-white text-sm truncate">{restaurant.name}</h3>
                          <p className="text-zinc-500 text-[11px] truncate mt-0.5">
                            {restaurant.cuisine?.join(' • ') || restaurant.slogan || 'Local Kitchen'}
                          </p>
                        </div>
                        <div className="bg-[#282828] px-2 py-1 rounded flex items-center gap-1 shrink-0">
                          <Star size={11} className="text-yellow-400 fill-current" />
                          <span className="text-[10px] font-bold text-white">
                            {restaurant.rating?.toFixed(1) || '4.8'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1 text-[10px] text-zinc-500 font-medium">
                          <Clock size={12} />
                          {restaurant.estimatedPrepTime || 25}–{(restaurant.estimatedPrepTime || 25) + 10} min
                        </div>
                        {restaurant.distance != null && (
                          <div className="flex items-center gap-1 text-[10px] text-zinc-500 font-medium">
                            <MapPin size={12} />
                            {restaurant.distance.toFixed(1)} km
                          </div>
                        )}
                        <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-[#f20d0d]/10 border border-[#f20d0d]/20 text-[#f20d0d]">
                          <Bike size={10} />
                          {deliveryFee != null ? `₣ ${deliveryFee.toLocaleString()}` : 'Delivery Fee'}
                        </div>
                        {restaurant.discount && (
                          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[9px] uppercase font-bold tracking-widest px-2 py-0.5 rounded">
                            {restaurant.discount}
                          </div>
                        )}
                        <div className={`w-2 h-2 rounded-full ${restaurant.status === 'open' ? 'bg-green-500' : restaurant.status === 'closed' ? 'bg-red-500' : 'bg-zinc-500'}`} title={restaurant.status ?? 'Status unknown'} />
                        <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-500">
                          {restaurant.status === 'open' ? 'Open' : restaurant.status === 'closed' ? 'Closed' : 'Check status'}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })
            : (
                <div className="py-24 text-center border-2 border-dashed border-white/5 rounded-xl flex flex-col items-center">
                  <Utensils size={48} className="text-zinc-700 mb-4" />
                  <h3 className="text-base font-bold uppercase tracking-tight text-zinc-600">No Kitchens Found</h3>
                  <p className="text-xs text-zinc-700 mt-2 uppercase tracking-widest">
                    {searchQuery ? 'Try a different search' : 'No vendors in your area yet'}
                  </p>
                </div>
              )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}

export default function FoodPage() {
  useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });
  return <FoodPageContent />;
}
