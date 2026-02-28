'use client';

/**
 * @fileOverview Redefined Horizon Parcel Hub.
 * High-fidelity logistics terminal featuring flexible dual-pane architecture.
 * Synchronized with the EataSync matching grid and real-time geospatial manifests.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore } from '@/firebase';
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
    ChevronDown,
    Activity,
    Weight,
    Boxes,
    Truck,
    Clock,
    ShieldAlert,
    Loader2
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
import Head from 'next/head';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const packageSizes = [
    { id: 'small', label: 'Documents', description: 'Up to 1kg', icon: Mail },
    { id: 'medium', label: 'Standard', description: '1-5kg', icon: Package },
    { id: 'large', label: 'Bulk Asset', description: '5-20kg', icon: Package2 },
];

const deliverySpeeds = [
    { id: 'eco', label: 'Economy', time: '± 60m', icon: Bike, multiplier: 1.0, color: 'text-blue-500' },
    { id: 'express', label: 'Turbo', time: '± 20m', icon: Zap, multiplier: 1.5, color: 'text-primary' },
];

const libraries: ('places')[] = ['places'];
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
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');
  const [weight, setWeight] = useState(2.5);
  const [selectedSize, setSelectedSize] = useState('medium');
  const [selectedSpeed, setSelectedSpeed] = useState('eco');
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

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
        else setPickupLocation('Current Node');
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
                mapRef.current.fitBounds(bounds, 100);
            }
        }
    });
  }, [pickupPosition, dropoffPosition]);

  const handlePickupPlaceChanged = () => {
    if (pickupAutocomplete !== null) {
      const place = pickupAutocomplete.getPlace();
      if (place.formatted_address) setPickupLocation(place.formatted_address);
      if (place.geometry?.location) {
        setPickupPosition({ lat: place.geometry.location.lat(), lng: place.geometry.location.lng() });
      }
    }
  };

  const handleDropoffPlaceChanged = () => {
    if (dropoffAutocomplete !== null) {
      const place = dropoffAutocomplete.getPlace();
      if (place.formatted_address) setDropoffLocation(place.formatted_address);
      if (place.geometry?.location) {
        setDropoffPosition({ lat: place.geometry.location.lat(), lng: place.geometry.location.lng() });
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
    if (estimatedPrice <= 0) {
        toast({ variant: 'destructive', title: "Route Required", description: "Set your destination node first." });
        return;
    }
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({ code: promoCode, userId: user.uid, serviceType: 'Parcels', orderAmount: estimatedPrice + (appliedPromo?.discountAmount || 0) });
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Voucher Synchronized" });
        } else {
            toast({ variant: 'destructive', title: "Voucher Rejected", description: result.error });
        }
    } catch (e) {
        toast({ variant: 'destructive', title: "Validation node offline" });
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

  return (
    <div className="flex h-screen w-full flex-col md:flex-row overflow-hidden bg-background text-foreground font-display transition-colors duration-700 antialiased selection:bg-primary selection:text-white">
        <Head>
            <title>E-Send | Real-time Parcel Tracking & Logistics</title>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
            <meta name="description" content="Send and track parcels across Cameroon with E-Send. Real-time geospatial dispatch and verified logistics pilots." />
        </Head>

        {/* Map Layer Cluster */}
        <div className="flex-1 relative order-1 md:order-2">
            <GoogleMap
                onLoad={(m) => { mapRef.current = m; }}
                mapContainerStyle={mapContainerStyle}
                center={pickupPosition ? { lat: pickupPosition.latitude, lng: pickupPosition.longitude } : { lat: 4.04, lng: 9.7 }}
                zoom={13}
                options={mapOptions}
            >
                {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 6 } }} />}
                {pickupPosition && <MarkerF position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
                {dropoffPosition && <MarkerF position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
            </GoogleMap>
            <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background/20 pointer-events-none"></div>

            {/* Mobile Header Overlay */}
            <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between pointer-events-none md:hidden">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-sm active:scale-95 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mb-0.5">Logistics Hub</span>
                    <div className="flex items-center gap-2 bg-card/40 backdrop-blur-md px-4 py-1 rounded-full border border-border/50 shadow-sm">
                        <span className="size-1.5 rounded-full bg-primary animate-pulse"></span>
                        <h1 className="text-[10px] font-black uppercase tracking-widest">AM-04 Grid Sync</h1>
                    </div>
                </div>
                <div className="flex items-center gap-2 pointer-events-auto">
                    <Button variant="ghost" size="icon" className="size-11 rounded-2xl bg-card/40 backdrop-blur-md border border-border/50 text-foreground shadow-sm" onClick={() => setIsInfoOpen(true)}>
                        <Info size={20} />
                    </Button>
                </div>
            </header>
        </div>

        {/* Logistics Manifest & Booking Terminal */}
        <aside className={cn(
            "w-full md:w-[420px] lg:w-[480px] bg-background border-t md:border-t-0 md:border-r border-border/50 shadow-2xl flex flex-col z-30 order-2 md:order-1 transition-all duration-700",
            "h-[60%] md:h-full shrink-0"
        )}>
            {/* Desktop Header Node */}
            <header className="hidden md:flex items-center justify-between p-8 border-b border-border/10">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Logistics Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none mt-1">E-Send Terminal</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="size-11 rounded-2xl bg-secondary/50" onClick={() => setIsInfoOpen(true)}>
                        <Info size={20} />
                    </Button>
                    <Button asChild variant="ghost" size="icon" className="size-11 rounded-2xl bg-secondary/50 transition-all border border-border/50 shadow-sm">
                        <Link href="/parcel/history"><History size={20} /></Link>
                    </Button>
                </div>
            </header>

            <div className="flex-1 overflow-y-auto no-scrollbar pb-40">
                <div className="p-6 md:p-10 space-y-10">
                    <section className="space-y-4">
                        <div className="flex items-center justify-between px-1">
                            <div className="flex items-center gap-2">
                                <Navigation className="text-primary size-4" />
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Corridor Manifest</h3>
                            </div>
                            {distance && <Badge variant="outline" className="text-[8px] font-black h-5 border-primary/20 text-primary">{distance} • {duration}</Badge>}
                        </div>
                        
                        <div className="relative group space-y-3">
                            <div className="absolute left-[1.15rem] top-1/2 -translate-y-1/2 w-0.5 h-12 border-l-2 border-dashed border-border/50 z-0 opacity-40"></div>
                            
                            <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1.5 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all shadow-inner">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20 shadow-sm"><LocateFixed size={18}/></div>
                                <Autocomplete className="flex-1" onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <Input className="bg-transparent border-none p-0 h-10 font-bold text-sm focus-visible:ring-0 placeholder:text-muted-foreground/30 text-foreground" value={pickupLocation} onChange={(e) => setPickupLocation(e.target.value)} />
                                </Autocomplete>
                            </div>

                            <div className="relative z-10 flex items-center gap-3 bg-secondary/50 p-1.5 rounded-2xl border border-border/50 focus-within:border-primary/30 transition-all shadow-inner">
                                <div className="size-10 rounded-xl bg-background flex items-center justify-center text-foreground shrink-0 border border-border/50 shadow-sm"><MapPin size={18} /></div>
                                <Autocomplete className="flex-1" onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                    <Input className="bg-transparent border-none p-0 h-10 font-bold text-sm focus-visible:ring-0 placeholder:text-muted-foreground/30 text-foreground" placeholder="Target Destination Hub" value={dropoffLocation} onChange={(e) => setDropoffLocation(e.target.value)} />
                                </Autocomplete>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex items-center gap-2 px-1">
                            <Boxes className="text-primary size-4" />
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Asset Node</h3>
                        </div>
                        <div className="bg-card/50 rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-8">
                            <div className="space-y-2">
                                <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manifest Item</Label>
                                <Input className="h-14 bg-secondary/50 border-none rounded-2xl font-bold placeholder:font-medium shadow-inner px-6 text-foreground" placeholder="e.g. Critical Documents" value={itemName} onChange={(e) => setItemName(e.target.value)} />
                            </div>
                            
                            <div className="grid grid-cols-3 gap-3">
                                {packageSizes.map(size => (
                                    <button key={size.id} onClick={() => setSelectedSize(size.id)} className={cn(
                                        "flex flex-col items-center justify-center p-4 rounded-2xl border-2 transition-all duration-500 group active:scale-95",
                                        selectedSize === size.id ? "bg-primary/5 border-primary text-primary shadow-lg shadow-primary/5" : "bg-secondary/30 border-transparent text-muted-foreground hover:bg-secondary"
                                    )}>
                                        <size.icon className={cn("size-6 mb-2 transition-transform duration-700", selectedSize === size.id ? "scale-110" : "opacity-40")} />
                                        <span className="text-[9px] font-black uppercase tracking-widest">{size.label}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="space-y-5 px-1">
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-2">
                                        <Weight className="size-3 text-primary" />
                                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Verified Weight</span>
                                    </div>
                                    <span className="text-sm font-black text-primary bg-primary/5 px-3 py-1 rounded-lg border border-primary/10">{weight.toFixed(1)} <span className="text-[10px] uppercase font-bold text-muted-foreground ml-0.5">KG</span></span>
                                </div>
                                <Slider defaultValue={[weight]} max={20} min={0.5} step={0.5} onValueChange={(v) => setWeight(v[0])} />
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Dispatch Velocity</h3>
                        <div className="grid grid-cols-2 gap-4">
                            {deliverySpeeds.map(speed => (
                                <button key={speed.id} onClick={() => setSelectedSpeed(speed.id)} className={cn(
                                    "p-6 rounded-[2.5rem] border-2 bg-card transition-all duration-700 relative overflow-hidden group active:scale-[0.98]",
                                    selectedSpeed === speed.id ? "border-primary shadow-2xl shadow-primary/10" : "border-border/50 opacity-60 hover:opacity-100"
                                )}>
                                    <div className={cn("size-12 rounded-2xl flex items-center justify-center mb-6 transition-all duration-700 shadow-sm", selectedSpeed === speed.id ? "bg-primary text-white" : "bg-secondary text-muted-foreground")}>
                                        <speed.icon size={24} />
                                    </div>
                                    <h4 className="font-black text-base uppercase tracking-tighter mb-1">{speed.label}</h4>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">± {speed.time}</p>
                                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </button>
                            ))}
                        </div>
                    </section>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Integrity Sync Active</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Mission manifests are end-to-end encrypted. Pilot matching within 20km proximity active. Node AM-04 verified.
                        </p>
                    </div>
                </div>
            </div>

            {/* Sticky Action Footer */}
            <div className="p-6 md:p-8 bg-background/95 backdrop-blur-xl border-t border-border/50 shrink-0 shadow-[0_-15px_50px_rgba(0,0,0,0.15)] relative z-40 pb-safe md:pb-10">
                <div className="max-w-xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-6 bg-card/50 p-6 rounded-[2.5rem] border border-border/50 shadow-inner group hover:border-primary/30 transition-all">
                    <div className="flex flex-col items-center sm:items-start text-center sm:text-left">
                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] block mb-1">Final Settlement</span>
                        <div className="flex items-center gap-3">
                            <h2 className="text-4xl font-black tracking-tighter text-foreground leading-none">₣{estimatedPrice.toLocaleString()}</h2>
                            {appliedPromo && <Badge variant="outline" className="border-green-500/20 text-green-500 bg-green-500/5 text-[8px] font-black uppercase shadow-sm">SAVED ₣{appliedPromo.discountAmount}</Badge>}
                        </div>
                    </div>
                    <Button 
                        onClick={handleConfirm} 
                        disabled={isBooking || estimatedPrice <= 0 || !itemName} 
                        className="w-full sm:w-auto h-16 px-12 bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-2xl shadow-primary/40 flex items-center justify-center gap-4 group/btn overflow-hidden relative rounded-2xl border border-white/10"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                        <span className="text-xs font-black uppercase tracking-[0.2em] relative z-10">{isBooking ? 'LOCKING...' : 'DISPATCH'}</span>
                        <Zap size={20} className="relative z-10 group-hover/btn:scale-110 group-hover/btn:rotate-12 transition-transform duration-500" />
                    </Button>
                </div>
            </div>
        </aside>

        <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
            <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/50">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                        <Package className="text-primary size-6 animate-pulse" /> E-send Protocol
                    </DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Universal Logistics Oversight</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-8">
                    <div className="space-y-6">
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldCheck size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">Chain of Custody</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Every mission is tracked with real-time geospatial nodes. Identity verification required at both pickup and dropoff.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><Truck size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">Diverse Fleet</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">From high-speed bikes for documents to heavy-duty vans for industrial assets, our grid scales to your manifest.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0"><ShieldAlert size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-tighter">Insurance Node</h4>
                                <p className="text-xs text-muted-foreground font-medium leading-relaxed mt-1">Automated protection manifest for high-value items is available upon request via the support terminal.</p>
                            </div>
                        </div>
                    </div>
                    <Button onClick={() => setIsInfoOpen(false)} className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Acknowledge Manifesto</Button>
                </div>
            </DialogContent>
        </Dialog>
    </div>
  );
}

export default function ParcelHubPage() {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
    
    const { isLoaded, loadError } = useLoadScript({ 
        googleMapsApiKey: isKeyValid ? apiKey : '', 
        libraries 
    });

    if (!isKeyValid) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <Package size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter text-foreground">Logistics Terminal Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                        Geospatial intelligence requires a valid Google Maps API key. Please initialize your environment to activate the mission deck.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Re-initialize Hub
                </Button>
            </div>
        );
    }

    if (loadError) return <div className="flex h-svh items-center justify-center text-primary font-black uppercase animate-pulse">Critical Map Node Failure. Verify API Manifest.</div>;
    if (!isLoaded) return <LoadingSpinner />;
    return <Suspense fallback={<LoadingSpinner />}><ParcelHubContent /></Suspense>;
}
