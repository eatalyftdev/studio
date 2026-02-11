'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { ArrowLeft, History, Mail, Package, ShieldCheck, Search, MapPin, LocateFixed, Package2, Rocket, Bike, Zap, ArrowRight, Tag, X, Sparkles, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer } from '@react-google-maps/api';
import { useToast } from '@/hooks/use-toast';
import { doc } from 'firebase/firestore';
import { validatePromoCode } from '@/lib/promo-engine';
import BottomNav from '@/components/bottom-nav';
import { useBooking } from '@/hooks/use-booking';
import { Badge } from '@/components/ui/badge';

const packageSizes = [
    { id: 'small', label: 'Small', description: 'Documents', icon: Mail },
    { id: 'medium', label: 'Medium', description: 'Parcel Box', icon: Package },
    { id: 'large', label: 'Large', description: 'Heavy Cargo', icon: Package2 },
];

const deliverySpeeds = [
    { id: 'eco', label: 'Bike Courier', time: '45-60 mins', icon: Bike, tag: 'Eco', enabled: true, priceMultiplier: 1.0 },
    { id: 'express', label: 'Turbo Express', time: '20-30 mins', icon: Zap, tag: 'Popular', enabled: true, priceMultiplier: 1.5 },
    { id: 'drone', label: 'Hyper Drone', time: '10-15 mins', icon: Rocket, tag: 'Fast', enabled: false, priceMultiplier: 3.0 },
];

const libraries: ('places')[] = ['places'];
const mapContainerStyle = {
  width: '100%',
  height: '100%',
};
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212a37" }] },
];

const mapOptions = {
    disableDefaultUI: true,
    zoomControl: false,
    styles: darkMapStyle,
};

type MarkerPosition = { lat: number; lng: number } | null;

type ParcelConfig = {
    perKmCost: number;
    weightTiers: { minWeight: number; maxWeight: number; baseFare: number; baseKm: number; }[];
};

function ParcelPageContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const { requestParcel, isBooking } = useBooking();
  
  const [pickupLocation, setPickupLocation] = useState('Locating...');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemDescription, setItemDescription] = useState('');

  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);

  const [pickupPosition, setPickupPosition] = useState<MarkerPosition>(null);
  const [dropoffPosition, setDropoffPosition] = useState<MarkerPosition>(null);
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  
  const [weight, setWeight] = useState(2.5);
  const [selectedSize, setSelectedSize] = useState('medium');
  const [selectedSpeed, setSelectedSpeed] = useState('eco');

  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const { data: wallet } = useDoc<any>(walletRef);

  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/parcels', 'config') : null, [firestore]);
  const { data: config, isLoading: isConfigLoading } = useDoc<ParcelConfig>(configRef);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (location && window.google && pickupLocation === 'Locating...') {
      const latlng = { lat: location.latitude, lng: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: latlng }, (results, status) => {
        if (status === 'OK' && results && results[0]) {
          setPickupLocation(results[0].formatted_address);
        } else {
          setPickupLocation('Current Location');
        }
      });
    }
  }, [location, pickupLocation]);
  
  const calculateRoute = React.useCallback(() => {
    if (!window.google || !pickupPosition || !dropoffPosition) {
      setDirectionsResponse(null);
      setDistance('');
      setDuration('');
      return;
    }
  
    const directionsService = new google.maps.DirectionsService();
  
    directionsService.route(
      {
        origin: pickupPosition,
        destination: dropoffPosition,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResponse(result);
          setDistance(result.routes[0].legs[0].distance?.text ?? '');
          setDuration(result.routes[0].legs[0].duration?.text ?? '');
        }
      }
    );
  }, [pickupPosition, dropoffPosition]);

  useEffect(() => {
      calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete) {
        const place = pickupAutocomplete.getPlace();
        if (place.formatted_address) setPickupLocation(place.formatted_address);
        if (place.geometry?.location) setPickupPosition({ lat: place.geometry.location.lat(), lng: place.geometry.location.lng() });
    }
  }
  
  const handleDropoffPlaceChanged = () => {
      if (dropoffAutocomplete) {
          const place = dropoffAutocomplete.getPlace();
          if (place.formatted_address) setDropoffLocation(place.formatted_address);
          if (place.geometry?.location) setDropoffPosition({ lat: place.geometry.location.lat(), lng: place.geometry.location.lng() });
      }
  }

  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;

  const basePrice = useMemo(() => {
    if (distanceInKm <= 0 || !config) return 0;
    
    const tier = config.weightTiers.find(t => weight >= t.minWeight && weight <= t.maxWeight) || config.weightTiers[0];
    if (!tier) return 0;

    let fare = tier.baseFare;
    if (distanceInKm > tier.baseKm) {
        fare += (distanceInKm - tier.baseKm) * (config.perKmCost || 500);
    }

    const speed = deliverySpeeds.find(s => s.id === selectedSpeed);
    if (speed) {
        fare *= speed.priceMultiplier;
    }

    return Math.round(fare);
  }, [weight, distanceInKm, config, selectedSpeed]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const estimatedPrice = Math.max(0, basePrice - discount);

  const canConfirm = !!(selectedSize && weight > 0 && distanceInKm > 0 && estimatedPrice > 0 && itemName.trim().length > 0);

  const handleApplyPromo = async () => {
    if (!promoCode || !firestore || !user) return;
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoCode(firestore, promoCode, user.uid, 'Parcels', basePrice);
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!", description: `You saved ₣${result.discountAmount?.toLocaleString()}` });
        } else {
            toast({ variant: 'destructive', title: "Promo Rejected", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Error", description: error.message });
    } finally {
        setIsValidatingPromo(false);
    }
  }

  const handleConfirmRequest = async () => {
    if (!canConfirm || !user || !pickupPosition || !dropoffPosition) return;

    await requestParcel({
        pickupLocation,
        dropoffLocation,
        pickupCoords: pickupPosition,
        dropoffCoords: dropoffPosition,
        packageSize: selectedSize,
        packageWeight: weight,
        deliverySpeed: selectedSpeed,
        itemName,
        itemDescription,
        price: estimatedPrice,
        ...(appliedPromo && { 
            promoId: appliedPromo.promo.id,
            promoCode: appliedPromo.promo.code,
            discount: appliedPromo.discountAmount
        }),
    });
  }

  if (isUserLoading || isConfigLoading || !user) return <LoadingSpinner />;

  return (
     <div className="flex min-h-screen flex-col bg-background text-foreground font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-700 transition-colors">
      <header className="sticky top-0 z-50 flex items-center justify-between p-4 bg-background/90 backdrop-blur-md border-b border-border/50">
        <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
          <ArrowLeft size={20} />
        </Button>
        <h1 className="text-base font-black uppercase tracking-[0.2em]">Logistics Hub</h1>
        <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50 relative" onClick={() => router.push('/parcel/history')}>
          <History size={20} />
        </Button>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-8 pb-80">
        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Route Intelligence</h3>
            <div className="bg-card rounded-[1.5rem] p-5 border border-border/50 shadow-sm relative overflow-hidden">
                <div className="h-40 w-full rounded-2xl overflow-hidden mb-6 border border-border/50 shadow-inner">
                    <GoogleMap mapContainerStyle={mapContainerStyle} center={pickupPosition || {lat: 4.04, lng: 9.7}} zoom={12} options={mapOptions}>
                        {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeWeight: 5, strokeOpacity: 0.8 } }} />}
                    </GoogleMap>
                </div>
                
                <div className="space-y-6 relative pl-2">
                    <div className="absolute left-[15px] top-3 bottom-3 w-0.5 border-l-2 border-dashed border-border/50 z-0"></div>
                    <div className="flex items-center gap-4 relative z-10">
                        <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 text-primary border border-primary/20 shadow-sm"><LocateFixed className="size-4"/></div>
                        <div className="flex-1 min-w-0">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">Pick-up Node</Label>
                            <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <Input className="w-full bg-transparent border-none p-0 text-sm font-bold placeholder:text-muted-foreground/50 h-auto focus-visible:ring-0" value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)}/>
                            </Autocomplete>
                        </div>
                    </div>
                    <div className="flex items-center gap-4 relative z-10">
                        <div className="size-8 rounded-xl bg-background flex items-center justify-center shrink-0 text-foreground border border-border/50 shadow-sm"><MapPin className="size-4" /></div>
                        <div className="flex-1 min-w-0">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">Destination Node</Label>
                            <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <Input className="w-full bg-transparent border-none p-0 text-sm font-bold placeholder:text-muted-foreground/50 h-auto focus-visible:ring-0" placeholder="Set drop-off location" value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)}/>
                            </Autocomplete>
                        </div>
                    </div>
                </div>
            </div>
        </section>
        
        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Asset Specification</h3>
            <div className="bg-card rounded-[1.5rem] p-6 border border-border/50 shadow-sm space-y-6">
                <div>
                    <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1 mb-2 block">Item Category</Label>
                    <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold placeholder:font-medium" placeholder="e.g. Corporate Documents, Fragile Gift" value={itemName} onChange={(e) => setItemName(e.target.value)}/>
                </div>
                <div className="grid grid-cols-3 gap-3">
                    {packageSizes.map(size => (
                        <div key={size.id} onClick={() => setSelectedSize(size.id)} className={cn("flex flex-col items-center justify-center p-4 rounded-2xl border transition-all cursor-pointer", selectedSize === size.id ? "bg-primary/5 border-primary text-primary" : "bg-secondary/30 border-border/50 text-muted-foreground")}>
                            <size.icon className="size-6 mb-2" />
                            <span className="text-[10px] font-black uppercase tracking-tighter">{size.label}</span>
                        </div>
                    ))}
                </div>
                <div className="pt-2">
                    <div className="flex justify-between items-center mb-4 px-1">
                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Estimated Weight</Label>
                        <span className="text-sm font-black text-primary">{weight.toFixed(1)} <span className="text-[10px] uppercase font-bold text-muted-foreground">KG</span></span>
                    </div>
                    <Slider defaultValue={[weight]} max={20} min={0.5} step={0.5} onValueChange={(v) => setWeight(v[0])} />
                </div>
            </div>
        </section>

        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Priority Selection</h3>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
                {deliverySpeeds.map(speed => (
                     <div key={speed.id} onClick={() => speed.enabled && setSelectedSpeed(speed.id)} className={cn("min-w-[160px] p-5 rounded-[1.5rem] border bg-card transition-all cursor-pointer relative overflow-hidden group", selectedSpeed === speed.id ? "border-primary shadow-xl shadow-primary/10" : "border-border/50 opacity-60", !speed.enabled && "opacity-30 grayscale cursor-not-allowed")}>
                        <div className={cn("size-10 rounded-xl flex items-center justify-center mb-4 transition-colors", selectedSpeed === speed.id ? "bg-primary text-white" : "bg-secondary")}><speed.icon size={20} /></div>
                        <h4 className="font-black text-sm uppercase tracking-tighter mb-1">{speed.label}</h4>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-4">± {speed.time}</p>
                        <p className="text-lg font-black text-foreground">₣{(basePrice * speed.priceMultiplier / (deliverySpeeds.find(s => s.id === selectedSpeed)?.priceMultiplier || 1)).toLocaleString()}</p>
                        {speed.tag === 'Popular' && <div className="absolute top-4 right-[-20px] bg-primary text-white text-[8px] font-black px-6 py-1 rotate-45 uppercase tracking-widest shadow-lg">Hero</div>}
                     </div>
                ))}
            </div>
        </section>

        <section className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Promotional Vault</h3>
            <div className="bg-card rounded-[1.5rem] p-2 border border-border/50 shadow-sm flex gap-3">
                <div className="relative flex-1 group">
                    <Tag className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <Input className="pl-10 h-12 bg-secondary/50 border-none rounded-xl font-black uppercase tracking-widest" placeholder="VOUCHER CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} disabled={!!appliedPromo || isValidatingPromo}/>
                </div>
                {appliedPromo ? (
                    <Button variant="destructive" size="icon" className="h-12 w-12 rounded-xl" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}><X /></Button>
                ) : (
                    <Button className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>{isValidatingPromo ? '...' : 'Verify'}</Button>
                )}
            </div>
        </section>
      </main>

      <footer className={cn("fixed bottom-32 left-6 right-6 z-40 transition-all duration-500 ease-in-out", canConfirm ? "translate-y-0 opacity-100" : "translate-y-20 opacity-0 pointer-events-none")}>
        <div className="bg-background/95 backdrop-blur-xl border border-border/50 rounded-[2rem] p-6 shadow-2xl shadow-black/50">
            <div className="flex flex-col gap-4">
                <div className="flex justify-between items-end px-1">
                    <div>
                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] block mb-1">Total Settlement</span>
                        <div className="flex items-center gap-2">
                            {appliedPromo && basePrice > 0 && <span className="text-muted-foreground text-sm font-bold line-through">₣{basePrice.toLocaleString()}</span>}
                            <h2 className="text-3xl font-black tracking-tighter text-primary">₣{estimatedPrice.toLocaleString()}</h2>
                        </div>
                    </div>
                    <div className="text-right">
                        <span className="text-[9px] font-black text-green-500 uppercase tracking-[0.2em] block mb-1">Earn Stars</span>
                        <div className="flex items-center gap-1.5 justify-end text-foreground font-black">
                            <Star size={12} className="text-amber-500 fill-current" />
                            <span className="text-sm">+{Math.floor(estimatedPrice * 0.1)} Pts</span>
                        </div>
                    </div>
                </div>
                <Button onClick={handleConfirmRequest} disabled={!canConfirm || isBooking} className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl flex items-center justify-between px-6 shadow-xl shadow-primary/20 active:scale-[0.98] transition-all group">
                    <span className="text-sm tracking-widest uppercase">{isBooking ? 'Synchronizing...' : (wallet && wallet.balance < estimatedPrice ? 'Insufficient Balance' : 'Initialize Dispatch')}</span>
                    <div className="bg-white/20 p-2 rounded-xl group-hover:translate-x-1 transition-transform border border-white/10"><ArrowRight size={5} className="text-white" /></div>
                </Button>
            </div>
        </div>
      </footer>
      <BottomNav />
    </div>
  );
}

export default function ParcelPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey ?? '', libraries: ['places'] });
    if (loadError) return <div className="flex h-screen items-center justify-center p-8 text-center text-destructive font-bold uppercase bg-background">Critical Map Protocol Failure</div>;
    if (!isLoaded) return <LoadingSpinner />;
    return <ParcelPageContent />;
}