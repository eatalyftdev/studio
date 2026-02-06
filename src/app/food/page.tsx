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
  X
} from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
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

const libraries: ('places')[] = ['places'];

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
  const [address, setAddress] = useState('Locating...');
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

  // Fetch Vendors
  const vendorsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'vendors'));
  }, [firestore]);

  // Fetch Global Trending Items from root collection
  const trendingItemsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'menu'), limit(8));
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

  if (isUserLoading || !user) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 pb-32">
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-sm">
              <MapPin size={18} />
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-60">
                Current Hub
              </span>
              <div className="group flex cursor-pointer items-center gap-1.5 overflow-hidden">
                <h2 className="truncate text-sm font-black uppercase tracking-tighter text-foreground">
                  {address}
                </h2>
                <ChevronDown className="h-3 w-3 text-primary shrink-0 transition-transform group-hover:translate-y-0.5" />
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground border border-border/50 shadow-sm"
            asChild
          >
            <Link href="/cart">
                <ShoppingBag size={20} />
                {cartCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-black text-white animate-in zoom-in duration-700 shadow-lg shadow-primary/20">
                        {cartCount}
                    </span>
                )}
            </Link>
          </Button>
        </div>
        
        <div className="group relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
            <Input
                className="h-12 w-full rounded-2xl border-none bg-secondary/50 pl-11 pr-12 text-sm font-bold uppercase tracking-widest focus-visible:ring-primary/20 shadow-inner"
                placeholder="Search Cravings..."
            />
            <div className="absolute inset-y-0 right-0 flex items-center pr-2">
                <Button variant="ghost" size="icon" className="h-9 rounded-xl hover:bg-secondary text-muted-foreground hover:text-primary">
                    <SlidersHorizontal size={16} />
                </Button>
            </div>
        </div>
      </header>

      <div className="snap-x overflow-x-auto py-6 scrollbar-hide">
        <div className="flex gap-3 px-6">
          {categories.map((cat, i) => (
            <Button
              key={cat.label}
              variant={i === 0 ? 'default' : 'secondary'}
              className={cn(
                "shrink-0 snap-start h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95",
                i === 0 ? "shadow-lg shadow-primary/20" : "bg-secondary/50 border border-border/50 text-muted-foreground hover:bg-secondary"
              )}
            >
              <cat.icon className={cn("mr-2 h-4 w-4", i !== 0 && cat.color)} />
              {cat.label}
            </Button>
          ))}
        </div>
      </div>

      <main className="flex-1 space-y-10 px-6 pb-10">
        <section>
            <div className="mb-6 flex items-center justify-between px-1">
                <div className="flex flex-col">
                    <h3 className="text-xl font-black uppercase tracking-tighter text-foreground">Global Cravings</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Elite menu items worldwide</p>
                </div>
                <Sparkles className="size-4 text-primary animate-pulse" />
            </div>
            <Carousel opts={{ align: 'start', dragFree: true }} className="-mx-2">
                <CarouselContent>
                    {areItemsLoading ? Array.from({length: 4}).map((_, i) => (
                        <CarouselItem key={i} className="basis-[45%] md:basis-1/3 pl-4">
                            <Card className="h-40 rounded-3xl animate-pulse bg-secondary/50 border-none" />
                        </CarouselItem>
                    )) : trendingItems?.filter(i => i.id !== '_init').map((item) => (
                        <CarouselItem key={item.id} className="basis-[45%] md:basis-1/3 pl-4">
                            <div className="group relative rounded-3xl bg-card border border-border/50 overflow-hidden shadow-sm hover:shadow-xl transition-all duration-700 active:scale-[0.98]">
                                <div className="relative aspect-square w-full overflow-hidden">
                                    <Image src={item.imageUrl || `https://placehold.co/400x400/f20d0d/white.png?text=${encodeURIComponent(item.name[0])}`} alt={item.name} fill className="object-cover group-hover:scale-110 transition-transform duration-700" />
                                    <div className="absolute inset-0 bg-black/10 mix-blend-multiply"></div>
                                </div>
                                <div className="p-3">
                                    <h4 className="text-[10px] font-black uppercase tracking-tight truncate mb-1">{item.name}</h4>
                                    <p className="text-xs font-black text-primary">₣ {item.price.toLocaleString()}</p>
                                </div>
                            </div>
                        </CarouselItem>
                    ))}
                </CarouselContent>
            </Carousel>
        </section>

        <section>
          <div className="mb-6 flex items-center justify-between px-1">
            <div className="flex flex-col">
                <h3 className="text-xl font-black uppercase tracking-tighter text-foreground">Trending Kitchens</h3>
                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Elite culinary hotspots</p>
            </div>
            <Link href="#" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-1 group">
              Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>
          <Carousel opts={{ align: "start", loop: true }} className="w-full relative group/carousel">
            <CarouselContent>
              {areVendorsLoading ? Array.from({ length: 3 }) : sortedRestaurants.slice(0, 5).map((restaurant, i) => (
                <CarouselItem key={restaurant?.id || i} className="basis-[85%] md:basis-1/2">
                  {restaurant ? (
                    <Link href={`/food/${restaurant.id}`} className="p-2 block group">
                      <Card className="overflow-hidden border-none bg-card relative h-60 rounded-[2.5rem] group shadow-xl hover:shadow-2xl transition-all duration-700">
                        <Image
                            src={restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl}
                            alt={restaurant.name}
                            fill
                            className="object-cover transition-transform duration-700 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent z-20"></div>
                        
                        <div className="absolute top-5 left-5 z-30">
                            <Badge className="bg-primary/90 text-white font-black text-[9px] uppercase tracking-widest px-3 py-1 shadow-lg border-none">
                                <Flame className="size-2.5 mr-1" /> Hot Pick
                            </Badge>
                        </div>

                        <div className="absolute top-5 right-5 z-30">
                            <div className="bg-black/60 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-xl shadow-lg flex items-center gap-1.5">
                                <Star className="size-3 text-yellow-400 fill-current" />
                                <span className="font-black text-white text-[10px] uppercase tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                            </div>
                        </div>

                        <div className="absolute bottom-6 left-6 right-6 z-30">
                            <h4 className="font-black text-xl text-white uppercase tracking-tighter leading-none mb-2">
                              {restaurant.name}
                            </h4>
                            <p className="text-[10px] text-white/70 font-bold uppercase tracking-widest truncate opacity-80">{restaurant.slogan || restaurant.address?.split(',')[0]}</p>
                        </div>
                      </Card>
                    </Link>
                  ) : (
                    <div className="p-2">
                       <Card className="h-60 w-full animate-pulse bg-secondary/50 rounded-[2.5rem] border-none"></Card>
                    </div>
                  )}
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>
        </section>

        <section>
          <div className="mb-6 flex flex-col px-1">
            <h3 className="text-xl font-black uppercase tracking-tighter text-foreground">Global Roster</h3>
            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified culinary partners nearby</p>
          </div>
          <div className="flex flex-col gap-4">
            {areVendorsLoading ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-32 rounded-3xl animate-pulse bg-secondary/50" />
            )) : sortedRestaurants.map((restaurant) => (
               <Link key={restaurant.id} href={`/food/${restaurant.id}`}>
                <Card className="group relative flex gap-5 p-4 bg-card border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2rem] active:scale-[0.98] shadow-sm overflow-hidden">
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-border/10 shadow-inner">
                    <Image
                      src={restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl}
                      alt={restaurant.name}
                      fill
                      className="object-cover transition-transform duration-700 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-black/10 mix-blend-multiply"></div>
                  </div>
                  <div className="flex flex-1 flex-col justify-center min-w-0">
                    <div className="flex w-full items-start justify-between">
                      <h4 className="font-black text-sm uppercase tracking-tighter truncate pr-2 group-hover:text-primary transition-colors">{restaurant.name}</h4>
                      <div className="flex items-center gap-1 bg-secondary/50 px-2 py-0.5 rounded-lg border border-border/50">
                        <Star size={10} className="text-yellow-400 fill-current" />
                        <span className="font-black text-[9px]">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                      </div>
                    </div>
                    <p className="mt-1 text-[10px] text-muted-foreground font-bold uppercase tracking-widest truncate opacity-60">
                      {restaurant.slogan || restaurant.address?.split(',')[0]}
                    </p>
                    <div className="mt-4 flex items-center gap-4">
                      <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                        <Clock size={12} className="text-primary" />
                        15-25 min
                      </div>
                       {restaurant.distance && restaurant.distance !== Infinity ? (
                          <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                               <MapPin size={12} className="text-primary" />
                               {restaurant.distance.toFixed(1)} km
                          </div>
                       ) : (
                          <div className="flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-emerald-500">
                            <TrendingUp size={12} />
                            Elite Pick
                          </div>
                       )}
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <BottomNav />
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