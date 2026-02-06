
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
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
  Calendar,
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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { PromoBanner } from '@/components/dashboard/promo-banner';
import { Badge } from '@/components/ui/badge';
import { collection, query, where, orderBy } from 'firebase/firestore';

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

function TravelPageContent() {
  const router = useRouter();
  const { user } = useUser();
  const firestore = useFirestore();
  const [activeTab, setActiveTab] = useState('Flights');
  const [tripType, setTripType] = useState('Round Trip');
  const [stayType, setStayType] = useState('All Stays');
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating...');

  const dealsQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return query(collection(firestore, 'travel_deals'), where('isActive', '==', true), orderBy('order', 'asc'));
  }, [firestore]);

  const { data: allDeals, isLoading: areDealsLoading } = useCollection<TravelDeal>(dealsQuery);

  const { deals, hotels } = useMemo(() => {
      const filtered = allDeals?.filter(d => d.id !== '_init') || [];
      return {
          deals: filtered.filter(d => d.type === 'flight'),
          hotels: filtered.filter(d => d.type === 'hotel')
      };
  }, [allDeals]);

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].address_components.find(c => c.types.includes('locality'))?.long_name || 'Cameroon Hub');
        } else {
          setAddress('Cameroon Hub');
        }
      });
    }
  }, [location]);

  const getInitials = (displayName: string | null) => {
    if (!displayName) return 'U';
    const names = displayName.split(' ');
    return `${names[0]?.[0] ?? ''}${
      names[names.length - 1]?.[0] ?? ''
    }`.toUpperCase();
  };

  const renderFlightsTab = () => (
    <>
      <div className="px-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
        <RadioGroup
          value={tripType}
          onValueChange={setTripType}
          className="flex flex-wrap gap-2"
        >
          {['Round Trip', 'One Way', 'Multi-city'].map((type) => (
            <Label
              key={type}
              className={cn(
                'relative h-9 cursor-pointer items-center justify-center rounded-full border border-border/50 px-5 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all flex',
                tripType === type &&
                  'border-primary bg-primary/10 text-primary shadow-sm'
              )}
            >
              {type}
              <RadioGroupItem value={type} className="sr-only" />
            </Label>
          ))}
        </RadioGroup>

        <div className="relative flex flex-col gap-3 pt-2">
          <div className="relative group">
            <PlaneTakeoff className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
            <Input
              className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner"
              placeholder="Origin Terminal"
              defaultValue="LHR London Heathrow"
            />
            <div className="absolute inset-y-0 right-4 flex items-center">
              <Badge variant="outline" className="text-[9px] font-black tracking-widest border-border/50 bg-background/50">LON</Badge>
            </div>
          </div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
            <Button
              size="icon"
              className="rounded-xl h-10 w-10 border-4 border-background bg-primary text-white shadow-xl hover:rotate-180 transition-transform duration-500"
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>
          <div className="relative group">
            <PlaneLanding className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
            <Input
              className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner"
              placeholder="Destination Hub"
              defaultValue="JFK New York"
            />
            <div className="absolute inset-y-0 right-4 flex items-center">
              <Badge variant="outline" className="text-[9px] font-black tracking-widest border-border/50 bg-background/50">NYC</Badge>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="relative group flex flex-col gap-1.5">
            <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Schedule</Label>
            <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
                <Input
                className="pl-11 h-14 text-xs font-bold rounded-2xl bg-secondary/50 border-none"
                readOnly
                value="Oct 12 - Oct 16"
                />
            </div>
          </div>
          <div className="relative group flex flex-col gap-1.5">
            <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Manifest</Label>
            <div className="relative">
                <Users className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
                <Input
                className="pl-11 h-14 text-xs font-bold rounded-2xl bg-secondary/50 border-none"
                readOnly
                value="1 Adult, Economy"
                />
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex items-center justify-between group cursor-pointer active:scale-[0.98] transition-all">
            <div className="flex items-center gap-4">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                    <ShieldCheck size={20} />
                </div>
                <div className="flex flex-col">
                    <span className="text-xs font-black uppercase tracking-tighter text-foreground">Mobility Sync</span>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Auto-book ride to terminal</span>
                </div>
            </div>
            <div className="size-6 rounded-full border-2 border-primary bg-primary flex items-center justify-center">
                <Check className="size-3 text-white stroke-[4px]" />
            </div>
        </div>

        <Button className="w-full h-16 rounded-[1.5rem] text-sm font-black uppercase tracking-[0.2em] gap-3 group shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
          <Search className="size-5 group-hover:scale-110 transition-transform" />
          Initialize Search
        </Button>
      </div>

      <div className="px-6 mt-10">
        <PromoBanner />
      </div>

      <div className="flex flex-col gap-6 mt-10">
        <div className="flex items-center justify-between px-6">
          <div className="flex flex-col">
            <h3 className="text-xl font-black uppercase tracking-tighter text-foreground">Global Corridor Deals</h3>
            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified economy escapes</p>
          </div>
          <Link
            href="#"
            className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-1 group"
          >
            Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
        <div className="flex overflow-x-auto no-scrollbar px-6 gap-5 pb-8 snap-x">
          {deals.map((deal) => (
            <div
              key={deal.id}
              className="relative shrink-0 w-72 h-[400px] rounded-[2.5rem] overflow-hidden snap-center group cursor-pointer shadow-2xl border border-border/50 bg-card"
            >
              <Image
                src={deal.imageUrl}
                alt={deal.city}
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-110 opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
              {deal.discountTag && (
                <div className="absolute top-5 left-5 bg-primary/90 backdrop-blur-md px-3 py-1 rounded-xl border border-white/10 shadow-lg">
                  <span className="text-[10px] font-black text-white uppercase tracking-widest">
                    {deal.discountTag}
                  </span>
                </div>
              )}
              <div className="absolute bottom-6 left-6 right-6">
                <h4 className="text-2xl font-black text-white uppercase tracking-tighter leading-none mb-2">
                  {deal.city}
                </h4>
                <p className="text-xs text-white/60 mb-6 line-clamp-2 font-medium leading-relaxed">
                  {deal.description}
                </p>
                <div className="flex items-end justify-between border-t border-white/10 pt-4">
                  <div className="flex flex-col">
                    {deal.originalPrice && (
                      <span className="text-[10px] font-bold text-white/40 line-through tracking-widest uppercase">
                        ₣{deal.originalPrice.toLocaleString()}
                      </span>
                    )}
                    <span className="text-3xl font-black text-white tracking-tighter">
                      ₣{deal.discountedPrice.toLocaleString()}
                    </span>
                  </div>
                  <Button
                    size="icon"
                    className="rounded-2xl h-12 w-12 bg-white text-primary hover:bg-primary hover:text-white shadow-xl transition-all"
                  >
                    <ArrowRight className="h-6 w-6" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {deals.length === 0 && !areDealsLoading && (
              <div className="shrink-0 w-72 h-[400px] rounded-[2.5rem] bg-secondary/30 border border-dashed border-border/50 flex flex-col items-center justify-center p-8 text-center gap-4">
                  <PlaneTakeoff className="size-12 text-muted-foreground opacity-20" />
                  <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Searching for corridors...</p>
              </div>
          )}
        </div>
      </div>
    </>
  );

  const renderHotelsTab = () => (
    <>
        <div className="px-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-700">
            <RadioGroup value={stayType} onValueChange={setStayType} className="flex flex-wrap gap-2">
                {['All Stays', 'Hotels', 'Resorts', 'Villas'].map(type => (
                    <Label key={type} className={cn("relative h-9 cursor-pointer items-center justify-center rounded-full border border-border/50 px-5 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-all flex", stayType === type && "border-primary bg-primary/10 text-primary shadow-sm")}>
                        {type}
                        <RadioGroupItem value={type} className="sr-only"/>
                    </Label>
                ))}
            </RadioGroup>

             <div className="relative pt-2">
                <div className="relative group">
                    <BedDouble className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" size={18} />
                    <Input className="h-16 pl-14 pr-16 text-sm font-bold rounded-2xl bg-secondary/50 border-none shadow-inner text-foreground" placeholder="Destination Hub" defaultValue={address} />
                    <div className="absolute inset-y-0 right-4 flex items-center">
                        <Button variant="ghost" size="icon" className="size-10 rounded-xl hover:bg-white/5 text-primary">
                            <MapIcon className="h-5 w-5"/>
                        </Button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                 <div className="relative flex flex-col gap-1.5">
                    <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Stay Duration</Label>
                    <div className="relative">
                        <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-primary"/>
                        <Input className="pl-11 h-14 text-xs font-bold rounded-2xl bg-secondary/50 border-none text-foreground" readOnly value="Oct 24 - Oct 28"/>
                    </div>
                </div>
                <div className="relative flex flex-col gap-1.5">
                    <Label className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground ml-1">Occupancy</Label>
                    <div className="relative">
                        <Users className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-primary"/>
                        <Input className="pl-11 h-14 text-xs font-bold rounded-2xl bg-secondary/50 border-none text-foreground" readOnly value="2 Guests, 1 Room"/>
                    </div>
                </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/10 flex items-center justify-between group cursor-pointer active:scale-[0.98] transition-all">
                <div className="flex items-center gap-4">
                    <div className="size-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 border border-emerald-500/20">
                        <Car size={20} />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-xs font-black uppercase tracking-tighter text-foreground">Airport Transfer</span>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Auto-dispatch Lyft Pilot</span>
                    </div>
                </div>
                <div className="size-6 rounded-full border-2 border-emerald-500 bg-emerald-500 flex items-center justify-center">
                    <Check className="size-3 text-white stroke-[4px]" />
                </div>
            </div>

             <Button className="w-full h-16 rounded-[1.5rem] text-sm font-black uppercase tracking-[0.2em] gap-3 group mt-2 shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                <Search className="size-5 group-hover:scale-110 transition-transform" />
                Scan Hubs
            </Button>
        </div>

        <div className="px-6 mt-10">
            <PromoBanner />
        </div>
        
        <div className="flex flex-col gap-6 mt-10">
             <div className="flex items-center justify-between px-6 text-foreground">
                <div className="flex flex-col">
                    <h3 className="text-xl font-black uppercase tracking-tighter">Elite Stays</h3>
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">High-fidelity hospitality nodes</p>
                </div>
                <Link href="#" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-1 group">Explore All <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform"/></Link>
             </div>
             <div className="flex overflow-x-auto no-scrollbar px-6 gap-5 pb-8 snap-x">
                {hotels.map(hotel => (
                     <div key={hotel.id} className="relative shrink-0 w-72 h-[400px] rounded-[2.5rem] overflow-hidden snap-center group cursor-pointer shadow-2xl border border-border/50 bg-card">
                        <Image src={hotel.imageUrl} alt={hotel.title} fill className="object-cover transition-transform duration-700 group-hover:scale-110 opacity-80" />
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
                        
                        <div className="absolute top-5 left-5 bg-black/60 backdrop-blur-md px-3 py-1 rounded-xl border border-white/10 shadow-lg flex items-center gap-1.5">
                           <Star className="text-yellow-400 fill-current h-3.5 w-3.5" />
                           <span className="text-[10px] font-black text-white uppercase tracking-tighter">4.9</span>
                        </div>
                        
                        <div className="absolute bottom-6 left-6 right-6">
                             <h4 className="text-2xl font-black text-white uppercase tracking-tighter leading-none mb-2">{hotel.title}</h4>
                             <p className="text-xs text-white/60 mb-6 line-clamp-2 font-medium leading-relaxed">{hotel.description}</p>
                             <div className="flex items-end justify-between border-t border-white/10 pt-4">
                                 <div className="flex flex-col">
                                    <span className="text-[9px] font-black text-white/40 uppercase tracking-widest mb-1">Per Night Hub</span>
                                    <span className="text-3xl font-black text-white tracking-tighter">₣{hotel.discountedPrice.toLocaleString()}</span>
                                 </div>
                                 <Button size="icon" className="rounded-2xl h-12 w-12 bg-white text-primary hover:bg-primary hover:text-white shadow-xl transition-all">
                                    <ArrowRight className="h-6 w-6"/>
                                 </Button>
                             </div>
                        </div>
                    </div>
                ))}
                {hotels.length === 0 && !areDealsLoading && (
                    <div className="shrink-0 w-72 h-[400px] rounded-[2.5rem] bg-secondary/30 border border-dashed border-border/50 flex flex-col items-center justify-center p-8 text-center gap-4">
                        <BedDouble className="size-12 text-muted-foreground opacity-20" />
                        <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">Scouting stays...</p>
                    </div>
                )}
             </div>
        </div>

    </>
  )

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-32 bg-background text-foreground font-display max-w-md mx-auto border-x border-border/50 shadow-2xl animate-in fade-in duration-700">
      <header className="sticky top-0 z-50 flex items-center justify-between bg-background/90 backdrop-blur-md p-6 pb-4 border-b border-border/50">
        <div className="flex items-center gap-4">
          <Avatar className="h-12 w-12 border-2 border-primary/20 shadow-lg">
            <AvatarImage
              src={user?.photoURL ?? ''}
              alt={user?.displayName ?? 'User'}
            />
            <AvatarFallback className="bg-secondary font-black text-primary">{getInitials(user?.displayName ?? null)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-0.5 opacity-60">
              Explorer Node
            </span>
            <div className="group flex cursor-pointer items-center gap-1.5 overflow-hidden">
              <span className="text-sm font-black uppercase tracking-tighter truncate max-w-[120px]">
                {address}
              </span>
              <ChevronDown className="h-3 w-3 text-primary shrink-0 transition-transform group-hover:translate-y-0.5" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="size-11 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground border border-border/50 shadow-sm" asChild>
                <Link href="/profile/history">
                    <History className="size-5" />
                </Link>
            </Button>
            <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary text-foreground border border-border/50 shadow-sm" asChild>
                <Link href="/notifications">
                    <Bell className="size-5" />
                    <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full border-2 border-background bg-primary animate-pulse"></span>
                </Link>
            </Button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar">
        <div className="px-6 py-8">
          <h2 className="text-4xl font-black uppercase tracking-tighter leading-none">
            {activeTab === 'Flights' ? (
                <>Fly the <br/> Horizon</>
            ) : (
                <>Elite <br/> Stays</>
            )}
          </h2>
          <p className="text-xs font-bold text-primary uppercase tracking-widest mt-3 opacity-60">Integrated Travel Protocols</p>
        </div>

        <div className="px-6 pb-8">
          <RadioGroup
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex h-16 w-full items-center justify-center rounded-[1.5rem] bg-secondary/30 border border-border/50 p-1.5 shadow-inner"
          >
            <Label
              className={cn(
                'relative flex h-full grow cursor-pointer items-center justify-center gap-2 rounded-2xl px-2 text-muted-foreground transition-all duration-500 ease-in-out',
                activeTab === 'Flights' &&
                  'bg-primary text-white shadow-xl shadow-primary/30'
              )}
            >
              <PlaneTakeoff size={18} className={cn(activeTab === 'Flights' && "animate-pulse")} />
              <span className="text-xs font-black uppercase tracking-widest">Flights</span>
              <RadioGroupItem value="Flights" className="sr-only" />
            </Label>
            <Label
              className={cn(
                'relative flex h-full grow cursor-pointer items-center justify-center gap-2 rounded-2xl px-2 text-muted-foreground transition-all duration-500 ease-in-out',
                activeTab === 'Hotels' &&
                  'bg-primary text-white shadow-xl shadow-primary/30'
              )}
            >
              <BedDouble size={18} className={cn(activeTab === 'Hotels' && "animate-pulse")} />
              <span className="text-xs font-black uppercase tracking-widest">Hotels</span>
              <RadioGroupItem value="Hotels" className="sr-only" />
            </Label>
          </RadioGroup>
        </div>

        {activeTab === 'Flights' ? renderFlightsTab() : renderHotelsTab()}
        
        <div className="px-6 mt-10 mb-12">
            <div className="flex items-center justify-between mb-6 px-1">
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">Recent Nodes</h3>
                <Sparkles size={14} className="text-primary animate-pulse" />
            </div>
            <div className="flex flex-col gap-3">
                <div className="flex items-center bg-secondary/20 p-4 rounded-[1.5rem] border border-border/50 hover:border-primary/30 cursor-pointer group active:scale-[0.98] transition-all">
                    <div className="size-12 rounded-2xl bg-secondary/50 flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary transition-colors duration-700">
                        <History className="text-muted-foreground group-hover:text-white size-5" />
                    </div>
                    <div className="ml-4 flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-black uppercase tracking-tight">London (LHR)</span>
                            <ArrowRight className="h-3 w-3 text-primary"/>
                            <span className="text-sm font-black uppercase tracking-tight">Paris (CDG)</span>
                        </div>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Oct 24 • 1 Adult • Economy</p>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all" />
                </div>
                 <div className="flex items-center bg-secondary/20 p-4 rounded-[1.5rem] border border-border/50 hover:border-primary/30 cursor-pointer group active:scale-[0.98] transition-all">
                    <div className="size-12 rounded-2xl bg-secondary/50 flex items-center justify-center shrink-0 border border-border/50 group-hover:bg-primary transition-colors duration-700">
                        <BedDouble className="text-muted-foreground group-hover:text-white size-5" />
                    </div>
                    <div className="ml-4 flex-1 min-w-0">
                        <h4 className="text-sm font-black uppercase tracking-tight truncate">Emirates Hub</h4>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Dubai • Nov 12 - Nov 15</p>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:text-primary transition-all" />
                </div>
            </div>
        </div>

      </main>
      <BottomNav />
    </div>
  );
}

export default function TravelPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: apiKey || '',
    libraries: TRAVEL_LIBRARIES,
  });

  if (loadError) return <div className="p-12 text-center uppercase font-black text-primary animate-pulse">Hub Sync Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <TravelPageContent />;
}
