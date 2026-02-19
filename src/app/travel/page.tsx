'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser, useDoc, useCollection, useMemoFirebase, useAuth, useFirestore } from '@/firebase';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Bell,
  ChevronDown,
  PlaneTakeoff,
  BedDouble,
  ArrowUpDown,
  PlaneLanding,
  Calendar as CalendarIcon,
  Users,
  Check,
  Search,
  ArrowRight,
  History,
  X,
  Star,
  Map as MapIcon,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Share,
  Car,
  Activity,
  ShieldAlert,
  MapPin,
  Building,
  List,
  Maximize,
  LocateFixed,
  Minus,
  Plus,
  Sun,
  Moon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF, Autocomplete } from '@react-google-maps/api';
import { Badge } from '@/components/ui/badge';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { haversineDistance } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { DateRange } from "react-day-picker";
import { format, addDays } from "date-fns";
import { useToast } from '@/hooks/use-toast';

const TRAVEL_LIBRARIES: ('places')[] = ['places'];

type TravelDeal = {
  id: string;
  type: 'flight' | 'hotel';
  title: string;
  description: string;
  city: string;
  originalPrice?: number;
  discountedPrice: number;
  discountTag?: string;
  imageUrl: string;
  isActive: boolean;
  order: number;
};

type Hotel = {
    id: string;
    name: string;
    address: string;
    category: string;
    rating: number;
    isVerified: boolean;
    status: string;
    location?: { latitude: number; longitude: number };
    photoUrl?: string;
    pricePerNight?: number;
    description?: string;
    amenities?: string[];
};

const HOTEL_FILTER_OPTIONS = [
    { id: 'all', label: 'All Stays' },
    { id: 'hotel', label: 'Hotels' },
    { id: 'motel', label: 'Motels' },
    { id: 'resort', label: 'Resorts' },
    { id: 'villa', label: 'Villas' },
    { id: 'apartment', label: 'Apartments' },
    { id: 'guesthouse', label: 'Guest Houses' },
    { id: 'lodge', label: 'Lodges' },
];

const mapContainerStyle = { width: '100%', height: '100%', borderRadius: '2rem' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const defaultCenter = { lat: 4.04827, lng: 9.70428 };

function TravelPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('Flights');
  const [tripType, setTripType] = useState('Round Trip');
  const [stayType, setStayType] = useState('all');
  const [isHotelMapView, setIsHotelMapView] = useState(false);
  const [hotelSearchTerm, setHotelSearchTerm] = useState('');
  const [selectedMapHotel, setSelectedMapHotel] = useState<Hotel | null>(null);
  const { location: userLocation } = useGeolocation();
  const [address, setAddress] = useState('Locating...');
  const mapRef = useRef<google.maps.Map | null>(null);
  const [isDark, setIsDark] = useState(false);

  // Real-time states for Stay Duration and Occupancy
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(),
    to: addDays(new Date(), 4),
  });
  const [occupancy, setOccupancy] = useState({ adults: 2, children: 0, rooms: 1 });

  const dealsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'travel_deals'), where('isActive', '==', true), orderBy('order', 'asc'));
  }, [firestore]);

  const hotelsRegistryQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'hotels'), where('status', '==', 'active'), limit(50));
  }, [firestore]);

  const { data: allDeals, isLoading: areDealsLoading } = useCollection<TravelDeal>(dealsQuery);
  const { data: rawHotels, isLoading: areHotelsLoading } = useCollection<Hotel>(hotelsRegistryQuery);

  const { deals, hotels } = useMemo(() => {
      const filteredDeals = allDeals?.filter(d => d.id !== '_init') || [];
      const validHotels = rawHotels?.filter(h => h.id !== '_init') || [];
      
      let filteredHotels = validHotels;

      // 1. Category Filter Sync
      if (stayType !== 'all') {
          filteredHotels = filteredHotels.filter(h => h.category === stayType);
      }

      // 2. Search Term Filter
      if (hotelSearchTerm.trim()) {
          const q = hotelSearchTerm.toLowerCase();
          filteredHotels = filteredHotels.filter(h => 
            h.name.toLowerCase().includes(q) || h.address.toLowerCase().includes(q)
          );
      }

      // 3. Geospatial Filter Sync (200km)
      if (userLocation) {
          filteredHotels = filteredHotels.filter(hotel => {
              if (!hotel.location?.latitude || !hotel.location?.longitude) return true;
              return haversineDistance(userLocation, hotel.location) <= 200;
          });
      }

      return {
          deals: filteredDeals.filter(d => d.type === 'flight'),
          hotels: filteredHotels
      };
  }, [allDeals, rawHotels, userLocation, stayType, hotelSearchTerm]);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
    const observer = new MutationObserver(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (userLocation && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: userLocation.latitude, lng: userLocation.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].address_components.find(c => c.types.includes('locality'))?.long_name || 'Cameroon Hub');
        } else {
          setAddress('Cameroon Hub');
        }
      });
    }
  }, [userLocation]);

  const mapOptions = useMemo(() => ({
    disableDefaultUI: true,
    zoomControl: false,
    styles: isDark ? darkMapStyle : [],
  }), [isDark]);

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    const first = names[0] ? names[0].charAt(0) : '';
    const last = names.length > 1 && names[names.length - 1] ? names[names.length - 1].charAt(0) : '';
    return `${first}${last}`.toUpperCase();
  };

  const handleBookHotel = (hotel: Hotel) => {
      router.push(`/checkout?type=Hotel&fare=${hotel.pricePerNight || 45000}&hotelId=${hotel.id}&name=${encodeURIComponent(hotel.name)}`);
  };

  const renderFlightsTab = () => (
    <div key="flights-tab-content" className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-1000">
      <div className="px-6 md:px-0 space-y-8 bg-card/50 backdrop-blur-xl border border-border/50 p-8 rounded-[3rem] shadow-sm">
        <RadioGroup
          value={tripType}
          onValueChange={setTripType}
          className="flex flex-wrap gap-3"
        >
          {['Round Trip', 'One Way', 'Multi-city'].map((type) => (
            <Label
              key={type}
              className={cn(
                'relative h-10 cursor-pointer items-center justify-center rounded-full border border-border/50 px-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all flex',
                tripType === type &&
                  'border-primary bg-primary/10 text-primary shadow-sm'
              )}
            >
              {type}
              <RadioGroupItem value={type} className="sr-only" />
            </Label>
          ))}
        </RadioGroup>

        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative group">
            <PlaneTakeoff className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
            <Input
              className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner"
              placeholder="Origin Terminal"
              defaultValue="LHR London Heathrow"
            />
            <div className="absolute inset-y-0 right-5 flex items-center">
              <Badge variant="outline" className="text-[9px] font-black tracking-widest border-border/50 bg-background/50">LON</Badge>
            </div>
          </div>
          
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 hidden md:flex">
            <Button
              size="icon"
              className="rounded-xl h-12 w-12 border-4 border-background bg-primary text-white shadow-xl hover:rotate-180 transition-transform duration-500"
            >
              <ArrowUpDown className="h-5 w-5" />
            </Button>
          </div>

          <div className="relative group">
            <PlaneLanding className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors size={20}" />
            <Input
              className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner"
              placeholder="Destination Hub"
              defaultValue="JFK New York"
            />
            <div className="absolute inset-y-0 right-5 flex items-center">
              <Badge variant="outline" className="text-[9px] font-black tracking-widest border-border/50 bg-background/50">NYC</Badge>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="relative group flex flex-col gap-2">
            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Launch Schedule</Label>
            <div className="relative">
                <CalendarIcon className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                <Input
                className="pl-14 h-16 text-xs font-black uppercase rounded-2xl bg-secondary/50 border-none shadow-inner"
                readOnly
                value="Oct 12 - Oct 16"
                />
            </div>
          </div>
          <div className="relative group flex flex-col gap-2">
            <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Manifest Capacity</Label>
            <div className="relative">
                <Users className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-primary" />
                <Input
                className="pl-14 h-16 text-xs font-black uppercase rounded-2xl bg-secondary/50 border-none shadow-inner"
                readOnly
                value="1 Adult, Economy"
                />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-1 flex flex-col justify-end">
            <Button className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-2xl shadow-primary/30 active:scale-95 transition-all gap-3">
                <Search size={18} />
                Initialize Search
            </Button>
          </div>
        </div>

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-center justify-between group cursor-pointer active:scale-[0.98] transition-all hover:bg-primary/10">
            <div className="flex items-center gap-5">
                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shadow-sm transition-transform group-hover:scale-110">
                    <Car size={28} />
                </div>
                <div className="flex flex-col">
                    <span className="text-sm font-black uppercase tracking-tighter text-foreground">Integrated Mobility Sync</span>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Auto-dispatch verified Lyft Pilot to origin terminal</span>
                </div>
            </div>
            <div className="size-8 rounded-full border-4 border-background bg-primary flex items-center justify-center shadow-lg">
                <Check className="size-4 text-white stroke-[4px]" />
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-10">
            <div className="flex items-center justify-between px-1">
                <div className="flex flex-col gap-1">
                    <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter">Global Corridor Deals</h3>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified economy escapes</p>
                </div>
                <Button variant="ghost" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-2 group p-0">
                    Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
                </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {deals.map((deal) => (
                    <div
                    key={deal.id}
                    className="relative aspect-[4/5] rounded-[3rem] overflow-hidden group cursor-pointer shadow-xl border border-border/50 bg-card hover:border-primary/30 transition-all duration-700"
                    >
                    <Image
                        src={deal.imageUrl}
                        alt={deal.city}
                        fill
                        className="object-cover transition-transform duration-[3000ms] group-hover:scale-110 opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent"></div>
                    {deal.discountTag && (
                        <div className="absolute top-6 left-6 bg-primary/90 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/10 shadow-2xl">
                        <span className="text-[10px] font-black text-white uppercase tracking-widest">
                            {deal.discountTag}
                        </span>
                        </div>
                    )}
                    <div className="absolute bottom-8 left-8 right-8">
                        <h4 className="text-3xl font-black text-white uppercase tracking-tighter leading-none mb-3">
                        {deal.city}
                        </h4>
                        <p className="text-xs text-white/70 mb-8 line-clamp-2 font-medium leading-relaxed uppercase tracking-widest">
                        {deal.description}
                        </p>
                        <div className="flex items-end justify-between border-t border-white/10 pt-6">
                        <div className="flex flex-col">
                            {deal.originalPrice && (
                            <span className="text-[9px] font-bold text-white/40 line-through tracking-widest uppercase mb-1">
                                ₣{deal.originalPrice.toLocaleString()}
                            </span>
                            )}
                            <span className="text-4xl font-black text-white tracking-tighter leading-none">
                            ₣{deal.discountedPrice.toLocaleString()}
                            </span>
                        </div>
                        <Button
                            size="icon"
                            className="rounded-[1.5rem] size-14 bg-white text-primary hover:bg-primary hover:text-white shadow-2xl transition-all active:scale-90"
                        >
                            <ArrowRight size={28} strokeWidth={3} />
                        </Button>
                        </div>
                    </div>
                    </div>
                ))}
            </div>
        </div>
        
        <div className="lg:col-span-4 space-y-10">
            <section className="bg-primary rounded-[3rem] p-10 text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                <div className="relative z-10 space-y-6">
                    <div className="size-14 rounded-2xl bg-white/20 flex items-center justify-center shadow-xl">
                        <Sparkles size={28} />
                    </div>
                    <h4 className="text-3xl font-black uppercase tracking-tighter leading-[0.9]">ELITE <br/> REWARDS</h4>
                    <p className="text-sm font-medium text-white/80 leading-relaxed uppercase tracking-widest">
                        Every mile synchronized earns 10 Star Points. Redeem for instant wallet credits.
                    </p>
                    <Button variant="secondary" className="w-full h-14 rounded-2xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl hover:scale-[0.98] transition-all">
                        Access Rewards Hub
                    </Button>
                </div>
                <div className="absolute -right-8 -bottom-8 size-48 bg-white/5 rounded-full blur-3xl group-hover:scale-110 transition-transform duration-1000"></div>
            </section>

            <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-inner">
                    <ShieldCheck size={10} className="text-primary" />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Horizon Secure</h4>
                    <p className="text-[10px] text-muted-foreground font-bold leading-relaxed uppercase tracking-widest opacity-60">
                        Global travel protocols are end-to-end synchronized with verified carrier nodes.
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );

  const renderHotelsTab = () => (
    <div key="hotels-tab-content" className="space-y-10 animate-in fade-in duration-1000">
        <div className="px-6 md:px-0 space-y-8 bg-card/50 backdrop-blur-xl border border-border/50 p-8 rounded-[3rem] shadow-sm">
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Asset Classification</Label>
                    <div className="flex bg-secondary/50 p-1 rounded-xl border border-border/50">
                        <button 
                            onClick={() => setIsHotelMapView(false)}
                            className={cn("p-2 rounded-lg transition-all", !isHotelMapView ? "bg-background text-primary shadow-sm" : "text-muted-foreground opacity-40")}
                        >
                            <List size={16} />
                        </button>
                        <button 
                            onClick={() => setIsHotelMapView(true)}
                            className={cn("p-2 rounded-lg transition-all", isHotelMapView ? "bg-background text-primary shadow-sm" : "text-muted-foreground opacity-40")}
                        >
                            <MapIcon size={16} />
                        </button>
                    </div>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                    {HOTEL_FILTER_OPTIONS.map(opt => (
                        <Button
                            key={opt.id}
                            variant={stayType === opt.id ? 'default' : 'secondary'}
                            onClick={() => setStayType(opt.id)}
                            className={cn(
                                "h-10 shrink-0 px-6 rounded-full font-black text-[10px] uppercase tracking-widest transition-all",
                                stayType === opt.id ? "shadow-lg shadow-primary/30 border-none" : "bg-card border border-border/50 text-muted-foreground hover:bg-secondary"
                            )}
                        >
                            {opt.label}
                        </Button>
                    ))}
                </div>
            </div>

             <div className="relative pt-2">
                <div className="relative group">
                    <BedDouble className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={20} />
                    <Input 
                        className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner" 
                        placeholder="Destination Hub (e.g. Douala)" 
                        value={hotelSearchTerm || ""}
                        onChange={(e) => setHotelSearchTerm(e.target.value)}
                    />
                    <div className="absolute inset-y-0 right-5 flex items-center">
                        <Button variant="ghost" size="icon" className="size-12 rounded-xl hover:bg-primary/10 text-primary transition-all">
                            <LocateFixed className="size-6"/>
                        </Button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                 <div className="relative flex flex-col gap-2">
                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Stay Duration</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <div className="relative group cursor-pointer">
                                <CalendarIcon className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-primary"/>
                                <div className="pl-14 h-16 flex items-center text-xs font-black uppercase rounded-2xl bg-secondary/50 border-none shadow-inner">
                                    {dateRange?.from ? (
                                        dateRange.to ? (
                                            <>
                                                {format(dateRange.from, "MMM dd")} - {format(dateRange.to, "MMM dd")}
                                            </>
                                        ) : (
                                            format(dateRange.from, "MMM dd")
                                        )
                                    ) : (
                                        <span>Select Protocol Dates</span>
                                    )}
                                </div>
                            </div>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 rounded-3xl border-none shadow-2xl" align="start">
                            <Calendar
                                initialFocus
                                mode="range"
                                defaultMonth={dateRange?.from}
                                selected={dateRange}
                                onSelect={setDateRange}
                                numberOfMonths={2}
                                className="rounded-3xl"
                            />
                        </PopoverContent>
                    </Popover>
                </div>
                <div className="relative flex flex-col gap-2">
                    <Label className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Occupancy Nodes</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <div className="relative group cursor-pointer">
                                <Users className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-primary"/>
                                <div className="pl-14 h-16 flex items-center text-xs font-black uppercase rounded-2xl bg-secondary/50 border-none shadow-inner">
                                    {occupancy.adults + occupancy.children} Guests, {occupancy.rooms} Room{occupancy.rooms > 1 ? 's' : ''}
                                </div>
                            </div>
                        </PopoverTrigger>
                        <PopoverContent className="w-80 p-6 rounded-[2.5rem] border-border/50 shadow-2xl" align="start">
                            <div className="space-y-6">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Occupancy Manifest</h4>
                                <div className="space-y-4">
                                    {[
                                        { label: 'Adults', key: 'adults', sub: 'Ages 13+' },
                                        { label: 'Children', key: 'children', sub: 'Ages 2-12' },
                                        { label: 'Rooms', key: 'rooms', sub: 'Manifest nodes' }
                                    ].map((item) => (
                                        <div key={item.key} className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-black uppercase tracking-tighter">{item.label}</p>
                                                <p className="text-[8px] font-bold text-muted-foreground uppercase">{item.sub}</p>
                                            </div>
                                            <div className="flex items-center gap-3 bg-secondary/50 rounded-xl p-1 border border-border/50">
                                                <button 
                                                    onClick={() => setOccupancy(prev => ({ ...prev, [item.key]: Math.max(item.key === 'adults' || item.key === 'rooms' ? 1 : 0, prev[item.key as keyof typeof occupancy] - 1) }))}
                                                    className="size-8 rounded-lg bg-background flex items-center justify-center hover:bg-primary hover:text-white transition-all shadow-sm"
                                                >
                                                    <Minus size={14} />
                                                </button>
                                                <span className="w-6 text-center font-black text-xs">{occupancy[item.key as keyof typeof occupancy]}</span>
                                                <button 
                                                    onClick={() => setOccupancy(prev => ({ ...prev, [item.key]: prev[item.key as keyof typeof occupancy] + 1 }))}
                                                    className="size-8 rounded-lg bg-primary text-white flex items-center justify-center hover:bg-red-600 transition-all shadow-lg"
                                                >
                                                    <Plus size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
                <div className="sm:col-span-2 lg:col-span-1 flex flex-col justify-end">
                    <Button 
                        onClick={() => {
                            if (isHotelMapView && mapRef.current && hotels.length > 0) {
                                const bounds = new google.maps.LatLngBounds();
                                hotels.forEach(h => {
                                    if(h.location) bounds.extend({ lat: h.location.latitude, lng: h.location.longitude });
                                });
                                mapRef.current.fitBounds(bounds);
                            }
                            toast({ title: "Scanning Grid...", description: "Identifying authorized hospitality nodes." });
                        }}
                        className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-2xl shadow-primary/30 transition-all active:scale-95 gap-3 group"
                    >
                        <Search size={18} className="group-hover:scale-110 transition-transform" />
                        Scan Hubs
                    </Button>
                </div>
            </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
             <div className="lg:col-span-12 space-y-10">
                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter">
                            {isHotelMapView ? 'Grid Map Intelligence' : 'Elite Hospitality Hubs'}
                        </h3>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified {stayType !== 'all' ? stayType : 'stay'} nodes</p>
                    </div>
                    {!isHotelMapView && (
                        <Button variant="ghost" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-2 group p-0" asChild>
                            <Link href="/travel">Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform"/></Link>
                        </Button>
                    )}
                </div>

                {isHotelMapView ? (
                    <div className="h-[600px] w-full rounded-[3rem] overflow-hidden border border-border/50 shadow-2xl relative">
                        <GoogleMap
                            onLoad={(m) => { mapRef.current = m; }}
                            mapContainerStyle={mapContainerStyle}
                            center={userLocation ? { lat: userLocation.latitude, lng: userLocation.longitude } : defaultCenter}
                            zoom={10}
                            options={mapOptions}
                        >
                            {hotels.map(hotel => (
                                <MarkerF 
                                    key={hotel.id}
                                    position={{ lat: hotel.location?.latitude || 0, lng: hotel.location?.longitude || 0 }}
                                    onClick={() => setSelectedMapHotel(hotel)}
                                    icon={{
                                        url: '/hotel-pin.svg', 
                                        scaledSize: new window.google.maps.Size(40, 40),
                                    }}
                                />
                            ))}

                            {selectedMapHotel && (
                                <InfoWindowF
                                    position={{ lat: selectedMapHotel.location?.latitude || 0, lng: selectedMapHotel.location?.longitude || 0 }}
                                    onCloseClick={() => setSelectedMapHotel(null)}
                                >
                                    <div className="p-3 min-w-[200px] bg-background text-foreground animate-in zoom-in-95 duration-300">
                                        <div className="flex gap-3 mb-3">
                                            <div className="size-12 rounded-xl bg-secondary relative overflow-hidden shrink-0">
                                                <Image src={selectedMapHotel.photoUrl || "https://picsum.photos/seed/hotel/200/200"} alt="" fill className="object-cover"/>
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="font-black text-xs uppercase tracking-tight truncate">{selectedMapHotel.name}</h4>
                                                <div className="flex items-center gap-1 mt-1">
                                                    <Star className="size-3 text-amber-500 fill-current" />
                                                    <span className="text-[10px] font-black">{selectedMapHotel.rating?.toFixed(1) || '4.9'}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-end justify-between border-t border-border/50 pt-3">
                                            <div className="flex flex-col">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase">Settlement</span>
                                                <span className="text-sm font-black text-primary">₣{(selectedMapHotel.pricePerNight || 45000).toLocaleString()}</span>
                                            </div>
                                            <Button size="sm" onClick={() => handleBookHotel(selectedMapHotel)} className="h-8 rounded-lg text-[9px] font-black uppercase tracking-widest px-3">
                                                Book Mission
                                            </Button>
                                        </div>
                                    </div>
                                </InfoWindowF>
                            )}
                        </GoogleMap>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pb-10">
                        {hotels.map(hotel => (
                            <div key={hotel.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[3rem] shadow-sm hover:shadow-2xl overflow-hidden active:scale-[0.99]">
                                <div className="relative aspect-[4/5] w-full overflow-hidden">
                                    <Image 
                                        src={hotel.photoUrl || "https://picsum.photos/seed/hotel/600/800"} 
                                        alt={hotel.name} 
                                        fill 
                                        className="object-cover transition-transform duration-[3000ms] group-hover:scale-110" 
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"></div>
                                    
                                    <div className="absolute top-6 left-6 bg-black/60 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/10 shadow-2xl flex items-center gap-2">
                                        <Star className="text-yellow-400 fill-current h-4 w-4" />
                                        <span className="text-xs font-black text-white uppercase tracking-tighter">{hotel.rating?.toFixed(1) || '4.9'}</span>
                                    </div>

                                    <div className="absolute top-6 right-6">
                                        <Badge className="bg-primary/90 backdrop-blur-md text-white border-none font-black text-[8px] uppercase tracking-widest px-3 h-6 shadow-xl">
                                            {hotel.category || 'Hotel'}
                                        </Badge>
                                    </div>
                                    
                                    <div className="absolute bottom-8 left-8 right-8">
                                        <h4 className="text-2xl font-black text-white uppercase tracking-tighter leading-none mb-3 truncate drop-shadow-xl">{hotel.name}</h4>
                                        <p className="text-xs text-white/70 mb-8 line-clamp-2 font-medium leading-relaxed uppercase tracking-widest drop-shadow-md">{hotel.description || 'Verified luxury hospitality node.'}</p>
                                        <div className="flex items-end justify-between border-t border-white/10 pt-6">
                                            <div className="flex flex-col">
                                                <span className="text-[9px] font-black text-white/40 uppercase tracking-widest mb-1">Per Night Settlement</span>
                                                <span className="text-3xl font-black text-white tracking-tighter leading-none drop-shadow-xl">₣{(hotel.pricePerNight || 45000).toLocaleString()}</span>
                                            </div>
                                            <Button onClick={() => handleBookHotel(hotel)} size="icon" className="rounded-[1.5rem] size-14 bg-white text-primary hover:bg-primary hover:text-white shadow-2xl transition-all active:scale-90">
                                                <ArrowRight size={28} strokeWidth={3} />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                                <div className="absolute -right-10 -bottom-10 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000"></div>
                            </div>
                        ))}
                        {!areHotelsLoading && hotels.length === 0 && (
                            <div className="col-span-full py-20 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                <BedDouble size={64} className="text-muted-foreground mb-6" />
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">No Hubs Matched</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                        {stayType !== 'all' ? `No verified ${stayType} nodes found in this corridor.` : 'No verified hospitality hubs found within your 200km discovery radius.'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
             </div>
        </div>
    </div>
  )

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden bg-background text-foreground font-display max-w-7xl mx-auto border-x border-border/50 shadow-2xl animate-in fade-in duration-1000">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-8 py-6 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/profile" className="relative group active:scale-95 transition-transform shrink-0">
            <div className="size-14 rounded-2xl p-0.5 border-2 border-primary/20 group-hover:border-primary transition-all overflow-hidden shadow-xl">
                <Avatar className="size-full rounded-xl">
                    <AvatarImage src={user?.photoURL ?? ''} alt={user?.displayName ?? 'User'} />
                    <AvatarFallback className="bg-secondary font-black text-primary text-lg">{getInitials(user?.displayName ?? null)}</AvatarFallback>
                </Avatar>
            </div>
            <div className="absolute -bottom-1 -right-1 size-5 bg-green-500 rounded-full border-4 border-background shadow-lg"></div>
          </Link>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mb-1 opacity-60">
              Explorer Node
            </span>
            <div className="group flex cursor-pointer items-center gap-2 overflow-hidden">
              <h2 className="text-xl font-black uppercase tracking-tighter truncate max-w-[120px] md:max-w-none text-foreground">
                {address}
              </h2>
              <ChevronDown className="h-4 w-4 text-primary shrink-0 transition-transform group-hover:translate-y-0.5" />
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="size-12 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground border border-border/50 shadow-sm transition-all" asChild>
                <Link href="/profile/history">
                    <History size={22} />
                </Link>
            </Button>
            <Button variant="ghost" size="icon" className="relative size-12 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground border border-border/50 shadow-sm transition-all" asChild>
                <Link href="/notifications">
                    <Bell size={22} />
                    <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary animate-pulse shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>
                </Link>
            </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-40">
        <div className="px-8 py-12 flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-2">
            <h2 className="text-5xl md:text-7xl font-black uppercase tracking-tighter leading-[0.85] text-foreground">
                {activeTab === 'Flights' ? (
                    <>Global <br/> <span className="text-primary">Corridors</span></>
                ) : (
                    <>Elite <br/> <span className="text-primary">Hospitality</span></>
                )}
            </h2>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-[0.3em] opacity-60 pt-4">Unified Strategic Travel Hub</p>
          </div>
          
          <div className="w-full md:w-auto shrink-0">
            <RadioGroup
                value={activeTab}
                onValueChange={setActiveTab}
                className="flex h-16 w-full md:w-[320px] items-center justify-center rounded-[1.5rem] bg-secondary/30 border border-border/50 p-1.5 shadow-inner"
            >
                <Label
                className={cn(
                    'relative flex h-full grow cursor-pointer items-center justify-center gap-3 rounded-2xl px-4 text-muted-foreground transition-all duration-500 ease-in-out font-black uppercase tracking-widest text-[10px]',
                    activeTab === 'Flights' &&
                    'bg-primary text-white shadow-2xl shadow-primary/30'
                )}
                >
                <PlaneTakeoff size={18} className={cn(activeTab === 'Flights' && "animate-pulse")} />
                Flights
                <RadioGroupItem value="Flights" className="sr-only" />
                </Label>
                <Label
                className={cn(
                    'relative flex h-full grow cursor-pointer items-center justify-center gap-3 rounded-2xl px-4 text-muted-foreground transition-all duration-500 ease-in-out font-black uppercase tracking-widest text-[10px]',
                    activeTab === 'Hotels' &&
                    'bg-primary text-white shadow-2xl shadow-primary/30'
                )}
                >
                <BedDouble size={18} className={cn(activeTab === 'Hotels' && "animate-pulse")} />
                Hotels
                <RadioGroupItem value="Hotels" className="sr-only" />
                </Label>
            </RadioGroup>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-2 md:px-8">
            {activeTab === 'Flights' ? renderFlightsTab() : renderHotelsTab()}
        </div>
        
        <div className="px-8 mt-20 mb-12">
            <div className="flex items-center justify-between mb-8 px-1">
                <h3 className="text-base font-black uppercase tracking-[0.4em] text-muted-foreground opacity-40">Recent Activity Node</h3>
                <Activity size={18} className="text-primary animate-pulse" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="flex items-center bg-secondary/20 p-6 rounded-[2.5rem] border border-border/50 hover:border-primary/30 cursor-pointer group active:scale-[0.98] transition-all duration-500 shadow-sm relative overflow-hidden">
                    <div className="size-14 rounded-2xl bg-background flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary transition-all duration-700 shadow-inner">
                        <History className="text-muted-foreground group-hover:text-white size-6" />
                    </div>
                    <div className="ml-6 flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                            <span className="text-base font-black uppercase tracking-tight text-foreground">LON</span>
                            <ArrowRight className="h-4 w-4 text-primary opacity-40"/>
                            <span className="text-base font-black uppercase tracking-tight text-primary">CDG</span>
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Node • Oct 24 • 1 Adult</p>
                    </div>
                    <ChevronRight className="size-5 text-muted-foreground opacity-20 group-hover:opacity-100 group-hover:text-primary transition-all group-hover:translate-x-1" />
                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                </div>
                 <div className="flex items-center bg-secondary/20 p-6 rounded-[2.5rem] border border-border/50 hover:border-primary/30 cursor-pointer group active:scale-[0.98] transition-all duration-500 shadow-sm relative overflow-hidden">
                    <div className="size-14 rounded-2xl bg-background flex items-center justify-center border border-border/50 group-hover:bg-primary transition-all duration-700 shadow-inner">
                        <BedDouble className="text-muted-foreground group-hover:text-white size-6" />
                    </div>
                    <div className="ml-6 flex-1 min-w-0">
                        <h4 className="text-base font-black uppercase tracking-tight truncate text-foreground">Emirates Stay Node</h4>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Dubai Hub • Nov 12 - Nov 15</p>
                    </div>
                    <ChevronRight className="size-5 text-muted-foreground opacity-20 group-hover:opacity-100 group-hover:text-primary transition-all group-hover:translate-x-1" />
                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                </div>
            </div>
        </div>

      </main>
      
      <div className="md:hidden">
        <BottomNav />
      </div>
    </div>
  );
}

export default function TravelPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: apiKey || '',
    libraries: TRAVEL_LIBRARIES,
  });

  if (loadError) return <div className="flex h-screen items-center justify-center p-12 text-center uppercase font-black text-primary animate-pulse bg-background">Map Protocol Sync Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
        <TravelPageContent />
    </Suspense>
  );
}
