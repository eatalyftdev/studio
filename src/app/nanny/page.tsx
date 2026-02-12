'use client';

/**
 * @fileOverview Horizon Premium Care Service Hub.
 * Optimized for nanny and cleaning service manifest collection.
 * 
 * - Multi-segment service selection (Cleaning / Nanny).
 * - High-fidelity duration slider with cost sync.
 * - Glassmorphic design signature.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc, serverTimestamp } from 'firebase/firestore';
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
    CheckCircle, 
    Star, 
    PawPrint, 
    ChefHat, 
    Shirt, 
    Calendar, 
    ArrowRight, 
    X,
    Clock,
    Activity,
    ShieldCheck,
    Info,
    MapPin,
    Zap
} from 'lucide-react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';

const serviceTypes = [
    { id: 'cleaning', label: 'Cleaning', icon: Sparkles, color: 'text-blue-500' },
    { id: 'nanny', label: 'Nanny', icon: Baby, color: 'text-primary' }
];

const Iron = (props: React.SVGProps<SVGSVGElement>) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><path d="M3 12h18"/><path d="M16 12a4 4 0 0 1-8 0"/><path d="M12 12v-2"/><path d="M20.9 12.6c0-2.3.9-4.4 2.1-5.6"/><path d="M3.1 12.6c0-2.3-.9-4.4-2.1-5.6"/></svg>
);

const specialRequirements = [
    { id: 'deep-clean', label: 'Deep Clean', icon: Sparkles, service: 'cleaning' },
    { id: 'ironing', label: 'Ironing', icon: Iron, service: 'cleaning' },
    { id: 'laundry', label: 'Laundry', icon: Shirt, service: 'cleaning' },
    { id: 'pet-friendly', label: 'Pet Friendly', icon: PawPrint, service: 'nanny' },
    { id: 'cooking', label: 'Cooking', icon: ChefHat, service: 'nanny' },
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

const mockProviders = [
    {
        id: 'nanny-1',
        firstName: 'Maria',
        lastName: 'Gonzalez',
        specialty: 'Specializes in Deep Cleaning & Pet Care',
        rating: 4.9,
        jobsCompleted: 120,
        ratePerHour: 2500,
        profileImageUrl: PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl,
        isVerified: true,
    },
    {
        id: 'nanny-2',
        firstName: 'David',
        lastName: 'Chen',
        specialty: 'Expert in Organization & Moving Help',
        rating: 4.8,
        jobsCompleted: 85,
        ratePerHour: 2800,
        profileImageUrl: PlaceHolderImages.find(p => p.id === 'partner-driver')?.imageUrl,
        isVerified: false,
    }
];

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
    const [selectedReqs, setSelectedReqs] = useState<string[]>(['deep-clean']);
    const [selectedProvider, setSelectedProvider] = useState<any | null>(mockProviders[0]);
    const [loading, setLoading] = useState(false);
    
    const dates = useMemo(generateDates, []);
    const [selectedDate, setSelectedDate] = useState(dates[0].fullDate);
    const [selectedTime, setSelectedTime] = useState('10:00');

    useEffect(() => {
        if (location && window.google) {
          const geocoder = new window.google.maps.Geocoder();
          geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
            if (status === 'OK' && results && results[0]) {
              setAddress(results[0].formatted_address);
            } else {
              setAddress('Active Hub Terminal');
            }
          });
        }
      }, [location]);

    const handleReqToggle = (id: string) => {
        setSelectedReqs(prev => prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]);
    };
    
    const handleBooking = () => {
        if (!selectedProvider) {
            toast({ variant: 'destructive', title: 'Professional Node Required', description: 'Please select an available provider.' });
            return;
        }
        setLoading(true);
    
        if (!firestore || !user) return;

        const jobRef = doc(collection(firestore, 'nanny_jobs'));
        const scheduledDateTime = new Date(selectedDate);
        const [hours, minutes] = selectedTime.split(':');
        scheduledDateTime.setHours(parseInt(hours, 10), parseInt(minutes, 10));
    
        const jobData = {
            id: jobRef.id,
            userId: user.uid,
            nannyId: selectedProvider.id,
            serviceType: service,
            duration: duration,
            specialRequirements: selectedReqs,
            address: address,
            scheduledAt: scheduledDateTime,
            status: 'requested',
            totalCost: duration * (selectedProvider?.ratePerHour || 0),
            createdAt: serverTimestamp(),
        };
    
        setDocumentNonBlocking(jobRef, jobData, {});
    
        toast({ title: 'Protocol Active', description: `Initializing mission with ${selectedProvider.firstName}.` });
        setLoading(false);
        router.push('/dashboard');
    }

    const estimate = duration * (selectedProvider?.ratePerHour || 0);

    return (
        <div className="flex min-h-screen flex-col bg-background font-display text-foreground max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 selection:bg-primary selection:text-white">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4">
                <div className="max-w-xl mx-auto flex items-center justify-between">
                    <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col items-center">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Care</span>
                        <h1 className="text-sm font-black uppercase tracking-tighter">Support Terminal</h1>
                    </div>
                    <div className="size-11" />
                </div>
            </header>

            <main className="flex-1 max-w-xl mx-auto w-full p-6 space-y-12 pb-40">
                
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Service <br/> <span className="text-primary">Classification</span></h2>
                        <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center border border-border/50">
                            <Activity className="size-6 text-primary animate-pulse" />
                        </div>
                    </div>
                    <RadioGroup defaultValue={service} onValueChange={setService} className="flex h-16 w-full items-center justify-center rounded-[1.5rem] bg-secondary/30 border border-border/50 p-1.5 shadow-inner">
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
                            className="h-16 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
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
                            <span>2H MIN</span>
                            <span>8H MAX</span>
                        </div>
                    </div>
                </section>
                
                <section className="space-y-6">
                    <div className="flex items-center gap-2 px-1">
                        <Zap size={14} className="text-primary" />
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Special Protocols</h3>
                    </div>
                    <div className="flex gap-3 pb-2 overflow-x-auto no-scrollbar">
                        {specialRequirements.filter(r => service === 'cleaning' ? ['deep-clean', 'ironing', 'laundry'].includes(r.id) : ['pet-friendly', 'cooking'].includes(r.id)).map(req => (
                            <Button 
                                key={req.id} 
                                variant={selectedReqs.includes(req.id) ? 'default' : 'secondary'} 
                                onClick={() => handleReqToggle(req.id)} 
                                className={cn(
                                    "h-12 shrink-0 px-6 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 group",
                                    selectedReqs.includes(req.id) ? "shadow-lg shadow-primary/20 border-none" : "bg-card border border-border/50 hover:border-primary/30"
                                )}
                            >
                               <req.icon className={cn("size-4 mr-2", !selectedReqs.includes(req.id) && "text-primary")} />
                               <span>{req.label}</span>
                            </Button>
                        ))}
                    </div>
                </section>
                
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Temporal Hub</h3>
                        <Calendar className="text-primary size-4" />
                    </div>
                    
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                        {dates.map((d) => (
                            <div 
                                key={d.date} 
                                onClick={() => setSelectedDate(d.fullDate)} 
                                className={cn(
                                    "flex flex-col items-center justify-center min-w-[75px] h-[100px] rounded-[1.5rem] border-2 transition-all duration-500 cursor-pointer active:scale-95",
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
                    <div className="grid grid-cols-4 gap-3">
                        {timeSlots.map(time => (
                             <Button 
                                key={time} 
                                variant={selectedTime === time ? 'default' : 'secondary'} 
                                onClick={() => setSelectedTime(time)} 
                                className={cn(
                                    'h-12 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                                    selectedTime === time ? "shadow-lg shadow-primary/20" : "bg-card border border-border/50 text-muted-foreground"
                                )}
                             >
                                {time}
                             </Button>
                        ))}
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Verified Professionals</h3>
                        <div className="flex items-center gap-2">
                            <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                            <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Sync Active</span>
                        </div>
                    </div>
                    
                    <div className="flex flex-col gap-4">
                    {mockProviders.map(provider => (
                            <div 
                                key={provider.id} 
                                onClick={() => setSelectedProvider(provider)} 
                                className={cn(
                                    "relative group flex flex-col gap-6 p-6 rounded-[2.5rem] bg-card border-2 transition-all duration-700 cursor-pointer overflow-hidden active:scale-[0.98]",
                                    selectedProvider?.id === provider.id ? "border-primary shadow-2xl shadow-primary/10" : "border-border/50 hover:border-primary/30"
                                )}
                            >
                                <div className="flex items-center gap-5 relative z-10">
                                    <div className="relative shrink-0">
                                        <Avatar className="size-20 border-2 border-primary/20 p-0.5 rounded-[1.5rem] shadow-xl">
                                            <AvatarImage src={provider.profileImageUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{provider.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {provider.isVerified && (
                                            <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full p-1.5 border-4 border-background shadow-lg">
                                                <ShieldCheck size={14} strokeWidth={3} />
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex flex-1 min-w-0">
                                        <div className="flex flex-col">
                                            <h4 className="text-xl font-black uppercase tracking-tighter truncate leading-none mb-2">{provider.firstName} {provider.lastName}</h4>
                                            <div className="flex items-center gap-3">
                                                <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                                    <Star className="size-3 fill-current" />
                                                    <span>{provider.rating}</span>
                                                </div>
                                                <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">({provider.jobsCompleted} Jobs)</span>
                                            </div>
                                            <p className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mt-3">Expert Hub Care Partner</p>
                                        </div>
                                    </div>
                                    <div className="text-right flex flex-col items-end gap-1">
                                        <p className="text-2xl font-black tracking-tighter">₣{provider.ratePerHour.toLocaleString()}</p>
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">PER HOUR</span>
                                    </div>
                                </div>
                                <div className="flex gap-3 pt-4 border-t border-border/10 relative z-10">
                                    <Button variant="ghost" className="flex-1 h-12 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all">Node Resume</Button>
                                    <div className={cn('size-12 rounded-xl border-2 flex items-center justify-center transition-all', selectedProvider?.id === provider.id ? 'border-primary bg-primary text-white shadow-lg' : 'border-border/50 text-transparent')}>
                                        <Check size={20} strokeWidth={3} />
                                    </div>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                            </div>
                    ))}
                    </div>
                </section>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex items-start gap-4">
                    <Info className="size-5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <h4 className="text-xs font-black uppercase tracking-widest text-foreground">Protocol Guide</h4>
                        <p className="text-[10px] text-muted-foreground leading-relaxed font-medium">
                            All caregivers undergo a high-fidelity biometric audit. Every mission is protected by the Eatalyft Security Core.
                        </p>
                    </div>
                </div>
            </main>

            <div className="fixed bottom-10 left-6 right-6 md:left-auto md:right-12 md:w-[400px] z-[60] animate-in slide-in-from-bottom-10 duration-700">
                <div className="bg-background/95 backdrop-blur-xl border border-border/50 rounded-[2.5rem] p-6 shadow-2xl shadow-black/50 space-y-4">
                    <div className="flex items-center justify-between px-2">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 opacity-60">Total Settlement</span>
                            <h2 className="text-3xl font-black tracking-tighter text-foreground leading-none">
                                ₣{estimate.toLocaleString()}
                            </h2>
                        </div>
                        <div className="text-right">
                            <span className="text-[9px] font-black text-primary uppercase tracking-widest">Rewards Pool</span>
                            <p className="text-sm font-black text-amber-600">+{Math.floor(estimate * 0.1)} Pts</p>
                        </div>
                    </div>
                    <Button 
                        onClick={handleBooking} 
                        disabled={!selectedProvider || loading} 
                        className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <span className="relative z-10 tracking-[0.2em] uppercase text-xs">{loading ? 'SYNCING...' : 'COMMIT BOOKING'}</span>
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={20} />
                        </div>
                    </Button>
                </div>
            </div>

            <div className="md:hidden">
                <BottomNav />
            </div>
        </div>
    );
}

export default function NannyPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-20 text-center uppercase font-black text-primary animate-pulse">Critical Map Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <NannyPageContent />;
}
