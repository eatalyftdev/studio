'use client';

/**
 * @fileOverview Horizon Premium Handyman Service Hub.
 * Optimized for precision dispatch and high-fidelity manifest selection.
 * 
 * - Adaptive layout for mobile and desktop.
 * - Real-time proximity detection via Google Maps node.
 * - Premium provider roster with verified trust scores.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection, query, where, doc, serverTimestamp } from 'firebase/firestore';
import { useMemoFirebase } from '@/firebase/provider';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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
    Sparkles
} from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';

const serviceCategories: ServiceCategory[] = [
  { id: 'plumbing', label: 'Plumbing', icon: Wrench },
  { id: 'electrical', label: 'Electrical', icon: Bolt },
  { id: 'carpentry', label: 'Carpentry', icon: Hammer },
  { id: 'repair', label: 'Repair', icon: Wrench },
  { id: 'painting', label: 'Painting', icon: Paintbrush },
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
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [address, setAddress] = useState('Locating Terminal...');
  
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory['id']>('plumbing');
  const [description, setDescription] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState('10:00 - 12:00');
  const [selectedHandyman, setSelectedHandyman] = useState<Handyman | null>(null);
  const [loading, setLoading] = useState(false);

  const dates = useMemo(generateDates, []);

  const handymenQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'handymen'), where('specialty', '==', selectedCategory));
  }, [firestore, selectedCategory]);

  const { data: handymen, isLoading: handymenLoading } = useCollection<Handyman>(handymenQuery);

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

  const handleRequest = () => {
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

    const jobRef = doc(collection(firestore, 'handyman_jobs'));
    const scheduledDateTime = new Date(selectedDate);
    const [startTime] = selectedTime.split(' - ');
    const [hours, minutes] = startTime.split(':');
    scheduledDateTime.setHours(parseInt(hours, 10), parseInt(minutes, 10));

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
        estimatedCost: selectedHandyman.ratePerHour * 2
    };

    setDocumentNonBlocking(jobRef, jobData, {});

    toast({ title: 'Mission Initialized', description: `Notifying ${selectedHandyman.firstName} via Horizon Core.` });
    setLoading(false);
    router.push('/dashboard');
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-display text-foreground max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 selection:bg-primary selection:text-white">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4">
        <div className="max-w-xl mx-auto flex items-center justify-between">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Services</span>
                <h1 className="text-sm font-black uppercase tracking-tighter">FixHub Terminal</h1>
            </div>
            <div className="size-11" />
        </div>
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full p-6 space-y-12 pb-40">
        <section className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-3xl font-black uppercase tracking-tight leading-none">Diagnostic <br/> <span className="text-primary">Selection</span></h2>
            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner">
                <Sparkles className="animate-pulse size-6" />
            </div>
          </div>
          
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {serviceCategories.map(cat => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? 'default' : 'secondary'}
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                    "h-14 shrink-0 px-6 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-95 group",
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
              className="w-full resize-none rounded-[2rem] bg-secondary/50 border-none shadow-inner p-6 text-sm font-medium leading-relaxed min-h-[140px] focus:ring-1 focus:ring-primary/20 placeholder:text-muted-foreground/30 transition-all"
              placeholder="Detailed description of the technical shift required..."
            />
            <div className="absolute bottom-4 right-4 text-muted-foreground opacity-20">
              <Edit size={20} />
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Arrival Protocol</h3>
            <Clock size={14} className="text-primary" />
          </div>
          
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {dates.map((d, i) => (
              <div
                key={i}
                onClick={() => setSelectedDate(d.fullDate)}
                className={cn(
                  'flex flex-col items-center justify-center min-w-[75px] h-[100px] rounded-[1.5rem] border-2 transition-all duration-500 cursor-pointer active:scale-95',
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
          
          <div className="grid grid-cols-2 gap-3">
            {timeSlots.map(slot => (
              <Button
                key={slot}
                variant={selectedTime === slot ? 'default' : 'secondary'}
                onClick={() => setSelectedTime(slot)}
                className={cn(
                    'h-12 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                    selectedTime === slot ? "shadow-lg shadow-primary/20" : "bg-card border border-border/50 text-muted-foreground"
                )}
              >
                {slot}
              </Button>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Elite Technicians</h3>
            <Badge variant="outline" className="text-[8px] font-black uppercase border-primary/20 text-primary">Live Roster</Badge>
          </div>
          
          <div className="flex flex-col gap-4">
            {handymenLoading ? (
                <div className="p-10 flex justify-center"><LoadingSpinner /></div>
            ) : handymen && handymen.map(pro => (
              <div
                key={pro.id}
                onClick={() => setSelectedHandyman(pro)}
                className={cn(
                    'relative group flex flex-col gap-6 p-6 rounded-[2.5rem] bg-card border-2 transition-all duration-700 cursor-pointer overflow-hidden active:scale-[0.98]',
                    selectedHandyman?.id === pro.id ? 'border-primary shadow-2xl shadow-primary/10' : 'border-border/50 hover:border-primary/30'
                )}
              >
                <div className="flex items-center gap-5 relative z-10">
                    <div className="relative shrink-0">
                        <Avatar className="size-20 border-2 border-primary/20 p-0.5 rounded-[1.5rem] shadow-xl">
                            <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary text-xl uppercase">{pro.firstName[0]}</AvatarFallback>
                        </Avatar>
                        {pro.isTopRated && (
                            <div className="absolute -bottom-1 -right-1 bg-primary text-white rounded-full p-1.5 border-4 border-background shadow-lg">
                                <ShieldCheck size={14} strokeWidth={3} />
                            </div>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <h4 className="text-xl font-black uppercase tracking-tighter truncate">{pro.firstName} {pro.lastName}</h4>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                <Star className="size-3 fill-current" />
                                <span>{pro.rating}</span>
                            </div>
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">({pro.jobsCompleted} Jobs)</span>
                        </div>
                        <p className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mt-3">Expert in {pro.specialty}</p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1">
                        <p className="text-2xl font-black tracking-tighter">₣{pro.ratePerHour.toLocaleString()}</p>
                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">PER HOUR HUB</span>
                    </div>
                </div>

                <div className="flex items-center justify-between pt-6 border-t border-border/10 relative z-10">
                    <Button variant="ghost" className="h-10 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all px-4">
                        View Portfolio
                    </Button>
                    <div className={cn('size-8 rounded-xl border-2 flex items-center justify-center transition-all', selectedHandyman?.id === pro.id ? 'border-primary bg-primary text-white shadow-lg' : 'border-border/50 text-transparent')}>
                        <Check size={18} strokeWidth={3} />
                    </div>
                </div>
                
                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
              </div>
            ))}
             {!handymenLoading && handymen?.length === 0 && (
                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem]">
                    <Activity size={40} className="text-muted-foreground" />
                    <p className="text-[10px] font-black uppercase tracking-[0.3em]">No Pros Synchronized</p>
                </div>
             )}
          </div>
        </section>
      </main>

      <div className="fixed bottom-10 left-6 right-6 md:left-auto md:right-12 md:w-[400px] z-[60] animate-in slide-in-from-bottom-10 duration-700">
        <div className="bg-background/95 backdrop-blur-xl border border-border/50 rounded-[2.5rem] p-6 shadow-2xl shadow-black/50 space-y-4">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col">
                    <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 opacity-60">Mission Estimate</span>
                    <h2 className="text-3xl font-black tracking-tighter text-foreground leading-none">
                        ₣{selectedHandyman ? (selectedHandyman.ratePerHour * 2).toLocaleString() : '0.00'}
                    </h2>
                </div>
                <div className="text-right">
                    <span className="text-[9px] font-black text-primary uppercase tracking-widest">Star Pts</span>
                    <p className="text-sm font-black text-amber-600">+{selectedHandyman ? Math.floor(selectedHandyman.ratePerHour * 0.2) : 0}</p>
                </div>
            </div>
            <Button 
                onClick={handleRequest} 
                disabled={loading || !selectedHandyman} 
                className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative"
            >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                <span className="relative z-10 tracking-[0.2em] uppercase text-xs">{loading ? 'LOCKING...' : 'INITIATE REQUEST'}</span>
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

export default function HandymanPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-20 text-center uppercase font-black text-primary animate-pulse">Critical Map Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <HandymanPageContent />;
}
