'use client';

/**
 * @fileOverview Horizon Premium Handyman Service Hub.
 * Fully dynamic architecture synchronized with the live professional registry.
 */

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Handyman, ServiceCategory } from '@/lib/handyman-types';
import { 
    ArrowLeft, 
    Check, 
    Star, 
    Edit, 
    Bolt, 
    Hammer, 
    Wrench, 
    Paintbrush, 
    Clock, 
    MapPin, 
    ShieldCheck, 
    ArrowRight,
    Activity,
    Sparkles,
    Scissors,
    User,
    Briefcase,
    Quote,
    Eye,
    Shield,
    ShieldAlert,
    Info,
    CheckCircle2,
    Phone,
    MessageSquare
} from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const serviceCategories: ServiceCategory[] = [
  { id: 'plumbing', label: 'Plumbing', icon: Wrench },
  { id: 'electrical', label: 'Electrical', icon: Bolt },
  { id: 'carpentry', label: 'Carpentry', icon: Hammer },
  { id: 'repair', label: 'General Repair', icon: Wrench },
  { id: 'painting', label: 'Painting', icon: Paintbrush },
  { id: 'barber', label: 'Barber', icon: Scissors },
  { id: 'nailtech', label: 'Nail Tech', icon: Sparkles },
  { id: 'hairstylist', label: 'Hair Stylist', icon: User },
  { id: 'tailor', label: 'Tailor', icon: Scissors },
  { id: 'mechanic', label: 'Mechanic', icon: Wrench },
];

const timeSlots = ['08:00 - 10:00', '10:00 - 12:00', '13:00 - 15:00', '15:00 - 17:00'];

const generateDates = () => {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(new Date(), i);
    dates.push({
      day: format(date, 'EEE'),
      date: format(date, 'd'),
      fullDate: date,
    });
  }
  return dates;
};

const libraries: ('places')[] = ['places'];

function HandymanPageContent() {
  const { user } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  
  const [address, setAddress] = useState('Locating Terminal...');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory['id']>('repair');
  const [description, setDescription] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState('10:00 - 12:00');
  const [selectedHandymanId, setSelectedHandymanId] = useState<string | null>(searchParams.get('proId'));
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'dark';
    setIsDark(theme === 'dark');
  }, []);

  const dates = useMemo(generateDates, []);

  const handymenQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handymen'), where('specialty', '==', selectedCategory));
  }, [firestore, selectedCategory]);

  const { data: handymen, isLoading: handymenLoading } = useCollection<Handyman>(handymenQuery);

  const selectedHandyman = useMemo(() => {
      return handymen?.find(h => h.id === selectedHandymanId) || null;
  }, [handymen, selectedHandymanId]);

  useEffect(() => {
    if (location && window.google && address === 'Locating Terminal...') {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].formatted_address);
        } else {
          setAddress('Current Hub Node');
        }
      });
    }
  }, [location, address]);

  const handleBooking = () => {
    if (!selectedHandyman) {
        toast({ variant: 'destructive', title: 'Asset Required', description: 'Please select a professional node.' });
        return;
    }
    if (!description) {
        toast({ variant: 'destructive', title: 'Manifest Required', description: 'Please detail the technical problem.' });
        return;
    }

    const params = new URLSearchParams({
        type: 'Handyman',
        proId: selectedHandyman.id,
        category: selectedCategory,
        desc: description,
        addr: address,
        date: selectedDate.toISOString(),
        time: selectedTime,
        fare: (selectedHandyman.ratePerHour * 2).toString() // Basic 2-hour estimate
    });

    router.push(`/checkout?${params.toString()}`);
  }

  const estimate = selectedHandyman ? (selectedHandyman.ratePerHour * 2) : 0;

  return (
    <div className={cn("flex min-h-screen flex-col font-display text-foreground max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 selection:bg-primary selection:text-white pb-32 transition-colors", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Horizon Services</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none">FixHub Terminal</h1>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50" onClick={() => setIsInfoOpen(true)}>
                <Info size={20} />
            </Button>
            <Badge variant="outline" className="hidden sm:flex h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                <ShieldCheck size={12} className="mr-2" /> Protocol Guard Active
            </Badge>
        </div>
      </header>

      <main className="flex-1 w-full p-6 md:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            
            <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                <section className="space-y-6">
                    <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Service <br/> <span className="text-primary">Taxonomy</span></h2>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                        {serviceCategories.map(cat => (
                        <Button
                            key={cat.id}
                            variant={selectedCategory === cat.id ? 'default' : 'secondary'}
                            onClick={() => { setSelectedCategory(cat.id); setSelectedHandymanId(null); }}
                            className={cn(
                                "h-14 shrink-0 px-8 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 group",
                                selectedCategory === cat.id ? "shadow-xl shadow-primary/30 border-none" : "bg-card border border-border/50 hover:border-primary/30"
                            )}
                        >
                            <cat.icon className={cn("mr-3 size-5 transition-transform group-hover:scale-110", selectedCategory !== cat.id && "text-primary")} />
                            <span>{cat.label}</span>
                        </Button>
                        ))}
                    </div>
                </section>

                <section className="space-y-4">
                    <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Geospatial Sync</h3>
                    <div className="relative group">
                        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-primary size-5" />
                        <Input 
                            className="h-16 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all text-foreground"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                        />
                    </div>
                </section>

                <section className="space-y-4">
                    <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Mission Requirement</h3>
                    <div className="relative group">
                        <Textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="w-full resize-none rounded-[2.5rem] bg-secondary/50 border-none shadow-inner p-8 text-sm font-medium leading-relaxed min-h-[180px] focus:ring-1 focus:ring-primary/20 placeholder:text-muted-foreground/30 transition-all text-foreground"
                            placeholder="Detailed description of the technical shift required..."
                        />
                    </div>
                </section>

                <section className="space-y-6">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Temporal Hub</h3>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                        {dates.map((d, i) => (
                        <div
                            key={i}
                            onClick={() => setSelectedDate(d.fullDate)}
                            className={cn(
                            'flex flex-col items-center justify-center min-w-[85px] h-[110px] rounded-[2rem] border-2 transition-all duration-500 cursor-pointer active:scale-95',
                            format(selectedDate, 'd') === d.date 
                                ? 'bg-primary border-primary text-white shadow-xl shadow-primary/30' 
                                : 'bg-card border-border/50 text-muted-foreground hover:border-primary/30'
                            )}
                        >
                            <span className={cn('text-[9px] font-black uppercase tracking-widest mb-1', format(selectedDate, 'd') === d.date ? 'opacity-80' : 'opacity-40')}>{d.day}</span>
                            <span className="text-2xl font-black tracking-tighter">{d.date}</span>
                        </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {timeSlots.map(slot => (
                        <Button
                            key={slot}
                            variant={selectedTime === slot ? 'default' : 'secondary'}
                            onClick={() => setSelectedTime(slot)}
                            className={cn('h-14 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all')}
                        >
                            {slot}
                        </Button>
                        ))}
                    </div>
                </section>
            </div>

            <div className="lg:col-span-5 space-y-12">
                <div className="lg:sticky lg:top-28 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <section className="space-y-6">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Elite Technicians</h3>
                            <div className="flex items-center gap-2">
                                <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                                <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Roster</span>
                            </div>
                        </div>
                        
                        <div className="flex flex-col gap-4">
                            {handymenLoading ? (
                                <div className="p-10 flex justify-center"><LoadingSpinner /></div>
                            ) : handymen && handymen.filter(p => p.id !== '_init').length > 0 ? (
                                handymen.filter(p => p.id !== '_init').map(pro => (
                                    <div
                                        key={pro.id}
                                        onClick={() => setSelectedHandymanId(pro.id)}
                                        className={cn(
                                            'relative group flex flex-col gap-6 p-6 rounded-[2.5rem] bg-card border-2 transition-all duration-700 cursor-pointer overflow-hidden active:scale-[0.98]',
                                            selectedHandymanId === pro.id ? 'border-primary shadow-2xl shadow-primary/10' : 'border-border/50 hover:border-primary/30'
                                        )}
                                    >
                                        <div className="flex items-center gap-5 relative z-10">
                                            <Avatar className="size-20 border-2 border-primary/20 p-0.5 rounded-[1.5rem] shadow-xl">
                                                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                                <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{pro.firstName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div className="flex flex-1 min-w-0">
                                                <h4 className="text-xl font-black uppercase tracking-tighter truncate leading-none mb-2 text-foreground">{pro.firstName} {pro.lastName}</h4>
                                                <div className="flex items-center gap-3">
                                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                                        <Star className="size-3 fill-current" />
                                                        <span>{pro.rating}</span>
                                                    </div>
                                                    <span className="text-[9px] font-black uppercase tracking-widest opacity-60">({pro.jobsCompleted} Jobs)</span>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-2xl font-black tracking-tighter text-foreground">₣{pro.ratePerHour.toLocaleString()}</p>
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">PER HOUR</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between pt-4 border-t border-border/10 relative z-10 gap-2">
                                            <Button variant="ghost" className="h-10 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all px-3 shrink-0" asChild>
                                                <Link href={`/handyman/${pro.id}/portfolio`}><Eye className="size-3.5 mr-1.5" /> Portfolio</Link>
                                            </Button>
                                            <div className="flex items-center gap-2">
                                                <Button
                                                    variant="outline"
                                                    size="icon"
                                                    className="size-10 rounded-xl border-border/50 hover:bg-primary/5 hover:border-primary/30 active:scale-90 transition-all shrink-0"
                                                    onClick={(e) => { e.stopPropagation(); router.push(`/handyman/${pro.id}/portfolio`); }}
                                                    title="Message Professional"
                                                >
                                                    <MessageSquare size={15} className="text-primary" />
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="icon"
                                                    className="size-10 rounded-xl border-border/50 hover:bg-primary/5 hover:border-primary/30 active:scale-90 transition-all shrink-0"
                                                    asChild
                                                    onClick={(e) => e.stopPropagation()}
                                                    title="Call Professional"
                                                >
                                                    <a href={`tel:${pro.phoneNumber || ''}`}>
                                                        <Phone size={15} className="text-primary" />
                                                    </a>
                                                </Button>
                                                <div className={cn('size-10 rounded-xl border-2 flex items-center justify-center transition-all shrink-0', selectedHandymanId === pro.id ? 'border-primary bg-primary text-white shadow-lg' : 'border-border/50 text-transparent')}>
                                                    <Check size={18} strokeWidth={3} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                    <Activity size={40} className="text-muted-foreground" />
                                    <p className="text-[10px] font-black uppercase tracking-[0.3em]">No Pros Synchronized</p>
                                </div>
                            )}
                        </div>
                    </section>

                    <section className="bg-primary rounded-[2.5rem] p-8 text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                        <div className="relative z-10 space-y-8">
                            <div className="flex justify-between items-start">
                                <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center"><Sparkles size={24} /></div>
                                <div className="text-right">
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Manifest Estimate</span>
                                    <h2 className="text-4xl font-black tracking-tighter">₣{estimate.toLocaleString()}</h2>
                                </div>
                            </div>
                            
                            <Button 
                                onClick={handleBooking} 
                                disabled={!selectedHandyman} 
                                className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl shadow-xl flex items-center justify-between px-8 transition-all active:scale-[0.98] group/btn overflow-hidden relative"
                            >
                                <span className="relative z-10 tracking-[0.2em] uppercase text-xs">INITIATE MISSION</span>
                                <ArrowRight size={20} className="transition-transform group-hover/btn:translate-x-1" />
                            </Button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
      </main>

      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className={cn("max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
            <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                    <Wrench className="text-primary size-6 animate-pulse" /> FixHub Protocol
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">High-Precision Technical Solutions</DialogDescription>
            </DialogHeader>
            <div className="p-8 space-y-8">
                <div className="space-y-6">
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Verified Professionals</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every technician node in the FixHub network undergoes a comprehensive credential and background audit.</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><CheckCircle2 size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Guaranteed Results</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Missions are synchronized with the national grid, providing end-to-end transparent tracking and professional assurance.</p>
                        </div>
                    </div>
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Activity size={20}/></div>
                        <div>
                            <h4 className="font-black text-sm uppercase tracking-tighter">Live Support Sync</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Real-time chat coordination between families and pros ensures every node is aligned throughout the mission duration.</p>
                        </div>
                    </div>
                </div>
                <Button onClick={() => setIsInfoOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge Manifesto</Button>
            </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function HandymanPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: isKeyValid ? apiKey : '',
    libraries,
  });

  if (!isKeyValid) {
      return (
          <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center gap-6 bg-[#070707]">
              <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                  <Wrench size={40} />
              </div>
              <div className="space-y-2">
                  <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Technical Manifest Offline</h2>
                  <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                      FixHub discovery requires a valid Google Maps API key. Please initialize your environment to activate the registry.
                  </p>
              </div>
              <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                  Re-initialize Hub
              </Button>
          </div>
      );
  }

  if (loadError) return <div className="p-20 text-center uppercase font-black text-primary animate-pulse">Critical Map Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
        <HandymanPageContent />
    </Suspense>
  );
}
