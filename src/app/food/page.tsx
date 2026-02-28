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
  Utensils,
  ShieldCheck,
  Info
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
import Head from 'next/head';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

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
  { id: 'All', label: 'All Eatz', icon: Utensils, color: 'text-primary', bg: 'bg-primary/10' },
  { id: 'Trending', label: 'Trending', icon: Flame, color: 'text-orange-500', bg: 'bg-orange-500/10' },
  { id: 'Fastest', label: 'Fastest', icon: Clock, color: 'text-blue-500', bg: 'bg-blue-500/10' },
  { id: 'Offers', label: 'Offers', icon: Tag, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  { id: 'Burger', label: 'Burgers', icon: Bike, color: 'text-red-500', bg: 'bg-red-500/10' },
  { id: 'African', label: 'African', icon: Sparkles, color: 'text-amber-500', bg: 'bg-amber-500/10' },
];

function FoodPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating Terminal...');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [isInfoOpen, setIsInfoOpen] = useState(false);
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
      return query(collection(firestore, 'menu'), limit(24));
  }, [firestore]);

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
      }).filter(r => r.distance !== Infinity && r.distance <= 20);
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
  }, [vendors, location, searchQuery, activeCategory, trendingItems]);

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
    <div className="flex min-h-screen flex-col bg-background text-foreground font-display antialiased selection:bg-primary selection:text-white animate-in fade-in duration-700 pb-32 transition-colors">
      <Head>
        <title>Eatz Hub | Gourmet Food Delivery in Cameroon</title>
        <meta name="description" content="Discover verified Eatz Hubs nearby. Real-time food delivery synchronization with local kitchens." />
      </Head>
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center justify-between w-full md:w-auto gap-6">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50 hover:bg-primary hover:text-white transition-all active:scale-95" onClick={() => router.push('/dashboard')}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] text-primary">Culinary Hub</span>
                    <div className="flex items-center gap-2 group cursor-pointer">
                        <MapPin size={12} className="text-primary" />
                        <h2 className="text-sm font-black uppercase tracking-tighter truncate max-w-[150px] md:max-w-[300px] text-foreground">
                            {address}
                        </h2>
                        <ChevronDown size={12} className="text-muted-foreground group-hover:text-primary transition-transform group-hover:translate-y-0.5" />
                    </div>
                </div>
            </div>
            
            <div className="flex items-center gap-3 md:hidden">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50" onClick={() => setIsInfoOpen(true)}>
                    <Info size={20} />
                </Button>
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
                    className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-widest text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20 transition-all text-foreground" 
                    placeholder="Search Cravings, Kitchens or Dishes..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="absolute right-12 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        <X size={16}/>
                    </button>
                )}
                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 hover:bg-secondary">
                        <SlidersHorizontal size={16} />
                    </Button>
                </div>
            </div>
            
            <div className="hidden md:flex items-center gap-3">
                <Button variant="ghost" size="icon" className="size-12 rounded-2xl bg-secondary/50 border border-border/50 hover:bg-secondary" onClick={() => setIsInfoOpen(true)}>
                    <Info size={22} />
                </Button>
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

      <main className="max-w-7xl mx-auto w-full p-6 md:p-10 space-y-16">
        
        <section className="space-y-6">
            <div className="flex items-center justify-between px-1">
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em]">Service Taxonomy</h3>
                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">High Fidelity Filter</Badge>
            </div>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
                {categories.map((cat) => (
                    <Button 
                        key={cat.id} 
                        onClick={() => setActiveCategory(cat.id)}
                        variant={activeCategory === cat.id ? 'default' : 'secondary'} 
                        className={cn(
                            "h-14 shrink-0 px-8 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all active:scale-95 group",
                            activeCategory === cat.id ? "shadow-2xl shadow-primary/30 border-none" : "bg-card border border-border/50 hover:border-primary/30"
                        )}
                    >
                        <cat.icon className={cn("mr-3 size-5 transition-transform group-hover:scale-110", activeCategory !== cat.id && cat.color)} />
                        {cat.label}
                    </Button>
                ))}
            </div>
        </section>

        {filteredItems.length > 0 && (
            <section className="space-y-8">
                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground">
                            {searchQuery ? 'Matched Cravings' : 'Global Cravings'}
                        </h3>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Curated high-fidelity assets</p>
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
                        )) : filteredItems.map((item) => (
                            <CarouselItem key={item.id} className="pl-6 basis-[70%] sm:basis-[40%] lg:basis-[22%]">
                                <Link href={`/food/${item.vendorId}`} className="group block relative aspect-[4/5] rounded-[2.5rem] bg-card border border-border/50 overflow-hidden shadow-sm hover:shadow-2xl hover:border-primary/30 transition-all duration-700 active:scale-[0.98]">
                                    <div className="absolute inset-0 bg-cover bg-center transition-transform duration-[3000ms] group-hover:scale-110">
                                        <Image 
                                            src={item.imageUrl || `https://placehold.co/600x800/f20d0d/white.png?text=${encodeURIComponent(item.name[0])}`} 
                                            alt={item.name} 
                                            fill 
                                            className="object-cover"
                                            sizes="(max-width: 768px) 70vw, (max-width: 1200px) 40vw, 22vw"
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
        )}

        <section className="space-y-8">
            <div className="flex items-center justify-between px-1">
                <div className="flex flex-col gap-1">
                    <h3 className="text-3xl font-black uppercase tracking-tighter leading-none text-foreground">
                        {searchQuery ? 'Matched Hubs' : 'Kitchen Clusters'}
                    </h3>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Verified partners within 20km proximity</p>
                </div>
                {activeCategory !== 'All' && (
                    <Button variant="ghost" onClick={() => setActiveCategory('All')} className="text-[8px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary">
                        Reset Node Cluster
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {areVendorsLoading ? Array.from({length: 3}).map((_, i) => (
                    <div key={i} className="h-80 rounded-[3rem] bg-secondary/50 animate-pulse"></div>
                )) : filteredAndSortedRestaurants.length > 0 ? filteredAndSortedRestaurants.map((restaurant) => {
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
                                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"></div>
                                        
                                        <div className="absolute top-5 left-5 z-10 flex items-center gap-2 bg-black/60 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-2xl shadow-2xl">
                                            <Star className="size-3.5 text-yellow-400 fill-current" />
                                            <span className="font-black text-white text-[11px] uppercase tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
                                        </div>

                                        {restaurant.id !== '_init' && restaurant.discount && (
                                            <Badge variant="destructive" className="absolute top-5 right-5 text-[9px] font-black uppercase tracking-widest px-3 py-1 shadow-lg shadow-primary/20 border-none">
                                                {restaurant.discount}
                                            </Badge>
                                        )}

                                        <div className="absolute bottom-5 left-5 flex items-center gap-2 text-white/90 text-[10px] font-black uppercase tracking-widest bg-primary/90 backdrop-blur-sm px-4 py-1.5 rounded-xl shadow-lg border border-white/10">
                                            <Clock size={12} className="animate-pulse" /> {restaurant.estimatedPrepTime || 25} MINS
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
                                            <span className="text-[10px] font-black uppercase tracking-widest truncate max-w-[150px]">
                                                {restaurant.distance ? `${restaurant.distance.toFixed(1)} km` : 'Local Node'}
                                            </span>
                                        </div>
                                        <div className="size-10 rounded-2xl bg-secondary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                            <ArrowRight size={20} />
                                        </div>
                                    </div>
                                </CardContent>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                            </Card>
                        </Link>
                    );
                }) : (
                    <div className="col-span-full py-32 text-center flex flex-col items-center justify-center py-32 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-40 grayscale">
                        <Utensils size={64} className="text-muted-foreground mb-6" />
                        <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground">No Local Nodes</h3>
                        <p className="mt-2 text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs text-center leading-relaxed px-8">
                            No verified culinary hubs found within your 20km proximity. Adjust your terminal search or move closer to an urban cluster.
                        </p>
                    </div>
                )}
            </div>
        </section>
      </main>

      <div className="md:hidden">
        <BottomNav />
      </div>

      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
            <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                    <Utensils className="text-primary size-6 animate-pulse" /> Eatz Protocol
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">High-Fidelity Culinary Oversight</DialogDescription>
            </DialogHeader>
            <div className="p-8 space-y-8">
                <div className="space-y-6">
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Verified Partners</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every kitchen node in the Eatz network is authorized by our health and quality audit cluster.</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Bike size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Precision Logistics</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Missions are dispatched to elite agents within your immediate node, ensuring thermal integrity and speed.</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Star size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Trust Rating Sync</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Verdicts from the community are synchronized in real-time, locking top-tier Hubs to the top of the grid.</p>
                        </div>
                    </div>
                </div>
                <Button onClick={() => setIsInfoOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge Manifesto</Button>
            </div>
        </DialogContent>
      </Dialog>

      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
}

export default function FoodPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
  
  const { isLoaded, loadError } = useLoadScript({
      googleMapsApiKey: isKeyValid ? apiKey : '',
      libraries
  });

  if (!isKeyValid) {
      return (
          <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
              <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                  <Utensils size={40} />
              </div>
              <div className="space-y-2">
                  <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Culinary Registry Offline</h2>
                  <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                      Eatz discovery requires a valid Google Maps API key. Please initialize your environment to unlock local nodes.
                  </p>
              </div>
              <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                  Sync Hub
              </Button>
          </div>
      );
  }

  if (loadError) return <div className="flex min-h-screen items-center justify-center uppercase font-black text-muted-foreground p-8 text-center bg-background">Map Protocol Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <FoodPageContent />;
}
