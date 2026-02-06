'use client';

import { useState, useMemo, useEffect } from 'react';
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
import { ArrowLeft, Check, Star, Edit, Bolt, Hammer, Wrench, Paintbrush } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { useGeolocation } from '@/hooks/use-geolocation';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';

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
  const [address, setAddress] = useState('Locating...');
  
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
          setAddress('Current Location');
        }
      });
    }
  }, [location]);

  const handleRequest = () => {
    if (!selectedHandyman) {
        toast({ variant: 'destructive', title: 'Please select a professional.' });
        return;
    }
    if (!description) {
        toast({ variant: 'destructive', title: 'Please describe the problem.' });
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

    toast({ title: 'Request Sent!', description: `We've notified ${selectedHandyman.firstName} of your request.` });
    setLoading(false);
    router.push('/dashboard');
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden pb-24">
      <header className="sticky top-0 z-50 flex items-center justify-between bg-background-dark/95 backdrop-blur-md p-4 pb-2 border-b border-white/5">
        <Button variant="ghost" size="icon" className="shrink-0" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-white text-lg font-bold uppercase tracking-widest flex-1 text-center pr-10">Handyman</h2>
      </header>

      <main className="flex-1">
        <div className="px-4 pt-6 pb-2">
          <h2 className="text-white text-3xl font-bold leading-tight mb-4">What needs fixing?</h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4">
            {serviceCategories.map(cat => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? 'default' : 'secondary'}
                onClick={() => setSelectedCategory(cat.id)}
                className="h-10 shrink-0 gap-x-2 rounded-lg pl-4 pr-4 uppercase tracking-wide"
              >
                <cat.icon className="h-4 w-4" />
                <span>{cat.label}</span>
              </Button>
            ))}
          </div>
        </div>
        
        <div className="px-4 py-2">
            <Label className="text-sm font-medium text-muted-foreground ml-1">Your Location</Label>
            <Input 
                className="w-full bg-surface-dark border border-white/5 focus:border-primary/50 focus:ring-1 focus:ring-primary/50 text-white placeholder:text-white/30 p-4 text-base font-normal leading-relaxed mt-1"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
            />
        </div>

        <div className="px-4 py-2">
          <div className="relative">
             <Label className="text-sm font-medium text-muted-foreground ml-1">Problem Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full resize-none rounded-xl bg-surface-dark border border-white/5 focus:border-primary/50 focus:ring-1 focus:ring-primary/50 text-white placeholder:text-white/30 p-4 text-base font-normal leading-relaxed min-h-[120px] transition-all mt-1"
              placeholder="Describe your problem briefly... (e.g. leaking sink in the master bathroom)"
            />
            <div className="absolute bottom-3 right-3 pointer-events-none">
              <Edit className="text-white/20" />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="text-white/90 text-sm font-bold uppercase tracking-widest px-4 pb-3 pt-2">Select Arrival Window</h3>
          <div className="flex gap-3 overflow-x-auto no-scrollbar px-4 pb-4">
            {dates.map((d, i) => (
              <div
                key={i}
                onClick={() => setSelectedDate(d.fullDate)}
                className={cn(
                  'flex flex-col items-center justify-center w-[72px] h-[88px] shrink-0 rounded-2xl border border-white/5 cursor-pointer hover:bg-white/5 transition-colors',
                  format(selectedDate, 'd') === d.date ? 'bg-primary shadow-lg shadow-primary/25' : 'bg-surface-dark'
                )}
              >
                <span className={cn('text-xs font-medium mb-1', format(selectedDate, 'd') === d.date ? 'text-white/80' : 'text-white/40')}>{d.day}</span>
                <span className={cn('text-2xl font-bold', format(selectedDate, 'd') === d.date ? 'text-white' : 'text-white/80')}>{d.date}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 px-4">
            {timeSlots.map(slot => (
              <Button
                key={slot}
                variant={selectedTime === slot ? 'outline' : 'secondary'}
                onClick={() => setSelectedTime(slot)}
                className={cn('h-10 rounded-lg text-sm font-medium transition-colors', selectedTime === slot && 'border-primary bg-primary/10 text-primary')}
              >
                {slot}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-8 px-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-white/90 text-sm font-bold uppercase tracking-widest">Available Pros</h3>
            <span className="text-primary text-xs font-bold cursor-pointer">VIEW ALL</span>
          </div>
          <div className="flex flex-col gap-4">
            {handymenLoading && <p className="text-white/50">Finding pros...</p>}
            {handymen && handymen.map(pro => (
              <div
                key={pro.id}
                onClick={() => setSelectedHandyman(pro)}
                className={cn('relative flex items-center p-3 rounded-2xl bg-surface-dark border border-white/5 hover:bg-white/5 transition-all duration-[length:700ms] cursor-pointer', selectedHandyman?.id === pro.id && 'border-primary/50 shadow-[0_0_15px_rgba(242,13,13,0.1)]')}
              >
                <Avatar className="h-16 w-16 rounded-xl mr-4">
                  <AvatarImage src={pro.profileImageUrl} />
                  <AvatarFallback>{pro.firstName[0]}{pro.lastName[0]}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-white font-bold text-lg truncate">{pro.firstName} {pro.lastName}</h4>
                    {pro.isTopRated && <span className="bg-primary/20 text-primary text-xs font-bold px-2 py-0.5 rounded uppercase">Top Rated</span>}
                  </div>
                  <div className="flex items-center gap-1 mb-2">
                    <Star className="text-primary h-4 w-4 fill-current" />
                    <span className="text-white font-bold text-sm">{pro.rating}</span>
                    <span className="text-white/40 text-sm">({pro.jobsCompleted} jobs)</span>
                  </div>
                  <p className="text-white/60 text-xs truncate">Specialist in {pro.specialty}</p>
                </div>
                <div className="flex flex-col items-end justify-between self-stretch ml-2 py-1">
                  <div className="text-right">
                    <span className="text-white font-bold text-lg">₣{pro.ratePerHour}</span>
                    <span className="text-white/40 text-xs">/hr</span>
                  </div>
                  <div className={cn('size-6 rounded-full border-2', selectedHandyman?.id === pro.id ? 'border-primary bg-primary' : 'border-white/20')}>
                    {selectedHandyman?.id === pro.id && <Check className="text-white h-4 w-4" />}
                  </div>
                </div>
              </div>
            ))}
             {!handymenLoading && handymen?.length === 0 && <p className="text-center text-white/40 py-8">No {selectedCategory} professionals available at this time.</p>}
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 w-full glass-panel z-40 pb-6 pt-4 px-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-white/60 text-sm font-medium">Estimated Total</span>
          <span className="text-white text-lg font-bold">~₣{selectedHandyman ? (selectedHandyman.ratePerHour * 2).toFixed(2) : '0.00'}</span>
        </div>
        <Button onClick={handleRequest} disabled={loading || !selectedHandyman} className="w-full h-14 bg-primary hover:bg-red-600 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-primary/30 transition-all active:scale-[0.98]">
          <span className="text-white font-bold text-lg uppercase tracking-wide">{loading ? 'Requesting...' : 'Request Handyman'}</span>
        </Button>
      </div>
    </div>
  );
}

export default function HandymanPage() {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
    libraries,
  });

  if (loadError) return <div className="p-8 text-center uppercase font-black">Map Protocol Error</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return <HandymanPageContent />;
}
