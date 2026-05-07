'use client';

/**
 * @fileOverview Horizon Premium Care Service Hub.
 * Fully dynamic architecture synchronized with the live caregiver registry.
 */

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser, useDoc, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
import { addDays, format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { 
    ArrowLeft, 
    Sparkles, 
    Baby, 
    Check, 
    Star, 
    Calendar, 
    ArrowRight, 
    X,
    Clock,
    Activity,
    ShieldCheck,
    Info,
    MapPin,
    Zap,
    Briefcase,
    CheckCircle2,
    ShieldAlert,
    User,
    Scissors,
    Utensils,
    Hammer,
    Bolt,
    Wrench,
    Paintbrush,
    Heart,
    Smartphone,
    Phone,
    MessageSquare
} from 'lucide-react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const serviceTypes = [
    { id: 'cleaning', label: 'Cleaning', icon: Sparkles, color: 'text-blue-500' },
    { id: 'nanny', label: 'Nanny', icon: Baby, color: 'text-primary' }
];

const timeSlots = ['09:00', '10:00', '11:00', '13:00'];

const generateDates = () => {
  const dates = [];
  for (let i = 0; i < 5; i++) {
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

function NannyPageContent() {
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { location } = useGeolocation();
    const [address, setAddress] = useState('Locating Node...');
    const [service, setService] = useState('cleaning');
    const [duration, setDuration] = useState(4);
    const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);
    
    const dates = useMemo(generateDates, []);
    const [selectedDate, setSelectedDate] = useState(dates[0].fullDate);
    const [selectedTime, setSelectedTime] = useState('10:00');

    const nanniesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'nannies'), where('serviceType', 'in', [service, 'both']));
    }, [firestore, service]);

    const { data: providers, isLoading: nanniesLoading } = useCollection<any>(nanniesQuery);

    const selectedProvider = useMemo(() => {
        return providers?.find(p => p.id === selectedProviderId) || null;
    }, [providers, selectedProviderId]);

    useEffect(() => {
        if (location && window.google && address === 'Locating Node...') {
          const geocoder = new window.google.maps.Geocoder();
          geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
            if (status === 'OK' && results && results[0]) {
              setAddress(results[0].formatted_address);
            } else {
              setAddress('Active Hub Terminal');
            }
          });
        }
      }, [location, address]);

    const handleBooking = () => {
        if (!selectedProvider) {
            toast({ variant: 'destructive', title: 'Professional Node Required', description: 'Please select an available provider.' });
            return;
        }

        const params = new URLSearchParams({
            type: 'Nanny',
            proId: selectedProvider.id,
            category: service,
            addr: address,
            date: selectedDate.toISOString(),
            time: selectedTime,
            fare: (duration * (selectedProvider?.rates?.standard || selectedProvider?.ratePerHour || 0)).toString()
        });

        router.push(`/checkout?${params.toString()}`);
    }

    const estimate = duration * (selectedProvider?.rates?.standard || selectedProvider?.ratePerHour || 0);

    return (
        <div className={cn("flex min-h-screen flex-col font-display text-foreground max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 transition-colors selection:bg-primary selection:text-white pb-32", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-95 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Horizon Care</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">CareHub Terminal</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 border border-border/50" onClick={() => setIsInfoOpen(true)}>
                        <Info size={20} />
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                        <ShieldCheck size={12} className="mr-2" /> 100% Verified Nodes
                    </Badge>
                </div>
            </header>

            <main className="flex-1 w-full p-6 md:p-10 lg:p-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    
                    <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Care <br/> <span className="text-primary">Classification</span></h2>
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center border border-border/50">
                                    <Activity className="size-6 text-primary animate-pulse" />
                                </div>
                            </div>
                            <RadioGroup defaultValue={service} onValueChange={(val) => { setService(val); setSelectedProviderId(null); }} className="flex h-16 w-full items-center justify-center rounded-[1.5rem] bg-secondary/30 border border-border/50 p-1.5 shadow-inner">
                                {serviceTypes.map(type => (
                                    <Label key={type.id} className={cn(
                                        "relative flex cursor-pointer h-full flex-1 items-center justify-center rounded-2xl transition-all duration-500 ease-in-out group",
                                        service === type.id ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                                    )}>
                                        <RadioGroupItem value={type.id} className="sr-only" />
                                        <span className="relative z-10 text-xs font-black uppercase tracking-widest flex items-center gap-3">
                                            <type.icon className={cn("size-5", service === type.id ? "animate-pulse" : type.color)} />
                                            {type.label}
                                        </span>
                                    </Label>
                                ))}
                            </RadioGroup>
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
                        
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Mission Velocity</h3>
                                <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase tracking-widest px-3 py-1">{duration} HOURS</Badge>
                            </div>
                            <div className="bg-card rounded-[2.5rem] p-10 border border-border/50 shadow-sm relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                <Slider
                                    defaultValue={[duration]}
                                    max={8}
                                    min={2}
                                    step={1}
                                    onValueChange={(value) => setDuration(value[0])}
                                    className="mt-2"
                                />
                                <div className="flex justify-between mt-6 text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-40">
                                    <span>2H MIN SYNC</span>
                                    <span>8H MAX MISSION</span>
                                </div>
                            </div>
                        </section>
                        
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Temporal Hub</h3>
                                <Calendar className="text-primary size-4" />
                            </div>
                            
                            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                                {dates.map((d) => (
                                    <div 
                                        key={d.date} 
                                        onClick={() => setSelectedDate(d.fullDate)} 
                                        className={cn(
                                            "flex flex-col items-center justify-center min-w-[85px] h-[110px] rounded-[2rem] border-2 transition-all duration-500 cursor-pointer active:scale-95",
                                            format(selectedDate, 'd') === d.date 
                                                ? 'bg-primary border-primary text-white shadow-xl shadow-primary/30' 
                                                : 'bg-card border-border/50 text-muted-foreground hover:border-primary/30'
                                        )}
                                    >
                                        <span className={cn("text-[9px] font-black uppercase tracking-widest mb-1", format(selectedDate, 'd') === d.date && 'opacity-80')}>{d.day}</span>
                                        <span className="text-2xl font-black tracking-tighter">{d.date}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>

                    <div className="lg:col-span-5 space-y-12">
                        <div className="lg:sticky lg:top-28 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                            <section className="space-y-6">
                                <div className="flex items-center justify-between px-1">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Verified Caregivers</h3>
                                    <div className="flex items-center gap-2">
                                        <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                                        <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Sync</span>
                                    </div>
                                </div>
                                
                                <div className="flex flex-col gap-4">
                                {nanniesLoading ? (
                                    <div className="p-10 flex justify-center"><LoadingSpinner /></div>
                                ) : providers && providers.filter(p => p.id !== '_init').length > 0 ? (
                                    providers.filter(p => p.id !== '_init').map(provider => (
                                        <div 
                                            key={provider.id} 
                                            onClick={() => setSelectedProviderId(provider.id)} 
                                            className={cn(
                                                "relative group flex flex-col gap-6 p-6 rounded-[2.5rem] bg-card border-2 transition-all duration-700 cursor-pointer overflow-hidden active:scale-[0.98]",
                                                selectedProviderId === provider.id ? "border-primary shadow-2xl shadow-primary/10" : "border-border/50 hover:border-primary/30"
                                            )}
                                        >
                                            <div className="flex items-center gap-5 relative z-10">
                                                <div className="relative shrink-0">
                                                    <Avatar className="size-20 border-2 border-primary/20 p-0.5 rounded-[1.5rem] shadow-xl">
                                                        <AvatarImage src={provider.profileImageUrl} className="object-cover" />
                                                        <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{provider.firstName[0]}</AvatarFallback>
                                                    </Avatar>
                                                </div>
                                                <div className="flex flex-1 min-w-0">
                                                    <div className="flex flex-col">
                                                        <h4 className="text-xl font-black uppercase tracking-tighter truncate leading-none mb-2 text-foreground">{provider.firstName} {provider.lastName}</h4>
                                                        <div className="flex items-center gap-3">
                                                            <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                                                <Star size={10} className="fill-current" />
                                                                <span>{provider.rating}</span>
                                                            </div>
                                                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">({provider.jobsCompleted} Missions)</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-right flex flex-col items-end gap-1">
                                                    <p className="text-2xl font-black tracking-tighter text-foreground">₣{(provider.rates?.standard || provider.ratePerHour).toLocaleString()}</p>
                                                    <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">PER HOUR</span>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between pt-2 border-t border-border/10 relative z-10 gap-2">
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); router.push(`/nanny/${provider.id}/portfolio`); }}
                                                    className="text-[9px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-1.5 transition-all shrink-0"
                                                >
                                                    View Profile <ArrowRight size={10} />
                                                </button>
                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        variant="outline"
                                                        size="icon"
                                                        className="size-9 rounded-xl border-border/50 hover:bg-primary/5 hover:border-primary/30 active:scale-90 transition-all shrink-0"
                                                        onClick={(e) => { e.stopPropagation(); router.push(`/nanny/${provider.id}/portfolio`); }}
                                                        title="Message Caregiver"
                                                    >
                                                        <MessageSquare size={14} className="text-primary" />
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="icon"
                                                        className="size-9 rounded-xl border-border/50 hover:bg-primary/5 hover:border-primary/30 active:scale-90 transition-all shrink-0"
                                                        asChild
                                                        onClick={(e) => e.stopPropagation()}
                                                        title="Call Caregiver"
                                                    >
                                                        <a href={`tel:${provider.phoneNumber || ''}`}>
                                                            <Phone size={14} className="text-primary" />
                                                        </a>
                                                    </Button>
                                                    {selectedProviderId === provider.id && (
                                                        <div className="flex items-center gap-1.5 text-[9px] font-black text-green-500 uppercase tracking-widest">
                                                            <Check size={12} /> Selected
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                        <Activity size={40} className="text-muted-foreground" />
                                        <p className="text-[10px] font-black uppercase tracking-[0.3em]">No Caregivers Active</p>
                                    </div>
                                )}
                                </div>
                            </section>

                            <section className="bg-primary rounded-[2.5rem] p-8 text-white shadow-2xl shadow-primary/30 relative overflow-hidden group">
                                <div className="relative z-10 space-y-8">
                                    <div className="flex justify-between items-start">
                                        <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center">
                                            <Sparkles size={24} />
                                        </div>
                                        <div className="text-right">
                                            <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Total Estimate</span>
                                            <h2 className="text-4xl font-black tracking-tighter">₣{estimate.toLocaleString()}</h2>
                                        </div>
                                    </div>
                                    
                                    <Button 
                                        onClick={handleBooking} 
                                        disabled={!selectedProvider} 
                                        className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl shadow-xl flex items-center justify-between px-8 transition-all active:scale-[0.98] group/btn overflow-hidden relative"
                                    >
                                        <span className="relative z-10 tracking-[0.2em] uppercase text-xs">INITIATE BOOKING</span>
                                        <div className="p-2 rounded-xl bg-primary/10 group/btn:translate-x-1 transition-transform border border-primary/5">
                                            <ArrowRight size={20} />
                                        </div>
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
                            <Baby className="text-primary size-6 animate-pulse" /> LyftCare Protocol
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Premium Home Support Nodes</DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-8">
                        <div className="space-y-6">
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Verified Caregivers</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every professional in our care registry has passed a rigorous audit protocol, including identity and skill manifest verification.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Sparkles size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Cleaning & Sanitization</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Our cleaning nodes utilize high-fidelity protocols to ensure your family hub is optimized for health and comfort.</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Activity size={20}/></div>
                                <div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter">Live Mission Sync</h4>
                                    <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Real-time chat and mission status updates provide zero-latency coordination between families and care nodes.</p>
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

export default function NannyPage() {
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
                  <Baby size={40} />
              </div>
              <div className="space-y-2">
                  <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Care Registry Offline</h2>
                  <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                      LyftCare discovery requires a valid Google Maps API key. Please initialize your environment to activate the registry.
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

  return <Suspense fallback={<LoadingSpinner />}><NannyPageContent /></Suspense>;
}
