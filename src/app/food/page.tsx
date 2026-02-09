'use client';

import { useUser, useCollection } from '@/firebase';
import { useRouter } from 'next/navigation';
import BottomNav from '@/components/bottom-nav';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query, limit, orderBy } from 'firebase/firestore';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import {
  Star,
  ShoppingBag,
  Search,
  SlidersHorizontal,
  Flame,
  Clock,
  Tag,
  Bike,
  Salad,
  ChevronDown,
  MapPin,
  ArrowRight,
  TrendingUp,
  Sparkles,
  X,
  History,
  Activity,
  ArrowLeft,
  Utensils
} from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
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
  location?: {
    latitude: number;
    longitude: number;
  };
  distance?: number;
  photoUrl?: string;
  status?: string;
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
  { label: 'Trending', icon: Flame, color: 'text-orange-500', bg: 'bg-orange-500/10' },
  { label: 'Fastest', icon: Clock, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { label: 'Offers', icon: Tag, color: 'text-primary', bg: 'bg-primary/10' },
  { label: 'Burger', icon: Bike, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { label: 'Sushi', icon: Salad, color: 'text-cyan-500', bg: 'bg-cyan-500/10' },
];

function FoodPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating Terminal...');
  const { cartCount } = useCart();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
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
      });
    }
  }, [location]);

  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);

  const trendingItemsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'menu'), limit(12));
  }, [firestore]);

  const { data: vendors, isLoading: areVendorsLoading } = useCollection<Restaurant>(vendorsQuery);
  const { data: trendingItems, isLoading: areItemsLoading } = useCollection<MenuItem>(trendingItemsQuery);
    
  const sortedRestaurants = useMemo(() => {
    if (!vendors) return [];
    const valid = vendors.filter(r => r.id !== '_init');
    if (!location) return valid;
    
    const restaurantsWithDistance = valid.map(r => {
        if (r.location?.latitude && r.location?.longitude) {
            const distance = haversineDistance(location, r.location);
            return { ...r, distance };
        }
        return { ...r, distance: Infinity };
    });

    return restaurantsWithDistance.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
  }, [vendors, location]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-display antialiased selection:bg-primary selection:text-white animate-in fade-in duration-1000 pb-32">
      
      {/* Premium Sticky Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center justify-between w-full md:w-auto gap-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50 hover:bg-primary hover:text-white transition-all active:scale-95" onClick={() => router.push('/dashboard')}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col">
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Culinary Node</span>
                    <div className="flex items-center gap-2 group cursor-pointer">
                        <MapPin size={12} className="text-primary" />
                        <h2 className="text-sm font-black uppercase tracking-tighter truncate max-w-[150px] md:max-w-[300px]">
                            {address}
                        </h2>
                        <ChevronDown size={12} className="text-muted-foreground group-hover:text-primary transition-transform group-hover:translate-y-0.5" />
                    </div>
                </div>
            </div>
            
            <div className="flex items-center gap-3 md:hidden">
                <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 border border-border/50" asChild>
                    <Link href="/cart">
                        <ShoppingBag size={20} />
                        {cartCount > 0 && <span className="absolute -top-1 -right-1 size-5 rounded-full bg-primary border-2 border-background text-[10px] font-black text-white flex items-center justify-center animate-pulse">{cartCount}</span>}
                    </Link>
                </Button>
            </div>
          </div>

          <div className="flex items-center gap-4 w-full md:max-w-2xl">
            <div className="relative group flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input 
                    className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-widest text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20 transition-all" 
                    placeholder="Search Cravings, Kitchens or Dishes..." 
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 hover:bg-secondary">
                        <SlidersHorizontal size={16} />
                    </Button>
                </div>
            </div>
            
            <div className="hidden md:flex items-center gap-3">
                <Button variant="ghost" size="icon" className="size-12 rounded-2xl bg-secondary/50 border border-border/50 hover:bg-secondary" asChild>
                    <Link href="/profile/history"><History size={20} /></Link>
                </Button>
                <Button variant="ghost" size="icon" className="relative size-12 rounded-2xl bg-secondary/50 border border-border/50 hover:bg-primary hover:text-white transition-all" asChild>
                    <Link href="/cart">
                        <ShoppingBag size={22} />
                        {cartCount > 0 && <span className="absolute -top-1 -right-1 size-6 rounded-full bg-primary border-4 border-background text-[10px] font-black text-white flex items-center justify-center shadow-lg">{cartCount}</span>}
                    </Link>
                </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-6 py-10 space-y-16">
        
        {/* Category Protocol */}
        <section className="space-y-6">
            <div className="flex items-center justify-between px-1">
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em]">Service Taxonomy</h3>
                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">Live Taxonomy</Badge>
            </div>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
                {categories.map((cat, i) => (
                    <Button 
                        key={cat.label} 
                        variant={i === 0 ? 'default' : 'secondary'} 
                        className={cn(
                            "h-14 shrink-0 px-8 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all active:scale-95 group",
                            i === 0 ? "shadow-2xl shadow-primary/30 border-none" : "bg-card border border-border/50 hover:border-primary/30"
                        )}
                    >
                        <cat.icon className={cn("mr-3 size-5 transition-transform group-hover:scale-110", i !== 0 && cat.color)} />
                        {cat.label}
                    </Button>
                ))}
            </div>
        </section>

        {/* Global Cravings (Featured Assets) */}
        <section className="space-y-8">
            <div className="flex items-center justify-between px-1">
                <div className="flex flex-col gap-1">
                    <h3 className="text-3xl font-black uppercase tracking-tighter">Global Cravings</h3>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">High-fidelity culinary assets</p>
                </div>
                <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                    <Sparkles className="animate-pulse size-6" />
                </div>
            </div>

            <Carousel opts={{ align: 'start', dragFree: true }} className="w-full">
                <CarouselContent className="-ml-6">
                    {areItemsLoading ? Array.from({length: 6}).map((_, i) => (
                        <CarouselItem key={i} className="pl-6 basis-[70%] sm:basis-[40%] lg:basis-[22%]">
                            <div className="aspect-[4/5] rounded-[2.5rem] bg-secondary/50 animate-pulse border border-border/20"></div>
                        </CarouselItem>
                    )) : trendingItems?.filter(i => i.id !== '_init').map((item) => (
                        <CarouselItem key={item.id} className="pl-6 basis-[70%] sm:basis-[40%] lg:basis-[22%]">
                            <Link href={`/food/${item.vendorId}`} className="group block relative aspect-[4/5] rounded-[2.5rem] bg-card border border-border/50 overflow-hidden shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-700 active:scale-[0.98]">
                                <div className="absolute inset-0 bg-cover bg-center transition-transform duration-[3000ms] group-hover:scale-110">
                                    <Image 
                                        src={item.imageUrl || `https://placehold.co/600x800/f20d0d/white.png?text=${encodeURIComponent(item.name[0])}`} 
                                        alt={item.name} 
                                        fill 
                                        className="object-cover"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent"></div>
                                </div>
                                <div className="absolute bottom-0 left-0 right-0 p-6 z-10 space-y-2">
                                    <Badge className="bg-primary/90 backdrop-blur-md text-white border-none font-black text-[8px] uppercase px-2 py-0.5 tracking-widest shadow-lg">
                                        ₣ {item.price.toLocaleString()}
                                    </Badge>
                                    <h4 className="text-xl font-black text-white uppercase tracking-tighter leading-tight line-clamp-2">{item.name}</h4>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Link>
                        </CarouselItem>
                    ))}
                </CarouselContent>
            </Carousel>
        </section>

        {/* Trending Kitchens (Vendor Cluster) */}
        <section className="space-y-8">
            <div className="flex items-center justify-between px-1">
                <div className="flex flex-col gap-1">
                    <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Trending Kitchens</h3>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Verified culinary partner nodes</p>
                </div>
                <Button variant="ghost" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:bg-primary/5 gap-2 group" asChild>
                    <Link href="#">
                        Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                    </Link>
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {areVendorsLoading ? Array.from({length: 3}).map((_, i) => (
                    <div key={i} className="h-80 rounded-[3rem] bg-secondary/50 animate-pulse"></div>
                )) : sortedRestaurants.slice(0, 6).map((restaurant) => {
                    const image = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;
                    return (
                        <Link key={restaurant.id} href={`/food/${restaurant.id}`} className="group block h-full">
                            <Card className="h-full overflow-hidden bg-card border-border/50 hover:border-primary/30 rounded-[3rem] transition-all duration-1000 shadow-sm hover:shadow-2xl active:scale-[0.99] relative">
                                <div className="p-4 pb-0">
                                    <div className="relative h-56 w-full overflow-hidden rounded-[2.5rem] shadow-inner">
                                        <Image 
                                            src={image} 
                                            alt={restaurant.name} 
                                            fill 
                                            className="object-cover transition-transform duration-1000 group-hover:scale-110" 
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>
                                        
                                        <div className="absolute top-5 left-5 z-10 flex items-center gap-2 bg-black/60 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-2xl shadow-2xl">
                                            <Star className="size-3.5 text-yellow-400 fill-current" />
                                            <span className="font-black text-white text-[11px] uppercase tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                                        </div>

                                        {restaurant.discount && (
                                            <Badge variant="destructive" className="absolute top-5 right-5 text-[9px] font-black uppercase tracking-[0.2em] px-3 py-1 shadow-2xl border-none">
                                                {restaurant.discount}
                                            </Badge>
                                        )}

                                        <div className="absolute bottom-5 left-5 flex items-center gap-2 text-white/90 text-[10px] font-black uppercase tracking-widest bg-primary/90 backdrop-blur-sm px-4 py-1.5 rounded-xl shadow-lg border border-white/10">
                                            <Clock size={12} className="animate-pulse" /> 25 MINS
                                        </div>
                                    </div>
                                </div>

                                <CardContent className="p-8 space-y-6">
                                    <div className="space-y-1">
                                        <h4 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none group-hover:text-primary transition-colors">
                                            {restaurant.name}
                                        </h4>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 truncate">
                                            {restaurant.slogan || restaurant.address?.split(',')[0]}
                                        </p>
                                    </div>

                                    <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-muted-foreground">
                                            <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/10 group-hover:bg-primary group-hover:text-white transition-all">
                                                <MapPin size={16} />
                                            </div>
                                            <span className="text-[10px] font-black uppercase tracking-widest truncate max-w-[150px]">{restaurant.address?.split(',')[0]}</span>
                                        </div>
                                        <div className="size-10 rounded-2xl bg-secondary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                            <ArrowRight size={20} />
                                        </div>
                                    </div>
                                </CardContent>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Card>
                        </Link>
                    );
                })}
            </div>
        </section>

        {/* Global Roster (Full Directory) */}
        <section className="space-y-8">
            <div className="flex flex-col gap-1 px-1">
                <h3 className="text-3xl font-black uppercase tracking-tighter">Global Roster</h3>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Full culinary partner directory</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {areVendorsLoading ? Array.from({length: 8}).map((_, i) => (
                    <div key={i} className="h-32 rounded-[2rem] bg-secondary/50 animate-pulse"></div>
                )) : sortedRestaurants.map((restaurant) => (
                    <Link key={restaurant.id} href={`/food/${restaurant.id}`} className="group">
                        <Card className="flex items-center gap-5 p-4 bg-card border-border/50 hover:border-primary/30 rounded-[2rem] transition-all duration-500 shadow-sm hover:shadow-xl active:scale-[0.98] relative overflow-hidden">
                            <div className="size-20 shrink-0 relative rounded-2xl overflow-hidden border border-border/10 shadow-inner">
                                <Image 
                                    src={restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl} 
                                    alt={restaurant.name} 
                                    fill 
                                    className="object-cover transition-transform duration-700 group-hover:scale-110" 
                                />
                                <div className="absolute inset-0 bg-black/10 mix-blend-multiply"></div>
                            </div>
                            <div className="flex-1 min-w-0 py-1 flex flex-col justify-between h-20">
                                <div className="flex justify-between items-start">
                                    <h4 className="font-black text-sm uppercase tracking-tighter truncate pr-2 group-hover:text-primary transition-colors">{restaurant.name}</h4>
                                    <div className="flex items-center gap-1 bg-secondary/50 px-1.5 py-0.5 rounded-lg border border-border/50 shrink-0">
                                        <Star size={10} className="text-yellow-400 fill-current" />
                                        <span className="font-black text-[9px]">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                                        <Clock size={12} className="text-primary" />
                                        25m
                                    </div>
                                    <span className="text-border text-xs">•</span>
                                    {restaurant.distance && restaurant.distance !== Infinity ? (
                                        <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                                            <MapPin size={12} className="text-primary" />
                                            {restaurant.distance.toFixed(1)} km
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-emerald-500">
                                            <TrendingUp size={12} /> Elite
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="absolute -right-2 -bottom-2 size-12 bg-primary/5 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </Card>
                    </Link>
                ))}
            </div>
        </section>

        {!areVendorsLoading && sortedRestaurants.length === 0 && (
            <div className="flex flex-col items-center justify-center py-32 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-40 grayscale">
                <Utensils size={64} className="text-muted-foreground mb-6" />
                <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground">No Kitchens Synchronized</h3>
                <p className="mt-2 text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs text-center leading-relaxed px-8">
                    No culinary partners found at this coordinate node. Adjust your search radius or terminal hub.
                </p>
            </div>
        )}
      </main>

      {/* Floating Bottom Nav - Integrated into Global Layout but displayed here for context */}
      <div className="md:hidden">
        <BottomNav />
      </div>

      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}

export default function FoodPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({
      googleMapsApiKey: apiKey ?? '',
      libraries
  });

  if (loadError) return <div className="flex min-h-screen items-center justify-center uppercase font-black text-muted-foreground p-8 text-center bg-background">Map Protocol Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <FoodPageContent />;
}
