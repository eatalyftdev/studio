'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { 
    ArrowLeft, 
    History, 
    Mail, 
    Package, 
    ShieldCheck, 
    Search, 
    MapPin, 
    LocateFixed, 
    Package2, 
    Bike, 
    Zap, 
    ArrowRight, 
    Tag, 
    X, 
    Sparkles, 
    Star, 
    Navigation,
    Info,
    ChevronDown
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { useToast } from '@/hooks/use-toast';
import { doc } from 'firebase/firestore';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import BottomNav from '@/components/bottom-nav';
import { useBooking } from '@/hooks/use-booking';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

const packageSizes = [
    { id: 'small', label: 'Small', description: 'Docs', icon: Mail },
    { id: 'medium', label: 'Medium', description: 'Box', icon: Package },
    { id: 'large', label: 'Large', description: 'Cargo', icon: Package2 },
];

const deliverySpeeds = [
    { id: 'eco', label: 'Standard', time: '45-60 mins', icon: Bike, multiplier: 1.0 },
    { id: 'express', label: 'Turbo', time: '20-30 mins', icon: Zap, multiplier: 1.5 },
];

const libraries: ('places')[] = ['places'];
const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const mapOptions = { disableDefaultUI: true, zoomControl: false, styles: darkMapStyle };

function ParcelHubContent() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const { requestParcel, isBooking } = useBooking();
  
  const [pickupLocation, setPickupLocation] = useState('Locating...');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [itemName, setItemName] = useState('');
  const [pickupAutocomplete, setPickupAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAutocomplete, setDropoffAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [pickupPosition, setPickupPosition] = useState<{lat: number, lng: number} | null>(null);
  const [dropoffPosition, setDropoffPosition] = useState<{lat: number, lng: number} | null>(null);
  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [weight, setWeight] = useState(2.5);
  const [selectedSize, setSelectedSize] = useState('medium');
  const [selectedSpeed, setSelectedSpeed] = useState('eco');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const mapRef = useRef<google.maps.Map | null>(null);

  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/parcels', 'config') : null, [firestore]);
  const { data: config, isLoading: isConfigLoading } = useDoc<any>(configRef);

  useEffect(() => {
    if (location && window.google && pickupLocation === 'Locating...') {
      const latlng = { lat: location.latitude, lng: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: latlng }, (results, status) => {
        if (status === 'OK' && results && results[0]) setPickupLocation(results[0].formatted_address);
        else setPickupLocation('Current Location');
      });
    }
  }, [location, pickupLocation]);
  
  useEffect(() => {
    if (!window.google || !pickupPosition || !dropoffPosition) return;
    const svc = new google.maps.DirectionsService();
    svc.route({ origin: pickupPosition, destination: dropoffPosition, travelMode: google.maps.TravelMode.DRIVING }, (res, stat) => {
        if (stat === 'OK' && res) {
            setDirectionsResponse(res);
            setDistance(res.routes[0].legs[0].distance?.text ?? '');
            setDuration(res.routes[0].legs[0].duration?.text ?? '');
            if (mapRef.current) {
                const bounds = new google.maps.LatLngBounds();
                bounds.extend(pickupPosition);
                bounds.extend(dropoffPosition);
                mapRef.current.fitBounds(bounds, 80);
            }
        }
    });
  }, [pickupPosition, dropoffPosition]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete !== null) {
      const place = pickupAutocomplete.getPlace();
      if (place.formatted_address) {
        setPickupLocation(place.formatted_address);
      }
      if (place.geometry?.location) {
        setPickupPosition({
          lat: place.geometry.location.lat(),
          lng: place.geometry.location.lng(),
        });
      }
    }
  };

  const handleDropoffPlaceChanged = () => {
    if (dropoffAutocomplete !== null) {
      const place = dropoffAutocomplete.getPlace();
      if (place.formatted_address) {
        setDropoffLocation(place.formatted_address);
      }
      if (place.geometry?.location) {
        setDropoffPosition({
          lat: place.geometry.location.lat(),
          lng: place.geometry.location.lng(),
        });
      }
    }
  };

  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;

  const estimatedPrice = useMemo(() => {
    if (distanceInKm <= 0 || !config) return 0;
    const tier = config.weightTiers?.find((t: any) => weight >= t.minWeight && weight <= t.maxWeight) || config.weightTiers?.[0];
    if (!tier) return 500;
    let fare = tier.baseFare + (Math.max(0, distanceInKm - tier.baseKm) * config.perKmCost);
    const speed = deliverySpeeds.find(s => s.id === selectedSpeed);
    if (speed) fare *= speed.multiplier;
    const disc = appliedPromo ? appliedPromo.discountAmount : 0;
    return Math.max(0, Math.round(fare - disc));
  }, [weight, distanceInKm, config, selectedSpeed, appliedPromo]);

  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({ code: promoCode, userId: user.uid, serviceType: 'Parcels', orderAmount: estimatedPrice + (appliedPromo?.discountAmount || 0) });
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Voucher Synchronized" });
        } else {
            toast({ variant: 'destructive', title: "Voucher Rejection", description: result.error });
        }
    } catch (e) {
        toast({ variant: 'destructive', title: "Validation Error" });
    } finally {
        setIsValidatingPromo(false);
    }
  }

  const handleConfirm = async () => {
    if (!user || !pickupPosition || !dropoffPosition || estimatedPrice <= 0) return;
    await requestParcel({
        pickupLocation, dropoffLocation, pickupCoords: pickupPosition, dropoffCoords: dropoffPosition,
        packageSize: selectedSize, packageWeight: weight, deliverySpeed: selectedSpeed, itemName, price: estimatedPrice,
        ...(appliedPromo && { promoId: appliedPromo.promo.id, promoCode: appliedPromo.promo.code, discount: appliedPromo.discountAmount })
    });
  }

  if (isUserLoading || isConfigLoading) return <LoadingSpinner />;

  return (
    <div className="relative h-svh w-full overflow-hidden bg-background text-foreground font-display transition-colors duration-700 antialiased selection:bg-primary selection:text-white">
        <div className="absolute inset-0 z-0">
            <GoogleMap
                onLoad={(m) => { mapRef.current = m; }}
                mapContainerStyle={mapContainerStyle}
                center={pickupPosition || { lat: 4.04, lng: 9.7 }}
                zoom={13}
                options={mapOptions}
            >
                {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6 } }} />}
                {pickupPosition && <MarkerF position={pickupPosition} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
                {dropoffPosition && <MarkerF position={dropoffPosition} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
            </GoogleMap>
            <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background pointer-events-none"></div>
        </div>

        <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between pointer-events-none">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Logistics</span>
                <h1 className="text-sm font-black uppercase tracking-widest mt-0.5">Mission Hub</h1>
            </div>
            <Button variant="ghost" size="icon" className="size-11 rounded-2xl bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm" asChild>
                <Link href="/parcel/history"><History size={20} /></Link>
            </Button>
        </header>

        <div className="absolute inset-0 z-10 flex flex-col md:flex-row pointer-events-none">
            <div className={cn(
                "pointer-events-auto w-full md:w-[400px] h-fit md:h-full mt-auto md:mt-0 transition-all duration-700 bg-background/95 md:bg-background/80 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col",
                "max-h-[75vh] md:max-h-full",
                "animate-in slide-in-from-bottom-full md:slide-in-from-left-full"
            )}>
                <div className="md:hidden w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2 shrink-0"></div>

                <div className="flex-1 overflow-y-auto no-scrollbar pt-4 md:pt-24 px-6 space-y-10">
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 mb-2 px-1">
                            <Navigation className="text-primary size-4" />
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Route Corridor</h3>
                        </div>
                        
                        <div className="relative group space-y-3">
                            <div className="absolute left-[1.15rem] top-1/2 -translate-y-1/2 w-0.5 h-12 border-l-2 border-dashed border-border/50 z-0"></div>
                            
                            <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all">
                                <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20 shadow-sm"><LocateFixed size={14}/></div>
                                <Autocomplete className="flex-1" onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <Input className="bg-transparent border-none p-0 h-10 font-bold text-xs focus-visible:ring-0 placeholder:text-muted-foreground/20" value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)} />
                                </Autocomplete>
                            </div>

                            <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all">
                                <div className="size-8 rounded-xl bg-background flex items-center justify-center text-foreground shrink-0 border border-border/50 shadow-sm"><MapPin size={14} /></div>
                                <Autocomplete className="flex-1" onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <Input className="bg-transparent border-none p-0 h-10 font-bold text-xs focus-visible:ring-0 placeholder:text-muted-foreground/20" placeholder="Destination Hub" value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)} />
                                </Autocomplete>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Asset Node</h3>
                        <div className="bg-card/50 rounded-[2rem] p-6 border border-border/50 shadow-sm space-y-6">
                            <div className="space-y-2">
                                <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Item Identity</Label>
                                <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold placeholder:font-medium shadow-inner" placeholder="e.g. Bio-Medical Samples" value={itemName} onChange={(e) => setItemName(e.target.value)} />
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                {packageSizes.map(size => (
                                    <div key={size.id} onClick={() => setSelectedSize(size.id)} className={cn("flex flex-col items-center justify-center p-4 rounded-2xl border-2 transition-all cursor-pointer group", selectedSize === size.id ? "bg-primary/5 border-primary text-primary" : "bg-secondary/30 border-transparent text-muted-foreground hover:bg-secondary")}>
                                        <size.icon className={cn("size-6 mb-2 transition-transform duration-500", selectedSize === size.id ? "scale-110" : "opacity-40")} />
                                        <span className="text-[9px] font-black uppercase tracking-widest">{size.label}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="space-y-4">
                                <div className="flex justify-between items-center px-1">
                                    <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Manifest Weight</Label>
                                    <span className="text-sm font-black text-primary">{weight.toFixed(1)} <span className="text-[10px] uppercase font-bold text-muted-foreground">KG</span></span>
                                </div>
                                <Slider defaultValue={[weight]} max={20} min={0.5} step={0.5} onValueChange={(v) => setWeight(v[0])} />
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Dispatch Speed</h3>
                        <div className="grid grid-cols-2 gap-3">
                            {deliverySpeeds.map(speed => (
                                <div key={speed.id} onClick={() => setSelectedSpeed(speed.id)} className={cn("p-5 rounded-[2rem] border-2 bg-card transition-all cursor-pointer relative overflow-hidden group", selectedSpeed === speed.id ? "border-primary shadow-xl shadow-primary/10" : "border-border/50 opacity-60")}>
                                    <div className={cn("size-10 rounded-xl flex items-center justify-center mb-4 transition-colors", selectedSpeed === speed.id ? "bg-primary text-white" : "bg-secondary")}><speed.icon size={20} /></div>
                                    <h4 className="font-black text-sm uppercase tracking-tighter mb-1">{speed.label}</h4>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">± {speed.time}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="space-y-4 pt-4">
                        <div className="flex items-center justify-between mb-2 px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Settlement Context</h3>
                            <button className={cn("flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all active:scale-95 shadow-sm", appliedPromo ? "bg-green-500 border-green-500 text-white" : "bg-card border-border text-primary hover:bg-secondary")}>
                                {appliedPromo ? <Star size={12} className="fill-current" /> : <Tag size={12} />}
                                <span className="text-[9px] font-black uppercase tracking-widest">Voucher Vault</span>
                            </button>
                        </div>
                        <div className="bg-card rounded-[2rem] p-2 border border-border/50 shadow-sm flex gap-3">
                            <Input className="pl-6 h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-[0.3em] text-xs" placeholder="PROMO CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} />
                            <Button className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px]" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>{isValidatingPromo ? '...' : 'Apply'}</Button>
                        </div>
                    </section>
                </div>

                <div className="p-6 md:p-8 bg-background/95 border-t border-border/50 shrink-0 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
                    <div className="flex justify-between items-center bg-card/50 p-5 rounded-[2.5rem] border border-border/50 shadow-inner">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] block mb-1">Final Settlement</span>
                            <div className="flex items-center gap-3">
                                <h2 className="text-3xl font-black tracking-tighter text-foreground leading-none">₣{estimatedPrice.toLocaleString()}</h2>
                                {appliedPromo && <Badge variant="outline" className="border-green-500/20 text-green-500 bg-green-500/5 text-[8px] font-black uppercase shadow-sm">Saved ₣{appliedPromo.discountAmount}</Badge>}
                            </div>
                        </div>
                        <Button 
                            onClick={handleConfirm} 
                            disabled={isBooking || estimatedPrice <= 0 || !itemName} 
                            className="h-16 px-10 rounded-3xl bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-2xl shadow-primary/40 flex items-center gap-4 group overflow-hidden relative"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <span className="text-[11px] font-black uppercase tracking-[0.2em] relative z-10 text-white">{isBooking ? 'LOCKING' : 'DISPATCH'}</span>
                            <Zap size={20} className="relative z-10 text-white group-hover:scale-110 group-hover:rotate-12 transition-transform" />
                        </Button>
                    </div>
                    <div className="mt-6 flex items-center justify-center gap-3 opacity-20 hover:opacity-40 transition-opacity">
                        <ShieldCheck size={14} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync Active</span>
                    </div>
                </div>
            </div>
        </div>
        <BottomNav />
    </div>
  );
}

export default function ParcelHubPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const { isLoaded, loadError } = useLoadScript({ googleMapsApiKey: apiKey ?? '', libraries });
    if (loadError) return <div className="flex h-svh items-center justify-center text-primary font-black uppercase">Critical Map Protocol Failure</div>;
    if (!isLoaded) return <LoadingSpinner />;
    return <ParcelHubContent />;
}