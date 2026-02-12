'use client';

/**
 * @fileOverview Horizon Premium Handyman Service Hub.
 * Fully dynamic architecture synchronized with the live professional registry.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc, serverTimestamp } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
import { setDocumentNonBlocking, addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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
    Search,
    Sparkles,
    Calendar as CalendarIcon,
    Shield,
    Scissors,
    User,
    Briefcase,
    Quote,
    Eye
} from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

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

const SettlementRateNode = ({ label, rate, icon: Icon, per = 'HR' }: { label: string, rate: number, icon: any, per?: string }) => (
    <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-card border border-border shadow-sm group hover:border-primary/30 transition-all duration-500">
        <div className="flex items-center gap-4">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                <Icon size={20} />
            </div>
            <div className="flex flex-col">
                <span className="font-black text-[10px] uppercase tracking-tighter text-foreground leading-none">{label}</span>
                <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Verified Rate</span>
            </div>
        </div>
        <div className="text-right flex items-center gap-2">
            <span className="text-primary font-black text-xs">₣</span>
            <div className="flex flex-col items-end">
                <span className="text-lg font-black tracking-tighter leading-none">{rate.toLocaleString()}</span>
                <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1">PER {per}</span>
            </div>
        </div>
    </div>
);

function HandymanPageContent() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating Terminal...');
  
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory['id']>('repair');
  const [description, setDescription] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState('10:00 - 12:00');
  const [selectedHandymanId, setSelectedHandymanId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const dates = useMemo(generateDates, []);

  // --- REAL-TIME INTEL SYNC: Fetch Pros by Category ---
  const handymenQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handymen'), where('specialty', '==', selectedCategory));
  }, [firestore, selectedCategory]);

  const { data: handymen, isLoading: handymenLoading } = useCollection<Handyman>(handymenQuery);

  const selectedHandyman = useMemo(() => {
      return handymen?.find(h => h.id === selectedHandymanId) || null;
  }, [handymen, selectedHandymanId]);

  useEffect(() => {
    if (location && window.google) {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: location.latitude, lng: location.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setAddress(results[0].formatted_address);
        } else {
          setAddress('Current Hub Node');
        }
      });
    }
  }, [location]);

  const handleRequest = async () => {
    if (!selectedHandyman) {
        toast({ variant: 'destructive', title: 'Asset Required', description: 'Please select a professional node.' });
        return;
    }
    if (!description) {
        toast({ variant: 'destructive', title: 'Manifest Required', description: 'Please detail the technical problem.' });
        return;
    }
    setLoading(true);

    if (!firestore || !user) return;

    try {
        const jobRef = doc(collection(firestore, 'handyman_jobs'));
        const chatRef = doc(collection(firestore, 'chats'));
        
        const scheduledDateTime = new Date(selectedDate);
        const [startTime] = selectedTime.split(' - ');
        const [hours, minutes] = startTime.split(':');
        scheduledDateTime.setHours(parseInt(hours, 10), parseInt(minutes, 10));

        // 1. Initialize Communication Node
        const chatData = {
            id: chatRef.id,
            participants: [user.uid, selectedHandyman.id],
            participantsData: {
                [user.uid]: { name: user.displayName || 'User', avatarUrl: user.photoURL || '', role: 'user' },
                [selectedHandyman.id]: { name: `${selectedHandyman.firstName} ${selectedHandyman.lastName}`, avatarUrl: selectedHandyman.profileImageUrl || '', role: 'handyman' }
            },
            handymanJobId: jobRef.id,
            lastMessage: null,
            createdAt: serverTimestamp(),
        };
        await setDocumentNonBlocking(chatRef, chatData, {});

        // 2. Register Technical Mission
        const jobData = {
            id: jobRef.id,
            userId: user.uid,
            handymanId: selectedHandyman.id,
            category: selectedCategory,
            description: description,
            address: address,
            scheduledAt: scheduledDateTime,
            createdAt: serverTimestamp(),
            status: 'requested',
            estimatedCost: selectedHandyman.rates?.standard || (selectedHandyman.ratePerHour * 2),
            chatId: chatRef.id
        };

        setDocumentNonBlocking(jobRef, jobData, {});

        toast({ title: 'Mission Initialized', description: `Coordinating with ${selectedHandyman.firstName} via FixHub Core.` });
        router.push('/dashboard');
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Sync Failure', description: error.message });
    } finally {
        setLoading(false);
    }
  }

  const estimate = selectedHandyman ? (selectedHandyman.rates?.standard || selectedHandyman.ratePerHour * 2) : 0;

  return (
    <div className="flex min-h-screen flex-col bg-background font-display text-foreground max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 selection:bg-primary selection:text-white pb-32">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Horizon Services</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none">FixHub Terminal</h1>
            </div>
        </div>
        <div className="flex items-center gap-3">
            <Badge variant="outline" className="hidden sm:flex h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                <ShieldCheck size={12} className="mr-2" /> Protocol Guard Active
            </Badge>
        </div>
      </header>

      <main className="flex-1 w-full p-6 md:p-10 lg:p-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            
            <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Service <br/> <span className="text-primary">Taxonomy</span></h2>
                        <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center border border-border/50">
                            <Activity className="size-6 text-primary animate-pulse" />
                        </div>
                    </div>
                    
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

                {selectedHandyman && (
                    <section className="space-y-8 animate-in zoom-in-95 duration-700">
                        <div className="flex flex-col gap-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Settlement Rates</h3>
                                <Badge variant="outline" className="text-[8px] font-black uppercase h-5 px-2 border-primary/20 text-primary">Manifest V2.0</Badge>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <SettlementRateNode label="Standard Repair" rate={selectedHandyman.rates?.standard || selectedHandyman.ratePerHour} icon={Wrench} />
                                <SettlementRateNode label="Install Protocol" rate={selectedHandyman.rates?.install || Math.round(selectedHandyman.ratePerHour * 1.2)} icon={Bolt} />
                                <SettlementRateNode label="Emergency Dispatch" rate={selectedHandyman.rates?.emergency || Math.round(selectedHandyman.ratePerHour * 2.5)} icon={Sparkles} per="FIX" />
                                <SettlementRateNode label="Consultation Node" rate={selectedHandyman.rates?.consultation || Math.round(selectedHandyman.ratePerHour * 0.5)} icon={Briefcase} />
                            </div>

                            {selectedHandyman.bio && (
                                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 relative overflow-hidden group">
                                    <Quote className="absolute left-6 top-6 size-10 text-primary opacity-5" />
                                    <p className="text-sm font-medium italic text-muted-foreground leading-relaxed relative z-10 pl-6">
                                        "{selectedHandyman.bio}"
                                    </p>
                                    <div className="absolute -right-4 -bottom-4 size-20 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                <section className="space-y-4">
                    <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Geospatial Data</h3>
                    <div className="relative group">
                        <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-primary size-5" />
                        <Input 
                            className="h-16 pl-12 pr-6 rounded-[1.5rem] bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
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
                            className="w-full resize-none rounded-[2.5rem] bg-secondary/50 border-none shadow-inner p-8 text-sm font-medium leading-relaxed min-h-[180px] focus:ring-1 focus:ring-primary/20 placeholder:text-muted-foreground/30 transition-all"
                            placeholder="Detailed description of the technical shift required..."
                        />
                        <div className="absolute bottom-6 right-6 text-muted-foreground opacity-20">
                            <Edit size={24} />
                        </div>
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Temporal Hub</h3>
                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase tracking-widest px-3 py-1">Scheduled Arrival</Badge>
                    </div>
                    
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
                            className={cn(
                                'h-14 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all',
                                selectedTime === slot ? "shadow-lg shadow-primary/20" : "bg-card border border-border/50 text-muted-foreground"
                            )}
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
                                            <div className="relative shrink-0">
                                                <Avatar className="size-20 border-2 border-primary/20 p-0.5 rounded-[1.5rem] shadow-xl">
                                                    <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                                    <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{pro.firstName[0]}</AvatarFallback>
                                                </Avatar>
                                                {pro.isVerified && (
                                                    <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full p-1.5 border-4 border-background shadow-lg">
                                                        <ShieldCheck size={14} strokeWidth={3} />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="text-xl font-black uppercase tracking-tighter truncate leading-none mb-2">{pro.firstName} {pro.lastName}</h4>
                                                <div className="flex items-center gap-3">
                                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                                        <Star className="size-3 fill-current" />
                                                        <span>{pro.rating}</span>
                                                    </div>
                                                    <span className="text-[9px] font-black uppercase tracking-widest opacity-60">({pro.jobsCompleted} Jobs)</span>
                                                </div>
                                                <p className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mt-3">Expert Hub Care Partner</p>
                                            </div>
                                            <div className="text-right flex flex-col items-end gap-1">
                                                <p className="text-2xl font-black tracking-tighter">₣{pro.ratePerHour.toLocaleString()}</p>
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">PER HOUR</span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                                            <Button 
                                                variant="ghost" 
                                                className="h-10 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all px-4"
                                                asChild
                                            >
                                                <Link href={`/handyman/${pro.id}/portfolio`}>
                                                    <Eye className="size-3.5 mr-2" />
                                                    View Portfolio
                                                </Link>
                                            </Button>
                                            <div className={cn('size-10 rounded-xl border-2 flex items-center justify-center transition-all', selectedHandymanId === pro.id ? 'border-primary bg-primary text-white shadow-lg' : 'border-border/50 text-transparent')}>
                                                <Check size={20} strokeWidth={3} />
                                            </div>
                                        </div>
                                        
                                        <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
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
                                <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center">
                                    <Sparkles size={24} />
                                </div>
                                <div className="text-right">
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Manifest Estimate</span>
                                    <h2 className="text-4xl font-black tracking-tighter">₣{estimate.toLocaleString()}</h2>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10">
                                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">Star Points</span>
                                    <p className="text-lg font-black tracking-tighter">+{Math.floor(estimate * 0.1)} Pts</p>
                                </div>
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10">
                                    <span className="text-[8px] font-black uppercase tracking-widest opacity-60">Node Integrity</span>
                                    <p className="text-lg font-black tracking-tighter">100%</p>
                                </div>
                            </div>

                            <Button 
                                onClick={handleRequest} 
                                disabled={loading || !selectedHandyman} 
                                className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl shadow-xl flex items-center justify-between px-8 transition-all active:scale-[0.98] group/btn overflow-hidden relative"
                            >
                                <span className="tracking-[0.2em] uppercase text-xs">{loading ? 'LOCKING...' : 'INITIATE MISSION'}</span>
                                <div className="p-2 rounded-xl bg-primary/10 group/btn:translate-x-1 transition-transform border border-primary/5">
                                    <ArrowRight size={20} />
                                </div>
                            </Button>
                        </div>
                        <div className="absolute -right-10 -bottom-10 size-48 bg-white/5 rounded-full blur-[80px]"></div>
                    </section>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex items-start gap-4">
                        <Shield className="size-5 text-primary shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <h4 className="text-xs font-black uppercase tracking-widest text-foreground">Mission Shield</h4>
                            <p className="text-[9px] text-muted-foreground leading-relaxed font-medium uppercase tracking-widest opacity-60">
                                All technical shifts are recorded in the ecosystem ledger. Professional liability insurance included for the mission duration.
                            </p>
                        </div>
                    </div>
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

export default function HandymanPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-20 text-center uppercase font-black text-primary animate-pulse">Critical Map Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <HandymanPageContent />;
}
