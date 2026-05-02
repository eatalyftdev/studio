'use client';

/**
 * @fileOverview High-Fidelity Hospitality Hub.
 * Dedicated terminal for hotel discovery and stay manifest initialization.
 * Featuring 200km geospatial sync and Horizon 2.0 premium design.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, where, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { 
    ArrowLeft, 
    Search, 
    MapPin, 
    ChevronDown, 
    X,
    Star,
    BedDouble,
    Activity,
    ShieldCheck,
    Info,
    ArrowRight,
    SlidersHorizontal,
    History,
    Calendar,
    Wifi,
    Waves,
    Car,
    Clock,
    CheckCircle2,
    Heart
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import { format, addDays } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Head from 'next/head';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { haversineDistance } from '@/lib/utils';
import { useLoadScript } from '@react-google-maps/api';

const libraries: ('places')[] = ['places'];

type Hotel = {
  id: string;
  name: string;
  address: string;
  city?: string;
  category: string;
  rating: number;
  isVerified: boolean;
  status: string;
  location?: { latitude: number; longitude: number };
  photoUrl?: string;
  pricePerNight?: number;
  amenities?: string[];
};

const HOTEL_CATEGORIES = [
  { id: 'all',        label: 'All',         icon: '🏠' },
  { id: 'hotel',      label: 'Hotels',      icon: '🏨' },
  { id: 'guesthouse', label: 'Guesthouses', icon: '🏡' },
  { id: 'motel',      label: 'Motels',      icon: '🛏️' },
  { id: 'resort',     label: 'Resorts',     icon: '🌴' },
  { id: 'lodge',      label: 'Lodges',      icon: '⛰️' },
  { id: 'apartment',  label: 'Apartments',  icon: '🏢' },
] as const;

const TOP_TOWNS = [
  { id: 'douala',    name: 'Douala' },
  { id: 'yaounde',   name: 'Yaoundé' },
  { id: 'limbe',     name: 'Limbe' },
  { id: 'kribi',     name: 'Kribi' },
  { id: 'buea',      name: 'Buea' },
  { id: 'bamenda',   name: 'Bamenda' },
  { id: 'bafoussam', name: 'Bafoussam' },
] as const;

const FAVORITES_STORAGE_KEY = 'eatalyft_hotel_favorites';

const amenityIcons: Record<string, any> = {
    wifi: Wifi,
    pool: Waves,
    parking: Car,
};

function HotelDiscoveryContent() {
    const router = useRouter();
    const pathname = usePathname();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { location } = useGeolocation();
    const [address, setAddress] = useState('Locating Node...');
    const [searchQuery, setSearchQuery] = useState('');
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [activeCategory, setActiveCategory] = useState<typeof HOTEL_CATEGORIES[number]['id']>('all');
    const [activeTown, setActiveTown] = useState<string | null>(null);
    const [favorites, setFavorites] = useState<Set<string>>(new Set());

    // Hydrate favorites from localStorage
    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
            if (raw) setFavorites(new Set(JSON.parse(raw)));
        } catch {}
    }, []);

    const toggleFavorite = (hotelId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setFavorites(prev => {
            const next = new Set(prev);
            if (next.has(hotelId)) next.delete(hotelId);
            else next.add(hotelId);
            try { window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...next])); } catch {}
            return next;
        });
    };

    const hotelsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'hotels'), 
            where('status', '==', 'active'),
            limit(50)
        );
    }, [firestore]);

    const { data: hotels, isLoading } = useCollection<Hotel>(hotelsQuery);

    useEffect(() => {
        if (!isUserLoading && !user) router.replace('/login?next=' + encodeURIComponent(pathname));
    }, [user, isUserLoading, router]);

    useEffect(() => {
        if (location && window.google) {
            const geocoder = new window.google.maps.Geocoder();
            geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
                if (status === 'OK' && results && results[0]) {
                    setAddress(results[0].address_components.find(c => c.types.includes('locality'))?.long_name || 'Cameroon Hub');
                }
            });
        }
    }, [location]);

    const displayHotels = useMemo(() => {
        if (!hotels) return [] as Array<Hotel & { _distanceKm?: number }>;
        let filtered: Array<Hotel & { _distanceKm?: number }> = hotels.filter(h => h.id !== '_init');

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(h => h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q));
        }

        if (activeCategory !== 'all') {
            filtered = filtered.filter(h => (h.category || '').toLowerCase() === activeCategory);
        }

        if (activeTown) {
            const town = activeTown.toLowerCase();
            filtered = filtered.filter(h =>
                (h.city || '').toLowerCase().includes(town) ||
                (h.address || '').toLowerCase().includes(town)
            );
        }

        if (location) {
            filtered = filtered
                .map(h => {
                    if (!h.location?.latitude) return h;
                    const dist = haversineDistance(location, h.location);
                    return { ...h, _distanceKm: dist };
                })
                .filter(h => h._distanceKm === undefined || h._distanceKm <= 200);
        }

        return filtered.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }, [hotels, searchQuery, activeCategory, activeTown, location]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 overflow-hidden text-foreground pb-32">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 shrink-0">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-center justify-between w-full md:w-auto gap-6">
                        <div className="flex items-center gap-4">
                            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-95 transition-all" onClick={() => router.push('/dashboard')}>
                                <ArrowLeft size={20} />
                            </Button>
                            <div className="flex flex-col">
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Hospitality Hub</span>
                                <div className="flex items-center gap-2 group cursor-pointer">
                                    <MapPin size={12} className="text-primary" />
                                    <h2 className="text-sm font-black uppercase tracking-tighter truncate max-w-[150px] md:max-w-[300px]">
                                        {address}
                                    </h2>
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50" onClick={() => setIsInfoOpen(true)}>
                                <Info size={20} />
                            </Button>
                            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50 transition-all shadow-sm" asChild>
                                <Link href="/profile/history"><History size={20} /></Link>
                            </Button>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 w-full md:max-w-2xl">
                        <div className="relative group flex-1">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input 
                                className="h-14 pl-12 pr-12 rounded-2xl bg-secondary/50 border-none shadow-inner font-black uppercase tracking-widest text-[10px] focus-visible:ring-1 focus-visible:ring-primary/20 transition-all text-foreground" 
                                placeholder="SEARCH STAY NODES..." 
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
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto w-full p-6 md:p-10 space-y-12 overflow-y-auto no-scrollbar pb-32">
                {/* Category pills */}
                <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Categories</h4>
                        {activeCategory !== 'all' && (
                            <button onClick={() => setActiveCategory('all')} className="text-[10px] font-black uppercase tracking-widest text-primary">Clear</button>
                        )}
                    </div>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
                        {HOTEL_CATEGORIES.map(cat => {
                            const active = activeCategory === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    onClick={() => setActiveCategory(cat.id)}
                                    className={cn(
                                        "shrink-0 h-12 px-5 rounded-2xl border font-black uppercase text-[10px] tracking-widest transition-all flex items-center gap-2 active:scale-95",
                                        active
                                            ? "bg-primary text-primary-foreground border-primary shadow-md"
                                            : "bg-secondary/50 text-foreground border-border/50 hover:border-primary/40"
                                    )}
                                >
                                    <span className="text-base leading-none">{cat.icon}</span>
                                    {cat.label}
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Top towns */}
                <section className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Top Towns</h4>
                        {activeTown && (
                            <button onClick={() => setActiveTown(null)} className="text-[10px] font-black uppercase tracking-widest text-primary">Clear</button>
                        )}
                    </div>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
                        {TOP_TOWNS.map(town => {
                            const active = activeTown === town.name;
                            return (
                                <button
                                    key={town.id}
                                    onClick={() => setActiveTown(active ? null : town.name)}
                                    className={cn(
                                        "shrink-0 h-12 px-5 rounded-2xl border font-black uppercase text-[10px] tracking-widest transition-all flex items-center gap-2 active:scale-95",
                                        active
                                            ? "bg-foreground text-background border-foreground shadow-md"
                                            : "bg-secondary/30 text-foreground border-border/50 hover:border-primary/40"
                                    )}
                                >
                                    <MapPin size={12} />
                                    {town.name}
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="space-y-10">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter leading-none">Elite Stays</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">
                                {displayHotels.length} verified property {displayHotels.length === 1 ? 'node' : 'nodes'} within 200km
                            </p>
                        </div>
                        <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase border-primary/20 text-primary bg-primary/5 tracking-widest animate-pulse">
                            <Activity size={14} className="mr-2" /> Grid Active
                        </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pb-10">
                        {displayHotels.length > 0 ? displayHotels.map(hotel => {
                            const photoUrl = hotel.photoUrl || "https://picsum.photos/seed/" + hotel.id + "/600/800";
                            const isFav = favorites.has(hotel.id);
                            const distanceLabel =
                                typeof hotel._distanceKm === 'number'
                                    ? hotel._distanceKm < 1
                                        ? `${Math.round(hotel._distanceKm * 1000)} m`
                                        : `${hotel._distanceKm.toFixed(1)} km`
                                    : null;
                            return (
                                <div key={hotel.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[3rem] shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.99] cursor-pointer" onClick={() => router.push(`/travel/hotel/${hotel.id}`)}>
                                    <div className="relative aspect-[4/5] w-full overflow-hidden">
                                        <Image 
                                            src={photoUrl} 
                                            alt={hotel.name} 
                                            fill 
                                            className="object-cover transition-transform duration-3000 group-hover:scale-110" 
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"></div>
                                        <div className="absolute top-6 left-6 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/10 shadow-2xl flex items-center gap-2">
                                            <Star className="text-yellow-400 fill-current h-4 w-4" />
                                            <span className="text-xs font-black text-white uppercase tracking-tighter">{hotel.rating?.toFixed(1) || '4.9'}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => toggleFavorite(hotel.id, e)}
                                            aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                                            className={cn(
                                                "absolute top-6 right-6 size-11 rounded-2xl backdrop-blur-md border shadow-2xl flex items-center justify-center transition-all active:scale-90",
                                                isFav
                                                    ? "bg-red-500/90 border-red-300/50 text-white"
                                                    : "bg-black/50 border-white/10 text-white hover:bg-black/70"
                                            )}
                                        >
                                            <Heart className={cn("h-5 w-5", isFav && "fill-current")} />
                                        </button>
                                        {distanceLabel && (
                                            <div className="absolute top-20 right-6 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-white/10 shadow-2xl flex items-center gap-1.5">
                                                <MapPin className="h-3 w-3 text-primary" />
                                                <span className="text-[10px] font-black text-white uppercase tracking-tighter">{distanceLabel}</span>
                                            </div>
                                        )}
                                        <div className="absolute bottom-8 left-8 right-8">
                                            <Badge className="bg-primary text-white border-none font-black text-[8px] uppercase tracking-widest px-3 h-6 mb-4">{hotel.category}</Badge>
                                            <h4 className="text-2xl font-black text-white uppercase tracking-tighter leading-none mb-3 truncate drop-shadow-xl">{hotel.name}</h4>
                                            <div className="flex items-end justify-between border-t border-white/10 pt-6">
                                                <div className="flex flex-col">
                                                    <span className="text-[8px] font-black text-white/40 uppercase tracking-widest mb-1">Nightly Settlement</span>
                                                    <span className="text-3xl font-black text-white tracking-tighter leading-none drop-shadow-xl">₣{(hotel.pricePerNight || 45000).toLocaleString()}</span>
                                                </div>
                                                <div className="size-14 rounded-[1.5rem] bg-white text-primary flex items-center justify-center shadow-2xl group-hover:translate-x-1 transition-transform">
                                                    <ArrowRight size={28} strokeWidth={3} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="col-span-full py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                <BedDouble size={64} className="text-muted-foreground mb-6" />
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Empty</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed text-center">
                                        No authorized stay nodes found within your 200km corridor.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
                <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <BedDouble className="text-primary size-6 animate-pulse" /> Stay Protocol
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Verified Hospitality Framework</DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-8">
                        <div className="space-y-6">
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Certified Hubs</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every hotel node in the registry is verified by our administrative cluster for safety and elite service standards.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Activity size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Live Inventory Sync</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Room availability is synchronized in real-time. Secure your reservation instantly via EataPay.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><CheckCircle2 size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Mission Assurance</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">All stay manifests are logged and protected by the platform's insurance protocol for your peace of mind.</p>
                                </div>
                            </div>
                        </div>
                        <Button onClick={() => setIsInfoOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge manifesto</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function HotelsDiscoveryPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey || '', libraries });
  if (loadError) return <div className="flex h-screen items-center justify-center p-12 text-center uppercase font-black text-primary animate-pulse bg-background">Map Protocol Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;
  return <HotelDiscoveryContent />;
}
