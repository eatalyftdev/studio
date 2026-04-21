'use client';

/**
 * @fileOverview Refined Horizon Food Discovery Hub.
 * Features high-fidelity theme synchronization and tactical kitchen matching.
 * Dynamic layout optimized for discovery velocity and premium aesthetics.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useCollection, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, limit, doc } from 'firebase/firestore';
import Image from 'next/image';
import { 
    Star, 
    ShoppingBag, 
    Search, 
    X, 
    ArrowLeft, 
    MapPin, 
    ChevronDown, 
    History, 
    Bike, 
    Clock, 
    SlidersHorizontal,
    UtensilsCrossed,
    Flame,
    Tag,
    Sparkles,
    CheckCircle2
} from 'lucide-react';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { haversineDistance, cn } from '@/lib/utils';
import { useCart } from '@/context/cart-context';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';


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
    { id: 'All', label: 'All Grid' },
    { id: 'Trending', label: 'Trending', icon: Flame },
    { id: 'Fastest', label: 'Fastest', icon: Clock },
    { id: 'Offers', label: 'Offers', icon: Tag },
    { id: 'Burger', label: 'Burger' },
    { id: 'African', label: 'African' },
    { id: 'Pizza', label: 'Pizza' },
    { id: 'Vegan', label: 'Vegan' },
];

function FoodHubContent() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const { location } = useGeolocation();
    const [address, setAddress] = useState('Locating Terminal...');
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('All');
    const [isDark, setIsDark] = useState(false);
    const { cartCount } = useCart();

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!isUserLoading && !user) router.push('/login');
    }, [isUserLoading, user, router]);

    useEffect(() => {
        if (location && window.google) {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
                if (status === 'OK' && results && results[0]) {
                    const cityComp = results[0].address_components.find(c => 
                        c.types.includes('locality') || c.types.includes('sublocality') || c.types.includes('neighborhood')
                    );
                    setAddress(cityComp?.long_name || results[0].formatted_address.split(',')[0]);
                } else {
                    setAddress('Logistics Hub');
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

    const parcelConfigRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/parcels', 'config');
    }, [firestore]);

    const { data: parcelConfig } = useDoc<any>(parcelConfigRef);
    const { data: vendors, isLoading: areVendorsLoading } = useCollection<Restaurant>(vendorsQuery);
    const { data: trendingItems, isLoading: areItemsLoading } = useCollection<MenuItem>(trendingItemsQuery);

    const deliveryFee = useMemo(() => parcelConfig?.weightTiers?.[0]?.baseFare || 500, [parcelConfig]);
    const deliveryRadiusKm = useMemo(() => parcelConfig?.foodDeliveryRadiusKm || 20, [parcelConfig]);

    const filteredAndSortedRestaurants = useMemo(() => {
        if (!vendors) return [];
        let result = vendors.filter(r => r.id !== '_init');

        if (location) {
            result = result.map(r => {
                if (r.location?.latitude && r.location?.longitude) {
                    return { ...r, distance: haversineDistance(location, r.location) };
                }
                return { ...r, distance: Infinity };
            }).filter(r => r.distance <= deliveryRadiusKm);
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const matchedVendorIds = new Set(trendingItems?.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)).map(i => i.vendorId) || []);
            result = result.filter(r => r.name.toLowerCase().includes(q) || r.slogan?.toLowerCase().includes(q) || r.cuisine?.some(c => c.toLowerCase().includes(q)) || matchedVendorIds.has(r.id));
        }

        if (activeCategory !== 'All') {
            if (activeCategory === 'Trending') result.sort((a, b) => (b.rating || 0) - (a.rating || 0));
            else if (activeCategory === 'Fastest') result.sort((a, b) => (a.estimatedPrepTime || 99) - (b.estimatedPrepTime || 99));
            else if (activeCategory === 'Offers') result = result.filter(r => !!r.discount);
            else result = result.filter(r => r.cuisine?.some(c => c.toLowerCase().includes(activeCategory.toLowerCase())));
        } else {
            result.sort((a, b) => (a.distance || Infinity) - (b.distance || Infinity));
        }

        return result;
    }, [vendors, location, searchQuery, activeCategory, trendingItems, deliveryRadiusKm]);

    const filteredItems = useMemo(() => {
        if (!trendingItems) return [];
        const valid = trendingItems.filter(i => i.id !== '_init');
        if (!searchQuery.trim()) return valid.slice(0, 12);
        const q = searchQuery.toLowerCase();
        return valid.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
    }, [trendingItems, searchQuery]);

    if (isUserLoading || areVendorsLoading || areItemsLoading) return <LoadingSpinner />;

    return (
        <div className="min-h-screen bg-background text-foreground font-body transition-colors duration-700 antialiased flex flex-col items-center">
            
            {/* Immersive Top Bar */}
            <header className="sticky top-0 w-full z-50 bg-background/80 backdrop-blur-2xl border-b border-white/5 flex items-center justify-between px-6 h-20 max-w-5xl mx-auto rounded-b-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.1)] pt-safe">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 shadow-sm active:scale-90 transition-all" onClick={() => router.push('/dashboard')}>
                        <ArrowLeft size={18} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Food</span>
                        <div className="flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer">
                            <MapPin size={12} className="text-primary" />
                            <span className="text-[13px] font-black uppercase tracking-tighter truncate max-w-[150px] text-black dark:text-white">{address}</span>
                            <ChevronDown size={12} className="text-muted-foreground opacity-40" />
                        </div>
                    </div>
                </div>
                
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 active:scale-90 transition-all font-black" onClick={() => router.push('/profile/history')}>
                        <History size={18} />
                    </Button>
                    <Link href="/cart" className="relative group">
                        <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 active:scale-90 transition-all relative">
                            <ShoppingBag size={18} />
                            {cartCount > 0 && (
                                <span className="absolute -top-1 -right-1 size-5 bg-primary text-white text-[10px] font-black rounded-lg flex items-center justify-center border-2 border-background shadow-lg shadow-primary/30 animate-in zoom-in-50">
                                    {cartCount}
                                </span>
                            )}
                        </Button>
                    </Link>
                </div>
            </header>

            <main className="w-full max-w-5xl px-6 pt-8 pb-32 flex flex-col gap-10">
                
                {/* Search Console */}
                <section className="relative group">
                    <div className="absolute inset-0 bg-primary/5 blur-3xl rounded-full opacity-0 group-focus-within:opacity-100 transition-opacity duration-700"></div>
                    <div className="relative bg-surface border border-white/5 rounded-2xl h-16 flex items-center px-5 gap-4 shadow-xl shadow-black/5 focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                        <Search size={20} className="text-muted-foreground opacity-40 shrink-0" />
                        <input 
                            className="bg-transparent border-none outline-none w-full text-sm font-black uppercase tracking-widest placeholder:text-muted-foreground/30 text-black dark:text-white"
                            placeholder="Identify Your Craving..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                        {searchQuery ? (
                            <Button variant="ghost" size="icon" className="size-8 rounded-full" onClick={() => setSearchQuery('')}>
                                <X size={16} />
                            </Button>
                        ) : (
                            <div className="size-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0 border border-primary/20">
                                <SlidersHorizontal size={16} />
                            </div>
                        )}
                    </div>
                </section>

                {/* Discovery Nodes (Categories) */}
                <section className="flex gap-3 overflow-x-auto no-scrollbar py-2 -mx-6 px-6">
                    {categories.map((cat: any) => {
                        const Icon = cat.icon;
                        return (
                            <Button
                                key={cat.id}
                                onClick={() => setActiveCategory(cat.id)}
                                variant={activeCategory === cat.id ? 'default' : 'ghost'}
                                className={cn(
                                    "px-6 h-11 rounded-2xl text-[10px] font-black uppercase tracking-[0.1em] shrink-0 transition-all active:scale-95",
                                    activeCategory === cat.id ? "bg-primary text-white shadow-xl shadow-primary/20" : "bg-surface border border-white/5 text-muted-foreground hover:text-foreground"
                                )}
                            >
                                {Icon && <Icon size={14} className="mr-2" />}
                                {cat.label}
                            </Button>
                        );
                    })}
                </section>

                {/* Performance Grid: Trending */}
                {filteredItems.length > 0 && (
                    <section className="flex flex-col gap-6">
                        <div className="flex justify-between items-end">
                            <div className="flex flex-col gap-1">
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Viral Manifests</span>
                                <h2 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">Trending Now</h2>
                            </div>
                            <Button variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-primary hover:bg-primary/10 rounded-xl px-4 h-9">Global Overview</Button>
                        </div>
                        <div className="flex gap-5 overflow-x-auto no-scrollbar -mx-6 px-6 pb-4">
                            {filteredItems.map(item => (
                                <Link key={item.id} href={`/food/${item.vendorId}`} className="group relative flex-shrink-0 w-72 aspect-[16/10] rounded-[2.5rem] overflow-hidden shadow-2xl shadow-black/10 active:scale-95 transition-all">
                                    <Image 
                                        src={item.imageUrl || `https://placehold.co/600x400/f20d0d/white.png?text=${encodeURIComponent(item.name[0])}`} 
                                        alt={item.name} 
                                        fill 
                                        className="object-cover transition-transform duration-700 group-hover:scale-110"
                                        sizes="300px"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"></div>
                                    <div className="absolute inset-x-6 bottom-6 flex flex-col gap-1">
                                        <Badge className="w-fit bg-primary/20 text-primary border-primary/30 backdrop-blur-md text-[8px] font-black uppercase tracking-widest h-5 px-2 mb-1">
                                            {item.category}
                                        </Badge>
                                        <h3 className="text-white font-black text-lg uppercase tracking-tighter line-clamp-1">{item.name}</h3>
                                        <p className="text-white/60 text-[10px] font-bold tracking-widest leading-none">₣ {item.price.toLocaleString()} PER MANIFEST</p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}

                {/* Fleet Hub: Kitchens */}
                <section className="flex flex-col gap-6">
                    <div className="flex flex-col gap-1">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Fleet Deployment</span>
                        <h2 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">Nearby Kitchen Nodes</h2>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 mt-1">
                            Verified Logistics Protocol within {deliveryRadiusKm} KM
                        </p>
                    </div>

                    <div className="flex flex-col gap-4">
                        {filteredAndSortedRestaurants.length > 0 ? (
                            filteredAndSortedRestaurants.map(restaurant => {
                                const photo = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;
                                return (
                                    <Link key={restaurant.id} href={`/food/${restaurant.id}`} className="relative group bg-surface border border-white/5 rounded-[2.5rem] p-4 flex gap-5 active:scale-[0.98] transition-all duration-500 hover:border-primary/20 hover:shadow-2xl hover:shadow-primary/5">
                                        <div className="size-24 rounded-3xl overflow-hidden shrink-0 border border-white/5 shadow-inner">
                                            <Image src={photo} alt={restaurant.name} width={96} height={96} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                                        </div>
                                        <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                                            <div className="flex justify-between items-start">
                                                <div className="flex flex-col gap-1">
                                                    <h3 className="text-base font-black uppercase tracking-tighter text-black dark:text-white truncate">{restaurant.name}</h3>
                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest truncate opacity-60">
                                                        {restaurant.cuisine?.join(' • ') || 'Culinary Logistics'}
                                                    </p>
                                                </div>
                                                <Badge variant="outline" className="h-6 gap-1 bg-amber-500/10 text-amber-500 border-amber-500/20 text-[10px] font-black rounded-lg">
                                                    <Star size={10} className="fill-current" />
                                                    {restaurant.rating?.toFixed(1) || '5.0'}
                                                </Badge>
                                            </div>

                                            <div className="flex items-center gap-4 flex-wrap">
                                                <div className="flex items-center gap-1.5 text-[9px] font-black text-muted-foreground/60 uppercase tracking-widest">
                                                    <Clock size={12} className="text-primary/60" />
                                                    {restaurant.estimatedPrepTime || 20}–{(restaurant.estimatedPrepTime || 20) + 10} min
                                                </div>
                                                {restaurant.distance != null && (
                                                    <div className="flex items-center gap-1.5 text-[9px] font-black text-muted-foreground/60 uppercase tracking-widest">
                                                        <MapPin size={12} className="text-primary/60" />
                                                        {restaurant.distance.toFixed(1)} KM
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-1.5 bg-primary/5 border border-primary/10 text-primary px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-[0.1em]">
                                                    <Bike size={11} />
                                                    ₣ {deliveryFee.toLocaleString()}
                                                </div>
                                                {restaurant.discount && (
                                                    <div className="bg-green-500/10 border border-green-500/20 text-green-500 text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg">
                                                        {restaurant.discount}
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <div className={cn("size-2 rounded-full", restaurant.status === 'open' ? 'bg-green-500' : 'bg-red-500')} />
                                                    <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground/40">{restaurant.status === 'open' ? 'Online' : 'Offline'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </Link>
                                );
                            })
                        ) : (
                            <div className="py-24 text-center border-2 border-dashed border-white/5 rounded-[3rem] flex flex-col items-center gap-4">
                                <UtensilsCrossed size={48} className="text-muted-foreground/20" />
                                <div className="space-y-1">
                                    <h3 className="text-base font-black uppercase tracking-tighter text-muted-foreground">Grid Node Silent</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground/40 uppercase tracking-widest max-w-[200px]">No kitchen deployment detected in your current geospatial sector.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>
        </div>
    );
}

export default function FoodPage() {
    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });
    
    if (!isLoaded) return <LoadingSpinner />;
    return <FoodHubContent />;
}
