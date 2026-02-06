'use client';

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
import { ArrowLeft, HelpCircle, Sparkles, Baby, CheckCircle, Star, PawPrint, ChefHat, Shirt, Calendar, ArrowRight, X } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';

const serviceTypes = [
    { id: 'cleaning', label: 'Cleaning', icon: Sparkles },
    { id: 'nanny', label: 'Nanny', icon: Baby }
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
        name: 'Maria Gonzalez',
        specialty: 'Specializes in Deep Cleaning & Pet Care',
        rating: 4.9,
        jobs: '120+',
        rate: 25,
        imageUrl: PlaceHolderImages.find(p => p.id === 'driver-portrait')?.imageUrl,
        verified: true,
    },
    {
        id: 'nanny-2',
        name: 'David Chen',
        specialty: 'Expert in Organization & Moving Help',
        rating: 4.8,
        jobs: '85',
        rate: 28,
        imageUrl: PlaceHolderImages.find(p => p.id === 'partner-driver')?.imageUrl,
        verified: false,
    }
];

const libraries: ('places')[] = ['places'];

function NannyPageContent() {
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { location } = useGeolocation();
    const [address, setAddress] = useState('Locating...');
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
              setAddress('Current Location');
            }
          });
        }
      }, [location]);

    const handleReqToggle = (id: string) => {
        setSelectedReqs(prev => prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]);
    };
    
    const handleBooking = () => {
        if (!selectedProvider) {
            toast({ variant: 'destructive', title: 'Please select a professional.' });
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
            totalCost: duration * (selectedProvider?.rate || 0),
            createdAt: serverTimestamp(),
        };
    
        setDocumentNonBlocking(jobRef, jobData, {});
    
        toast({ title: 'Request Sent!', description: `We've notified ${selectedProvider.name} of your request.` });
        setLoading(false);
        router.push('/dashboard');
    }

    const estimate = duration * (selectedProvider?.rate || 0);

    return (
        <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24 bg-background">
            <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md px-4 py-3 flex items-center justify-between border-b border-border">
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center pr-10">Maid &amp; Nanny</h2>
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary">
                        <HelpCircle />
                    </Button>
                </div>
            </header>

            <div className="px-4 py-4">
                <RadioGroup defaultValue={service} onValueChange={setService} className="flex h-12 w-full items-center justify-center rounded-xl bg-secondary p-1">
                    {serviceTypes.map(type => (
                        <Label key={type.id} className="relative flex cursor-pointer h-full flex-1 items-center justify-center overflow-hidden rounded-lg transition-all">
                            <RadioGroupItem value={type.id} className="peer sr-only" />
                            <div className="absolute inset-0 bg-transparent peer-data-[state=checked]:bg-card peer-data-[state=checked]:shadow-sm rounded-lg transition-all duration-300"></div>
                            <span className="relative z-10 text-muted-foreground peer-data-[state=checked]:text-primary peer-data-[state=checked]:font-bold text-sm font-medium flex items-center gap-2">
                                <type.icon className="h-5 w-5" />
                                {type.label}
                            </span>
                        </Label>
                    ))}
                </RadioGroup>
            </div>

            <div className="px-4 pt-2">
                 <Label className="text-sm font-medium text-muted-foreground ml-1">Your Location</Label>
                <Input 
                    className="w-full bg-card border border-border focus:border-primary/50 focus:ring-1 focus:ring-primary/50 text-white placeholder:text-white/30 p-4 text-base font-normal leading-relaxed mt-1"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                />
            </div>
            
            <div className="px-4 pt-4">
                <div className="flex w-full flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm border border-border">
                    <div className="flex w-full items-center justify-between">
                        <p className="text-base font-bold">Duration</p>
                        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{duration} Hours</span>
                    </div>
                     <Slider
                        defaultValue={[duration]}
                        max={8}
                        min={2}
                        step={1}
                        onValueChange={(value) => setDuration(value[0])}
                        className="mt-2"
                      />
                    <div className="flex justify-between text-xs font-medium text-muted-foreground">
                        <span>2h</span>
                        <span>8h+</span>
                    </div>
                </div>
            </div>
            
            <div className="pt-6">
                <h3 className="px-4 text-lg font-bold leading-tight pb-3">Special Requirements</h3>
                <div className="flex gap-3 px-4 pb-2 overflow-x-auto no-scrollbar">
                    {specialRequirements.filter(r => service === 'cleaning' ? ['deep-clean', 'ironing', 'laundry'].includes(r.id) : ['pet-friendly', 'cooking'].includes(r.id)).map(req => (
                        <Button key={req.id} variant={selectedReqs.includes(req.id) ? 'default' : 'secondary'} onClick={() => handleReqToggle(req.id)} className="h-9 shrink-0 gap-x-2 rounded-lg pl-3 pr-4 transition-transform active:scale-95">
                           <req.icon className="h-5 w-5" />
                           <p className="text-sm font-medium">{req.label}</p>
                        </Button>
                    ))}
                </div>
            </div>
            
            <div className="pt-6">
                <div className="flex items-center justify-between px-4 pb-3">
                    <h3 className="text-lg font-bold leading-tight">When do you need help?</h3>
                    <Calendar className="text-muted-foreground" />
                </div>
                <div className="flex gap-3 px-4 pb-4 overflow-x-auto no-scrollbar">
                    {dates.map((d) => (
                        <div key={d.date} onClick={() => setSelectedDate(d.fullDate)} className={cn("flex min-w-[70px] flex-col items-center justify-center gap-1 rounded-xl p-3 cursor-pointer", format(selectedDate, 'd') === d.date ? 'bg-primary text-white shadow-lg shadow-primary/25' : 'bg-card border border-border text-muted-foreground')}>
                            <span className={cn("text-xs font-medium", format(selectedDate, 'd') === d.date && 'opacity-80')}>{d.day}</span>
                            <span className={cn("text-xl font-bold", format(selectedDate, 'd') === d.date ? 'text-white' : 'text-foreground')}>{d.date}</span>
                        </div>
                    ))}
                </div>
                <div className="grid grid-cols-4 gap-2 px-4">
                    {timeSlots.map(time => (
                         <Button key={time} variant={selectedTime === time ? 'default' : 'secondary'} onClick={() => setSelectedTime(time)} className="h-auto py-2">
                            {time}
                         </Button>
                    ))}
                </div>
            </div>

            <div className="pt-8 pb-4">
                <h3 className="px-4 text-lg font-bold leading-tight pb-3">Available Near You</h3>
                <div className="flex flex-col gap-4 px-4">
                   {mockProviders.map(provider => (
                        <div key={provider.id} onClick={() => setSelectedProvider(provider)} className={cn("flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm border transition-all duration-[length:700ms] cursor-pointer", selectedProvider?.id === provider.id ? "border-primary" : "border-border")}>
                            <div className="flex items-start gap-3">
                                <div className="relative size-14 shrink-0 overflow-hidden rounded-full">
                                    <Avatar className="h-full w-full">
                                      {provider.imageUrl && <AvatarImage src={provider.imageUrl} alt={provider.name} />}
                                      <AvatarFallback>{provider.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    {provider.verified &&
                                        <div className="absolute bottom-0 right-0 flex size-5 items-center justify-center rounded-full bg-card">
                                            <CheckCircle className="text-green-500" size={16} />
                                        </div>
                                    }
                                </div>
                                <div className="flex flex-1 flex-col">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-base font-bold">{provider.name}</h4>
                                        <div className="flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5">
                                            <Star className="text-yellow-500 fill-current" size={14} />
                                            <span className="text-xs font-bold">{provider.rating}</span>
                                        </div>
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-1">{provider.specialty}</p>
                                    <div className="mt-2 flex items-center gap-4">
                                        <span className="text-lg font-bold text-primary">₣{provider.rate}<span className="text-xs font-normal text-muted-foreground">/hr</span></span>
                                        <span className="text-xs text-muted-foreground">{provider.jobs} Jobs</span>
                                    </div>
                                </div>
                            </div>
                             <div className="flex gap-2">
                                <Button variant="secondary" className="flex-1">View Profile</Button>
                                <Button className="flex-1 shadow-lg shadow-primary/20" onClick={() => setSelectedProvider(provider)}>
                                    {selectedProvider?.id === provider.id ? 'Selected' : 'Book Now'}
                                </Button>
                            </div>
                        </div>
                   ))}
                </div>
            </div>

            <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur-lg px-4 py-4">
                <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-4">
                    <div className="flex flex-col">
                        <span className="text-xs font-medium text-muted-foreground">Total Estimate</span>
                        <div className="flex items-end gap-1">
                            <span className="text-xl font-bold text-foreground">₣{estimate.toFixed(2)}</span>
                            <span className="mb-1 text-xs text-muted-foreground">/ {duration} hours</span>
                        </div>
                    </div>
                    <Button onClick={handleBooking} disabled={!selectedProvider || loading} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl text-base font-bold transition-all active:scale-95">
                        <span>{loading ? 'Booking...' : 'Confirm Booking'}</span>
                        <ArrowRight className="h-5 w-5" />
                    </Button>
                </div>
            </div>
        </div>
    );
}

export default function NannyPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-8 text-center uppercase font-black">Map Module Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <NannyPageContent />;
}
