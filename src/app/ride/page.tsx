'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem } from '@/components/ui/form';
import {
  ArrowLeft,
  Bell,
  Wallet,
  CircleDollarSign,
  ArrowRight,
  LocateFixed,
  MapPin,
  Tag,
  X,
  Car,
  Gem,
  CheckCircle2,
  Clock,
  Navigation,
  Star
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoCode } from '@/lib/promo-engine';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup node required.'),
  dropoffLocation: z.string().min(1, 'Destination node required.'),
  paymentMethod: z.enum(['wallet', 'cash']),
  serviceClass: z.string(),
});

type RideFormValue = z.infer<typeof formSchema>;

const paymentMethods = [
    { id: 'wallet', name: 'EataPay', icon: Wallet, desc: 'Instant Settlement' },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign, desc: 'Pay Pilot directly' },
];

const mapOptions: google.maps.MapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
        { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
    ],
};

const libraries: ('places')[] = ['places'];

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
  
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');
  
  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [pickupPosition, setPickupPosition] = useState<{latitude: number, longitude: number} | null>(null);
  const [dropoffPosition, setDropoffPosition] = useState<{latitude: number, longitude: number} | null>(null);

  const mapRef = useRef<google.maps.Map | null>(null);

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/rides', 'config') : null, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<{balance: number}>(walletRef);
  const { data: rideConfig, isLoading: isConfigLoading } = useDoc<{tiers: RideTierConfig[]}>(configRef);
  const { requestRide, isBooking } = useBooking();

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: 'Locating...',
      dropoffLocation: '',
      paymentMethod: 'wallet',
      serviceClass: 'lyftgo'
    },
  });

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, []);

  const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

  useEffect(() => {
    if (location && window.google && form.getValues('pickupLocation') === 'Locating...') {
      const latlng = { latitude: location.latitude, longitude: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: latlng.latitude, lng: latlng.longitude } }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
        } else {
            form.setValue('pickupLocation', 'Current Position');
        }
      });
    }
  }, [location, form]);

 const calculateRoute = React.useCallback(() => {
    if (!window.google || !pickupPosition || !dropoffPosition) {
      setDirectionsResponse(null);
      return;
    }
  
    const directionsService = new google.maps.DirectionsService();
    directionsService.route(
      {
        origin: { lat: pickupPosition.latitude, lng: pickupPosition.longitude },
        destination: { lat: dropoffPosition.latitude, lng: dropoffPosition.longitude },
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResponse(result);
          const leg = result.routes[0].legs[0];
          setDistance(leg.distance?.text ?? '');
          setDuration(leg.duration?.text ?? '');
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);
  
  useEffect(() => {
    calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);
  
  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedClassId = form.watch('serviceClass');
  const selectedTier = rideConfig?.tiers.find(t => t.id === selectedClassId) || (rideConfig?.tiers[0]);

  const baseFare = useMemo(() => {
    if (!selectedTier || distanceInKm === 0) return 0;
    return calculateRideFare({
        distanceMeters: distanceInKm * 1000,
        durationMinutes: duration ? parseInt(duration) : 0,
        config: selectedTier,
    });
  }, [distanceInKm, duration, selectedTier]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const finalFare = Math.max(0, baseFare - discount);

  const onSubmit = async (data: RideFormValue) => {
    if (isBooking) return;
    if (!pickupPosition || !dropoffPosition) {
      toast({ variant: 'destructive', title: 'Invalid Route', description: 'Please set both pickup and destination nodes.' });
      return;
    }

    if (data.paymentMethod === 'wallet' && (walletData?.balance ?? 0) < finalFare) {
        toast({ variant: 'destructive', title: 'Insufficient Balance', description: 'Please top-up your wallet or select Cash payment.' });
        return;
    }
  
    await requestRide({
        pickupCoords: pickupPosition,
        dropoffCoords: dropoffPosition,
        pickupAddress: data.pickupLocation,
        dropoffAddress: data.dropoffLocation,
        fare: finalFare,
        distanceKm: distanceInKm,
        etaMinutes: duration ? parseInt(duration) : 0,
        paymentMethod: data.paymentMethod,
        serviceClass: selectedClassId,
        ...(appliedPromo && { 
            promoId: appliedPromo.promo.id,
            promoCode: appliedPromo.promo.code,
            discount: appliedPromo.discountAmount
        }),
    });
  };
  
  const handleApplyPromo = async () => {
    if (!promoCode || !firestore || !user) return;
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoCode(firestore, promoCode, user.uid, 'Rides', baseFare);
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!", description: `Discount of ₣${result.discountAmount?.toLocaleString()} verified.` });
        } else {
            toast({ variant: 'destructive', title: "Voucher Error", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Node Offline" });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) form.setValue('pickupLocation', place.formatted_address);
        if (place.geometry?.location) {
            setPickupPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
        }
    }
  };
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) form.setValue('dropoffLocation', place.formatted_address);
          if (place.geometry?.location) {
              setDropoffPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
          }
      }
  };

  if (isUserLoading || isWalletLoading || isConfigLoading || !user) return <LoadingSpinner />;

  return (
    <div className="relative h-screen w-full max-w-md mx-auto overflow-hidden bg-background-dark text-white font-display shadow-2xl border-x border-white/5">
        {/* Fullscreen Map Background */}
        <div className="absolute inset-0 z-0">
           <GoogleMap
              onLoad={(map) => { mapRef.current = map; }}
              mapContainerStyle={{ width: '100%', height: '100%' }}
              center={pickupPosition ? { lat: pickupPosition.latitude, lng: pickupPosition.longitude } : { lat: 4.04, lng: 9.7 }}
              zoom={14}
              options={mapOptions}
          >
               {directionsResponse && (
                  <DirectionsRenderer
                      directions={directionsResponse}
                      options={{
                          suppressMarkers: true,
                          polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6, zIndex: 50 },
                      }}
                  />
                )}
                {pickupPosition && (
                    <MarkerF 
                        position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }} 
                        icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }}
                    />
                )}
                {dropoffPosition && (
                    <MarkerF 
                        position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }} 
                        icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }}
                    />
                )}
          </GoogleMap>
          <div className="absolute inset-0 bg-gradient-to-b from-[#221010]/80 via-transparent to-[#221010] pointer-events-none"></div>
        </div>
      
        {/* Dynamic Header Overlay */}
        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-black/40 backdrop-blur-md border border-white/10 text-white" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Horizon Mobility</span>
                <h1 className="text-sm font-black uppercase tracking-widest mt-0.5">Initialize Ride</h1>
            </div>
            <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-black/40 backdrop-blur-md border border-white/10 text-white" asChild>
                <Link href="/notifications">
                    <Bell size={20} />
                    {hasUnread && <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-[#221010]"></span>}
                </Link>
            </Button>
        </header>

        {/* Action Panel */}
        <div className="absolute bottom-0 left-0 right-0 z-20 bg-[#221010]/95 backdrop-blur-2xl rounded-t-[2.5rem] border-t border-white/10 shadow-[0_-15px_50px_rgba(0,0,0,0.8)] pb-10 flex flex-col animate-in slide-in-from-bottom-full duration-700">
            {/* Grab Handle */}
            <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mt-3 mb-2"></div>

            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
                    {/* Route Specification */}
                    <div className="px-6 py-4 space-y-4">
                        <div className="relative group">
                            <div className="absolute left-6 top-1/2 -translate-y-1/2 w-0.5 h-12 border-l border-dashed border-white/20 z-0"></div>
                            
                            <div className="relative z-10 flex items-center gap-4 bg-white/5 p-1 rounded-2xl border border-white/5 focus-within:border-primary/30 transition-all mb-3">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><LocateFixed size={18}/></div>
                                <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl><Input className="bg-transparent border-none p-0 h-12 font-bold text-sm focus-visible:ring-0 placeholder:text-white/20" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>

                            <div className="relative z-10 flex items-center gap-4 bg-white/5 p-1 rounded-2xl border border-white/5 focus-within:border-primary/30 transition-all">
                                <div className="size-10 rounded-xl bg-secondary flex items-center justify-center text-foreground shrink-0"><MapPin size={18} /></div>
                                <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                        <FormControl><Input className="bg-transparent border-none p-0 h-12 font-bold text-sm focus-visible:ring-0 placeholder:text-white/20" placeholder="Set Destination Node" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                        </div>
                    </div>

                    {/* Service Class Selection */}
                    <div className="px-6 py-4">
                        <FormField
                            control={form.control}
                            name="serviceClass"
                            render={({ field }) => (
                                <RadioGroup onValueChange={field.onChange} value={field.value} className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
                                    {rideConfig?.tiers.map(tier => (
                                        <Label key={tier.id} className={cn(
                                            "min-w-[150px] flex flex-col items-start p-5 rounded-[2rem] border-2 transition-all duration-500 cursor-pointer relative overflow-hidden group",
                                            field.value === tier.id ? "bg-primary border-primary shadow-2xl shadow-primary/20" : "bg-white/5 border-white/5 opacity-60"
                                        )}>
                                            <RadioGroupItem value={tier.id} className="sr-only" />
                                            <div className={cn("size-10 rounded-xl flex items-center justify-center mb-4 transition-colors", field.value === tier.id ? "bg-white/20" : "bg-white/5")}>
                                                {tier.id === 'premium' ? <Gem size={20} className={cn(field.value === 'premium' && "animate-pulse")} /> : <Car size={20} />}
                                            </div>
                                            <span className="text-[10px] font-black uppercase tracking-widest">{tier.name}</span>
                                            <div className="mt-1">
                                                <span className="text-xl font-black tracking-tighter">
                                                    ₣{calculateRideFare({ distanceMeters: distanceInKm * 1000, durationMinutes: parseInt(duration) || 0, config: tier }).toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="absolute -right-2 -bottom-2 size-12 bg-white/5 rounded-full blur-xl"></div>
                                        </Label>
                                    ))}
                                </RadioGroup>
                            )}
                        />
                    </div>

                    {/* Payment & Promo Dashboard */}
                    <div className="px-6 py-4 border-t border-white/5">
                        <div className="flex flex-col gap-6">
                            {/* Payment Method Switcher */}
                            <div className="flex items-center justify-between">
                                <Controller
                                    name="paymentMethod"
                                    control={form.control}
                                    render={({ field }) => (
                                    <RadioGroup onValueChange={field.onChange} value={field.value} className="flex items-center gap-3">
                                        {paymentMethods.map(method => (
                                            <Label key={method.id} className={cn(
                                                "flex items-center gap-2 cursor-pointer p-2 px-4 rounded-xl border transition-all",
                                                field.value === method.id ? "bg-primary/10 border-primary text-primary" : "bg-white/5 border-transparent text-white/40"
                                            )}>
                                                <RadioGroupItem value={method.id} className="sr-only" />
                                                <method.icon size={14} />
                                                <span className="text-[10px] font-black uppercase tracking-widest">{method.name}</span>
                                            </Label>
                                        ))}
                                    </RadioGroup>
                                    )}
                                />
                                
                                <Dialog>
                                    <DialogTrigger asChild>
                                        <button className={cn(
                                            "flex items-center gap-2 px-4 py-2 rounded-xl border transition-all",
                                            appliedPromo ? "bg-green-500/10 border-green-500 text-green-500" : "bg-white/5 border-transparent text-primary"
                                        )}>
                                            <Tag size={14} />
                                            <span className="text-[10px] font-black uppercase tracking-widest">{appliedPromo ? 'Applied' : 'Voucher'}</span>
                                        </button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-xs rounded-3xl p-6 border-none shadow-2xl bg-[#221010]">
                                        <DialogHeader>
                                            <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">Apply Reward</DialogTitle>
                                            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest opacity-60">Enter your campaign code below</DialogDescription>
                                        </DialogHeader>
                                        <div className="space-y-4 pt-4">
                                            <div className="relative group">
                                                <Tag className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                                <Input 
                                                    className="pl-10 h-14 bg-white/5 border-none rounded-2xl font-black uppercase tracking-widest" 
                                                    placeholder="CODE" 
                                                    value={promoCode} 
                                                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                                />
                                            </div>
                                            <Button onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-xs">
                                                {isValidatingPromo ? 'Validating...' : 'Verify Node'}
                                            </Button>
                                        </div>
                                    </DialogContent>
                                </Dialog>
                            </div>

                            {/* Summary & Confirm */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-end px-1">
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-white/40 uppercase tracking-[0.3em]">Settlement Pool</p>
                                        <div className="flex items-center gap-3">
                                            {appliedPromo && <span className="text-sm font-bold text-white/30 line-through">₣{baseFare.toLocaleString()}</span>}
                                            <h2 className="text-4xl font-black tracking-tighter text-foreground">₣{finalFare.toLocaleString()}</h2>
                                        </div>
                                    </div>
                                    <div className="text-right flex flex-col items-end gap-1.5">
                                        {appliedPromo && <Badge className="bg-green-500 text-white font-black text-[8px] h-4 px-1.5 uppercase">SAVED ₣{discount.toLocaleString()}</Badge>}
                                        <p className="text-[9px] font-black text-amber-500 uppercase tracking-widest flex items-center gap-1">
                                            <Star size={10} className="fill-current" /> +{Math.floor(finalFare * 0.1)} STARS
                                        </p>
                                    </div>
                                </div>

                                <Button 
                                    type="submit" 
                                    disabled={isBooking || finalFare <= 0} 
                                    className="w-full h-20 rounded-[2rem] bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-2xl shadow-primary/40 flex items-center justify-between px-8 group relative overflow-hidden"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                    <div className="flex flex-col items-start leading-none relative z-10">
                                        <span className="text-[10px] font-black text-white/60 uppercase tracking-widest mb-1">{isBooking ? 'LOCKING HUB' : 'PROCESS MISSION'}</span>
                                        <span className="text-sm font-black uppercase tracking-[0.2em]">Confirm {selectedTier?.name}</span>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                                        <ArrowRight size={24} />
                                    </div>
                                </Button>
                            </div>
                        </div>
                    </div>
                </form>
            </Form>
        </div>
    </div>
  );
}

export default function RidePage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const { isLoaded, loadError } = useLoadScript({ 
    googleMapsApiKey: apiKey ?? '', 
    libraries,
    mapIds: ['eatalyft_dark_map']
  });

  if (loadError) return <div className="flex min-h-screen items-center justify-center p-8 uppercase font-black text-primary animate-pulse">Critical Map Node Failure</div>;
  if (!isLoaded) return <LoadingSpinner />;
  return <RidePageContent />;
}
