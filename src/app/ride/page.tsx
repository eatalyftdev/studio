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
import { Form, FormControl, FormField } from '@/components/ui/form';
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
  Star,
  Zap,
  Navigation,
  ShieldCheck,
  SmartphoneNfc,
  History,
  Info,
  Activity,
  ShieldAlert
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
  { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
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

  const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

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

  return (
    <div className="relative h-svh w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700">
        <Head>
            <title>LyftGo | Premium Ride-Hailing in Cameroon</title>
            <meta name="description" content="Book a premium ride with LyftGo. Instant pilot matching, secure wallet settlement, and real-time tracking." />
        </Head>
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
          <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background pointer-events-none"></div>
        </div>
      
        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between pointer-events-none">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center pointer-events-auto">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mb-0.5">Horizon Mobility</span>
                <h1 className="text-sm font-black uppercase tracking-widest mt-0.5">Mission Deck</h1>
            </div>
            <div className="flex items-center gap-2 pointer-events-auto">
                <Button variant="ghost" size="icon" className="size-11 rounded-2xl bg-card/40 backdrop-blur-md border border-border/50 text-foreground shadow-sm" onClick={() => setIsOverviewOpen(true)}>
                    <Info size={20} />
                </Button>
                <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-card/40 backdrop-blur-md border border-border/50 text-foreground shadow-sm" asChild>
                    <Link href="/notifications">
                        <Bell size={20} />
                        {hasUnread && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>}
                    </Link>
                </Button>
            </div>
        </header>

        <div className="absolute inset-0 z-10 flex flex-col md:flex-row pointer-events-none">
            <div className={cn(
                "pointer-events-auto w-full md:w-[400px] h-fit md:h-full mt-auto md:mt-0 transition-all duration-700 bg-background/95 md:bg-background/80 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col",
                "animate-in slide-in-from-bottom-full md:slide-in-from-left-full"
            )}>
                <div className="md:hidden w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2"></div>

                <div className="flex-1 overflow-y-auto no-scrollbar pt-4 md:pt-24 px-6 space-y-8 pb-40">
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 mb-2">
                            <Navigation className="text-primary size-4" />
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Route Planning</h3>
                        </div>
                        
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                                <div className="relative group space-y-3">
                                    <div className="absolute left-[1.15rem] top-1/2 -translate-y-1/2 w-0.5 h-12 border-l-2 border-dashed border-border/50 z-0"></div>
                                    
                                    <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all shadow-inner">
                                        <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20 shadow-sm"><LocateFixed size={14}/></div>
                                        <Autocomplete className="flex-1" onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                            <FormField control={form.control} name="pickupLocation" render={({ field }) => (
                                                <FormControl><Input className="bg-transparent border-none p-0 h-10 font-bold text-xs focus-visible:ring-0 placeholder:text-muted-foreground/20 text-foreground" {...field} /></FormControl>
                                            )} />
                                        </Autocomplete>
                                    </div>

                                    <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all shadow-inner">
                                        <div className="size-8 rounded-xl bg-background flex items-center justify-center text-foreground shrink-0 border border-border/50 shadow-sm"><MapPin size={14} /></div>
                                        <Autocomplete className="flex-1" onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                            <FormField control={form.control} name="dropoffLocation" render={({ field }) => (
                                                <FormControl><Input className="bg-transparent border-none p-0 h-10 font-bold text-xs focus-visible:ring-0 placeholder:text-muted-foreground/20 text-foreground" placeholder="Where to?" {...field} /></FormControl>
                                            )} />
                                        </Autocomplete>
                                    </div>
                                </div>

                                <section className="space-y-4 pt-4">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Asset Class</h3>
                                    <FormField
                                        control={form.control}
                                        name="serviceClass"
                                        render={({ field }) => (
                                            <RadioGroup onValueChange={field.onChange} value={field.value} className="grid grid-cols-2 gap-3">
                                                {rideConfig?.tiers.map(tier => {
                                                    const tierFare = calculateRideFare({ distanceMeters: distanceInKm * 1000, durationMinutes: parseInt(duration) || 0, config: tier });
                                                    return (
                                                        <Label key={tier.id} className={cn(
                                                            "flex flex-col items-start p-4 rounded-3xl border-2 transition-all duration-500 cursor-pointer relative overflow-hidden group",
                                                            field.value === tier.id ? "bg-primary border-primary shadow-xl shadow-primary/20 text-white" : "bg-card border-border/50 opacity-60 hover:opacity-100"
                                                        )}>
                                                            <RadioGroupItem value={tier.id} className="sr-only" />
                                                            <div className={cn("size-8 rounded-xl flex items-center justify-center mb-3 transition-colors", field.value === tier.id ? "bg-white/20" : "bg-secondary group-hover:bg-primary/10")}>
                                                                {tier.id === 'premium' ? <Gem size={16} /> : <Car size={16} />}
                                                            </div>
                                                            <span className="text-[8px] font-black uppercase tracking-[0.2em]">{tier.name}</span>
                                                            <div className="mt-1">
                                                                <span className="text-xl font-black tracking-tighter leading-none">
                                                                    ₣{tierFare.toLocaleString()}
                                                                </span>
                                                            </div>
                                                        </Label>
                                                    );
                                                })}
                                            </RadioGroup>
                                        )}
                                    />
                                </section>

                                <section className="space-y-4 pt-4">
                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Settlement Node</h3>
                                        <Dialog open={isPromoDialogOpen} onOpenChange={setIsPromoDialogOpen}>
                                            <DialogTrigger asChild>
                                                <button className={cn(
                                                    "flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all active:scale-95 shadow-sm",
                                                    appliedPromo ? "bg-green-500 border-green-500 text-white" : "bg-card border-border text-primary hover:bg-secondary"
                                                )}>
                                                    {appliedPromo ? <Star size={12} className="fill-current" /> : <Tag size={12} />}
                                                    <span className="text-[9px] font-black uppercase tracking-widest">
                                                        {appliedPromo ? 'Promo Active' : 'Voucher'}
                                                    </span>
                                                </button>
                                            </DialogTrigger>
                                            <DialogContent className="max-w-xs rounded-[2.5rem] p-8 border-none shadow-2xl bg-background">
                                                <DialogHeader>
                                                    <DialogTitle className="font-black uppercase tracking-tighter text-2xl text-primary text-center">Rewards Vault</DialogTitle>
                                                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest opacity-60 text-center mt-2">Synchronize campaign nodes</DialogDescription>
                                                </DialogHeader>
                                                <div className="space-y-6 pt-6">
                                                    <div className="relative group">
                                                        <Tag className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                                        <Input 
                                                            className="h-16 pl-12 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-[0.3em] text-center text-xl focus:ring-1 focus:ring-primary shadow-inner text-foreground" 
                                                            placeholder="VOUCHER" 
                                                            value={promoCode} 
                                                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                                        />
                                                    </div>
                                                    <Button onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo} className="w-full h-16 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20">
                                                        {isValidatingPromo ? 'Verifying...' : 'Unlock Discount'}
                                                    </Button>
                                                </div>
                                            </DialogContent>
                                        </Dialog>
                                    </div>

                                    <Controller
                                        name="paymentMethod"
                                        control={form.control}
                                        render={({ field }) => (
                                        <RadioGroup onValueChange={field.onChange} value={field.value} className="grid grid-cols-3 gap-3">
                                            {paymentMethods.map(method => (
                                                <Label key={method.id} className={cn(
                                                    "flex flex-col items-center justify-center gap-2 cursor-pointer p-3 rounded-2xl border-2 transition-all duration-500",
                                                    field.value === method.id ? "bg-primary/5 border-primary text-primary" : "bg-card border-transparent text-muted-foreground hover:bg-secondary"
                                                )}>
                                                    <RadioGroupItem value={method.id} className="sr-only" />
                                                    <method.icon size={18} />
                                                    <span className="text-[9px] font-black uppercase tracking-widest">{method.name}</span>
                                                </Label>
                                            ))}
                                        </RadioGroup>
                                        )}
                                    />
                                </section>
                            </form>
                        </Form>
                    </section>
                </div>

                <div className="p-6 md:p-8 bg-background/95 backdrop-blur-xl border-t border-border/50 shrink-0 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
                    <div className="flex justify-between items-center bg-card/50 p-5 rounded-[2.5rem] border border-border/50 shadow-inner">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] block mb-1">Final Total</span>
                            <div className="flex items-center gap-3">
                                <h2 className="text-3xl font-black tracking-tighter text-foreground leading-none">₣{finalFare.toLocaleString()}</h2>
                                {appliedPromo && <Badge variant="outline" className="border-green-500/20 text-green-500 bg-green-500/5 text-[8px] font-black uppercase shadow-sm">Saved ₣{discount.toLocaleString()}</Badge>}
                            </div>
                        </div>
                        <Button 
                            onClick={form.handleSubmit(onSubmit)} 
                            disabled={isBooking || finalFare <= 0} 
                            className="h-16 px-10 rounded-3xl bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-2xl shadow-primary/40 flex items-center gap-4 group overflow-hidden relative border border-white/10"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <span className="text-[11px] font-black uppercase tracking-[0.2em] relative z-10 text-white">{isBooking ? 'LOCKING' : 'INITIALIZE'}</span>
                            <Zap size={20} className="relative z-10 text-white group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500" />
                        </Button>
                    </div>
                    <div className="mt-6 flex items-center justify-center gap-3 opacity-20 hover:opacity-40 transition-opacity">
                        <ShieldCheck size={14} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync Active</span>
                    </div>
                </div>
            </div>
        </div>

        <Dialog open={isOverviewOpen} onOpenChange={setIsOverviewOpen}>
            <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                        <Car className="text-primary size-6 animate-pulse" /> Mobility Protocol
                    </DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Unified Smart Ride Intelligence</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-8">
                    <div className="space-y-6">
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">Verified Pilots</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every driver in the LyftGo network undergoes a rigorous biometric and professional audit node synchronization.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Zap size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">Real-Time Dispatch</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Our matching authority uses high-precision geospatial ranking to pair you with the nearest available pilot in under 60 seconds.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Wallet size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">EataPay Settlement</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Enjoy seamless, secure wallet payments. Top-up once and move infinitely without cash friction.</p>
                            </div>
                        </div>
                    </div>
                    <Button onClick={() => setIsOverviewOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge Protocol</Button>
                </div>
            </DialogContent>
        </Dialog>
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
  return <RidePageContent />;
}
