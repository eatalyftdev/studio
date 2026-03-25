'use client';

/**
 * @fileOverview Redefined Horizon Mobility Terminal.
 * High-fidelity, aspect-ratio optimized booking engine.
 * Synchronized with the EataSync matching grid and tiered pricing protocol.
 * Redesigned with premium aesthetics and multi-theme support.
 */

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField } from '@/components/ui/form';
import {
  ArrowLeft,
  Wallet,
  CircleDollarSign,
  LocateFixed,
  MapPin,
  Tag,
  X,
  Car,
  Gem,
  Zap,
  Navigation,
  ShieldCheck,
  SmartphoneNfc,
  Info,
  Calendar as CalendarIcon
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
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Head from 'next/head';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup node required.'),
  dropoffLocation: z.string().min(1, 'Destination node required.'),
  paymentMethod: z.enum(['wallet', 'cash', 'momo']),
  serviceClass: z.string(),
});

type RideFormValue = z.infer<typeof formSchema>;

const paymentMethods = [
    { id: 'wallet', name: 'EataPay', icon: Wallet },
    { id: 'momo', name: 'MoMo', icon: SmartphoneNfc },
    { id: 'cash', name: 'Cash', icon: CircleDollarSign },
];

const darkMapStyle = [
    { elementType: 'geometry', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2a1212' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
];

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  styles: darkMapStyle,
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
  const [isPromoDialogOpen, setIsPromoDialogOpen] = useState(false);
  const [isOverviewOpen, setIsOverviewOpen] = useState(false);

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
          
          if (mapRef.current) {
              const bounds = new google.maps.LatLngBounds();
              bounds.extend({ lat: pickupPosition.latitude, lng: pickupPosition.longitude });
              bounds.extend({ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude });
              mapRef.current.fitBounds(bounds, 100);
          }
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);
  
  useEffect(() => {
    calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);
  
  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedClassId = form.watch('serviceClass');
  const selectedTier = rideConfig?.tiers.find(t => t.id === selectedClassId) || (rideConfig?.tiers?.[0]);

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
        toast({ variant: 'destructive', title: 'Insufficient Balance', description: 'Please top-up your wallet or select another method.' });
        return;
    }

    if (data.paymentMethod === 'momo') {
        router.push(`/checkout?type=Ride&fare=${finalFare}&pickup=${encodeURIComponent(data.pickupLocation)}&dropoff=${encodeURIComponent(data.dropoffLocation)}&lat1=${pickupPosition.latitude}&lng1=${pickupPosition.longitude}&lat2=${dropoffPosition.latitude}&lng2=${dropoffPosition.longitude}&class=${data.serviceClass}`);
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
        paymentMethod: data.paymentMethod as 'wallet' | 'cash',
        serviceClass: selectedClassId,
        ...(appliedPromo && { 
            promoId: appliedPromo.promo.id,
            promoCode: appliedPromo.promo.code,
            discount: appliedPromo.discountAmount
        }),
    });
  };
  
  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    if (baseFare <= 0) {
        toast({ variant: 'destructive', title: "Route Required", description: "Set your destination node first." });
        return;
    }
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({
            code: promoCode,
            userId: user.uid,
            serviceType: 'Rides',
            orderAmount: baseFare
        });
        if (result.isValid) {
            setAppliedPromo(result);
            setIsPromoDialogOpen(false);
            toast({ title: "Promo Applied!", description: `₣${result.discountAmount?.toLocaleString()} saved.` });
        } else {
            toast({ variant: 'destructive', title: "Voucher Error", description: (result as { error?: string }).error });
        }
    } catch (error) {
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

  return (
    <div className="bg-background text-on-surface font-body overflow-hidden h-screen w-full relative">
        <Head>
            <title>EATALYFT | Horizon Mobility System</title>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
        </Head>

        {/* Top Navigation Shell */}
        <nav className="fixed top-0 w-full z-50 bg-background/90 dark:bg-surface/90 backdrop-blur-md border-b border-white/5 shadow-[0_0_15px_rgba(242,13,13,0.1)] flex items-center justify-between px-4 h-16">
            <div className="flex items-center gap-4">
                <button onClick={() => router.back()} className="text-on-surface hover:text-primary transition-colors active:scale-95 duration-200">
                    <ArrowLeft size={24} />
                </button>
                <span className="font-headline font-extrabold tracking-tighter text-xl text-primary uppercase text-white dark:text-primary">EATALYFT</span>
            </div>
            <div className="flex items-center gap-3">
                <button onClick={() => toast({ title: "Schedule Mode", description: "Advance booking is currently in beta." })} className="text-on-surface/70 hover:text-primary transition-colors active:scale-95 duration-200">
                    <CalendarIcon size={20} />
                </button>
                <div className="w-8 h-8 rounded-full border border-primary/30 overflow-hidden shadow-[0_0_10px_rgba(242,13,13,0.2)]">
                    <img alt="User profile" className="w-full h-full object-cover" src={user?.photoURL || "https://avatar.vercel.sh/user"}/>
                </div>
            </div>
        </nav>

        {/* Map Background Canvas */}
        <div className="fixed inset-0 z-0">
            <div className="absolute inset-0 bg-background/40 dark:bg-surface/40 z-10 pointer-events-none"></div>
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
            </GoogleMap>
            
            {/* Custom Markers (Overlay on Google Map) */}
            {pickupPosition && !directionsResponse && (
               <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
                   <div className="relative flex flex-col items-center">
                        <div className="bg-white text-black px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider mb-2 shadow-xl border border-white/20">Pickup</div>
                        <div className="w-4 h-4 bg-white rounded-full border-2 border-black flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,0.5)]">
                            <div className="w-1.5 h-1.5 bg-black rounded-full"></div>
                        </div>
                   </div>
               </div>
            )}
        </div>

        {/* Main Interaction Layer */}
        <main className="relative z-30 pt-20 px-4 flex flex-col h-full max-w-md mx-auto pointer-events-none">
            {/* Route Selection Inputs */}
            <div className="bg-surface-container/90 dark:bg-surface-container/90 backdrop-blur-xl rounded-3xl p-5 border border-white/5 shadow-2xl mb-4 pointer-events-auto">
                <Form {...form}>
                    <form className="relative flex flex-col gap-4">
                        {/* Visual Connecting Line */}
                        <div className="absolute left-6 top-10 bottom-10 w-0.5 bg-gradient-to-b from-white/40 via-primary/40 to-primary"></div>
                        
                        <div className="flex items-center gap-4 bg-surface-container-low p-3 rounded-2xl border border-white/5">
                            <LocateFixed className="text-on-surface/50 size-5 shrink-0" />
                            <div className="flex flex-col flex-1">
                                <span className="text-[10px] text-on-surface/40 uppercase font-bold tracking-widest">Pickup</span>
                                <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                        <FormControl><Input className="bg-transparent border-none p-0 h-auto text-sm font-medium focus-visible:ring-0 w-full text-on-surface" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 bg-surface-container-highest/50 p-3 rounded-2xl border border-primary/20 shadow-[inset_0_0_10px_rgba(242,13,13,0.05)]">
                            <MapPin className="text-primary size-5 shrink-0" />
                            <div className="flex flex-col flex-1">
                                <span className="text-[10px] text-primary/60 uppercase font-bold tracking-widest">Destination</span>
                                <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                        <FormControl><Input className="bg-transparent border-none p-0 h-auto text-sm font-medium focus-visible:ring-0 w-full text-on-surface placeholder:text-white/20" placeholder="Where to?" {...field} /></FormControl>
                                    )} />
                                </Autocomplete>
                            </div>
                            {form.watch('dropoffLocation') && (
                                <button type="button" onClick={() => { form.setValue('dropoffLocation', ''); setDropoffPosition(null); }} className="text-white/30 hover:text-white transition-colors">
                                    <X size={18} />
                                </button>
                            )}
                        </div>
                    </form>
                </Form>
            </div>

            {/* Vehicle Selection Drawer (Floating) */}
            <section className="mt-auto pb-24 pointer-events-auto">
                <div className="bg-background/95 dark:bg-[#120505]/95 backdrop-blur-2xl rounded-t-[2.5rem] p-6 border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.8)]">
                    <div className="w-12 h-1 bg-white/10 rounded-full mx-auto mb-6"></div>
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-extrabold tracking-tight">Select Ride</h2>
                        <Dialog open={isPromoDialogOpen} onOpenChange={setIsPromoDialogOpen}>
                            <DialogTrigger asChild>
                                <button className={cn(
                                    "bg-surface-container-high px-4 py-1.5 rounded-full text-[10px] font-bold border border-white/5 flex items-center gap-2 uppercase tracking-widest transition-all active:scale-95",
                                    appliedPromo ? "text-primary border-primary/30" : "text-white/70"
                                )}>
                                    <Tag className="size-3" />
                                    {appliedPromo ? 'Promo Active' : 'Voucher'}
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-xs rounded-[2rem] p-8 border-none shadow-2xl bg-background/95 backdrop-blur-xl">
                                <DialogHeader>
                                    <DialogTitle className="font-headline font-black uppercase tracking-tighter text-2xl text-primary text-center">Promo Vault</DialogTitle>
                                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-center opacity-60 mt-1">Unlock your special discount</DialogDescription>
                                </DialogHeader>
                                <div className="space-y-6 mt-6">
                                    <Input 
                                        className="h-14 rounded-2xl bg-surface-container/50 border-none font-black uppercase tracking-widest text-center text-lg focus-visible:ring-1 focus-visible:ring-primary" 
                                        placeholder="CODE" 
                                        value={promoCode} 
                                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                    />
                                    <Button onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-xs bg-primary shadow-xl shadow-primary/20">
                                        {isValidatingPromo ? 'SYNCHRONIZING...' : 'APPLY PROMO'}
                                    </Button>
                                </div>
                            </DialogContent>
                        </Dialog>
                    </div>

                    {/* Horizontal Service Cards */}
                    <div className="flex gap-4 overflow-x-auto pb-6 no-scrollbar snap-x">
                        {rideConfig?.tiers?.map((tier) => {
                            const tierFare = calculateRideFare({ distanceMeters: distanceInKm * 1000, durationMinutes: parseInt(duration) || 0, config: tier });
                            const isActive = selectedClassId === tier.id;
                            const isPremium = tier.id === 'premium';
                            
                            return (
                                <div 
                                    key={tier.id}
                                    onClick={() => form.setValue('serviceClass', tier.id)}
                                    className={cn(
                                        "min-w-[140px] aspect-[3/4] relative rounded-3xl p-4 transition-all duration-300 snap-center flex flex-col justify-between overflow-hidden cursor-pointer active:scale-95 group",
                                        isActive 
                                            ? "bg-surface-container-high border border-primary/30 shadow-[0_0_20px_rgba(242,13,13,0.15)] opacity-100" 
                                            : "bg-surface-container-low border border-white/5 opacity-70 hover:opacity-100"
                                    )}
                                >
                                    {isActive && <div className="absolute -top-10 -right-10 w-24 h-24 bg-primary/20 blur-[40px] rounded-full"></div>}
                                    <div className="z-10">
                                        <div className={cn(
                                            "w-10 h-10 rounded-xl flex items-center justify-center mb-3 border transition-colors",
                                            isActive ? "bg-primary/20 border-primary/30 text-primary" : "bg-white/5 border-white/5 text-white/70"
                                        )}>
                                            {isPremium ? <Gem size={20} /> : <Car size={20} />}
                                        </div>
                                        <h3 className="font-extrabold text-sm uppercase tracking-tight">{tier.name}</h3>
                                        <p className="text-[10px] text-on-surface/50 leading-tight mt-1 truncate">{isPremium ? 'Premium luxury' : 'Daily travel'}</p>
                                    </div>
                                    <div className="z-10 mt-auto">
                                        <span className={cn("text-lg font-black", isActive ? "text-primary" : "text-on-surface")}>
                                            ₣{tierFare.toLocaleString()}
                                        </span>
                                        <div className="text-[10px] text-on-surface/40 mt-1">Nearby</div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Booking Action */}
                    <div className="mt-2 flex gap-3 items-center">
                        <Button 
                            onClick={form.handleSubmit(onSubmit)} 
                            disabled={isBooking || finalFare <= 0}
                            className="flex-1 h-14 bg-primary text-white font-black uppercase tracking-widest rounded-2xl shadow-[0_0_20px_rgba(242,13,13,0.4)] active:scale-95 transition-transform"
                        >
                            {isBooking ? (
                                <div className="flex items-center gap-2">
                                    <LoadingSpinner className="size-4" />
                                    <span>LOCKING...</span>
                                </div>
                            ) : (
                                <span>Initialize {appliedPromo && `(₣${finalFare.toLocaleString()})`}</span>
                            )}
                        </Button>
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="w-14 h-14 flex items-center justify-center bg-surface-container-highest rounded-2xl border border-white/10 active:scale-90 transition-transform">
                                    <SmartphoneNfc className="size-6 text-on-surface" />
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-xs rounded-[2rem] p-8 border-none shadow-2xl bg-background/95 backdrop-blur-xl">
                                <DialogHeader>
                                    <DialogTitle className="font-headline font-black uppercase tracking-tighter text-xl text-primary text-center">Settlement Node</DialogTitle>
                                </DialogHeader>
                                <div className="grid gap-3 mt-6">
                                    {paymentMethods.map(method => (
                                        <button
                                            key={method.id}
                                            onClick={() => { form.setValue('paymentMethod', method.id as any); }}
                                            className={cn(
                                                "flex items-center gap-4 p-4 rounded-2xl border transition-all active:scale-95",
                                                form.watch('paymentMethod') === method.id ? "bg-primary/10 border-primary/30 text-primary" : "bg-surface-container/30 border-white/5 text-white/70"
                                            )}
                                        >
                                            <method.icon className="size-5" />
                                            <span className="text-[10px] font-black uppercase tracking-widest">{method.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>
            </section>
        </main>

        {/* Bottom Navigation Shell */}
        <footer className="fixed bottom-0 w-full z-50 bg-background/95 dark:bg-[#120505]/95 backdrop-blur-lg rounded-t-3xl border-t border-white/10 shadow-[0_-4px_20px_rgba(0,0,0,0.5)] flex justify-around items-center h-20 pb-safe px-6">
            <Link className="flex flex-col items-center justify-center text-primary bg-primary/10 rounded-xl py-1 px-4 shadow-[0_0_10px_rgba(242,13,13,0.2)]" href="/ride">
                <Car className="size-6" strokeWidth={2.5} />
                <span className="font-headline text-[10px] font-bold uppercase tracking-widest mt-1">Ride</span>
            </Link>
            <Link className="flex flex-col items-center justify-center text-on-surface/40 hover:text-on-surface/80 transition-all" href="/activity">
                <ShieldCheck className="size-6" />
                <span className="font-headline text-[10px] font-bold uppercase tracking-widest mt-1">Activity</span>
            </Link>
            <Link className="flex flex-col items-center justify-center text-on-surface/40 hover:text-on-surface/80 transition-all" href="/wallet">
                <Wallet className="size-6" />
                <span className="font-headline text-[10px] font-bold uppercase tracking-widest mt-1">Wallet</span>
            </Link>
            <Link className="flex flex-col items-center justify-center text-on-surface/40 hover:text-on-surface/80 transition-all" href="/profile">
                <Badge className="size-6 p-0 flex items-center justify-center rounded-full border-none">
                     <img alt="" className="size-6 rounded-full" src={user?.photoURL || "https://avatar.vercel.sh/user"} />
                </Badge>
                <span className="font-headline text-[10px] font-bold uppercase tracking-widest mt-1">Profile</span>
            </Link>
        </footer>

        {/* Overlay "Glow Bloom" for active state effect */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-[80%] h-32 bg-primary/10 blur-[100px] pointer-events-none z-40"></div>
    </div>
  );
}

export default function RidePage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
  
  const { isLoaded, loadError } = useLoadScript({ 
    googleMapsApiKey: isKeyValid ? apiKey : '', 
    libraries,
  });

  if (!isKeyValid) {
      return (
          <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
              <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                  <Navigation size={40} />
              </div>
              <div className="space-y-2">
                  <h2 className="text-2xl font-black uppercase tracking-tighter">Geospatial Node Offline</h2>
                  <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                      Google Maps protocol requires a valid API key. Please initialize your environment to activate the mission deck.
                  </p>
              </div>
              <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                  Re-initialize Cluster
              </Button>
          </div>
      );
  }

  if (loadError) return <div className="flex min-h-screen items-center justify-center uppercase font-black text-primary animate-pulse bg-background p-8 text-center">Critical Map Node Failure. Verify API Manifest.</div>;
  if (!isLoaded) return <LoadingSpinner />;
  
  return (
    <Suspense fallback={<LoadingSpinner />}>
        <RidePageContent />
    </Suspense>
  );
}
