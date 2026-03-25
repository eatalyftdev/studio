'use client';

/**
 * @fileOverview Redefined Horizon Parcel Hub.
 * High-fidelity logistics terminal featuring immersive mapping and glassmorphic UI.
 * Synchronized with the EataSync matching grid and real-time geospatial manifests.
 */

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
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
    Loader2,
    MessageCircle,
    ChevronRight,
    Wallet,
    Grid3X3,
    User
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap, useLoadScript, Autocomplete, DirectionsRenderer, MarkerF } from '@react-google-maps/api';
import { useToast } from '@/hooks/use-toast';
import { doc } from 'firebase/firestore';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useBooking } from '@/hooks/use-booking';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import Head from 'next/head';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const packageSizes = [
    { id: 'small', label: 'Small', sublabel: 'Documents', description: 'Up to 1kg', icon: Mail },
    { id: 'medium', label: 'Medium', sublabel: 'Standard', description: '1-5kg', icon: Package },
    { id: 'large', label: 'Large', sublabel: 'Bulk Asset', description: '5-20kg', icon: Package2 },
];

const deliverySpeeds = [
    { id: 'eco', label: 'Standard', description: 'Eco-friendly transit.', time: '± 60m', icon: Bike, multiplier: 1.0 },
    { id: 'express', label: 'Express', description: 'Instant pickup. ±45m.', time: 'FASTEST', icon: Zap, multiplier: 1.5 },
];

const libraries: ('places')[] = ['places'];
const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
    { elementType: 'geometry', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
    { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#2a1212' }] },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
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
  const { data: config } = useDoc<any>(configRef);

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
            toast({ title: "Voucher Synchronized", variant: "success" });
        } else {
            toast({ variant: 'destructive', title: "Voucher Rejected", description: (result as { error?: string }).error });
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
    <div className="bg-background text-on-surface font-body overflow-x-hidden min-h-screen relative antialiased">
        <Head>
            <title>EATALYFT | High-End Delivery</title>
            <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
            <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@200;300;400;500;600;700;800&display=swap" rel="stylesheet"/>
            <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap" rel="stylesheet"/>
        </Head>

        {/* Top App Bar */}
        <header className="fixed top-0 w-full z-50 bg-background/80 dark:bg-background/80 backdrop-blur-md border-b border-white/5 shadow-lg flex items-center justify-between px-4 h-16 transition-colors">
            <div className="flex items-center gap-2">
                <button onClick={() => router.back()} className="text-primary active:scale-95 duration-200 hover:bg-white/5 p-2 rounded-full transition-all">
                    <ArrowLeft size={24} />
                </button>
                <h1 className="font-headline font-black tracking-tight text-xl text-black dark:text-white uppercase">Delivery</h1>
            </div>
            <div className="flex items-center">
                <span className="text-primary font-black italic tracking-tighter text-2xl uppercase">EATALYFT</span>
            </div>
            <div className="w-10 flex justify-end">
                <button onClick={() => setIsInfoOpen(true)} className="text-muted-foreground hover:text-primary transition-colors">
                    <Info size={20} />
                </button>
            </div>
        </header>

        {/* Map Engine Layer */}
        <div className="fixed inset-0 z-0">
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/60 z-10 pointer-events-none"></div>
            <GoogleMap
                onLoad={(m) => { mapRef.current = m; }}
                mapContainerStyle={mapContainerStyle}
                center={pickupPosition ? { lat: pickupPosition.lat, lng: pickupPosition.lng } : { lat: 4.04, lng: 9.7 }}
                zoom={14}
                options={mapOptions}
            >
                {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.8, strokeWeight: 5 } }} />}
                {pickupPosition && <MarkerF position={pickupPosition} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
                {dropoffPosition && <MarkerF position={dropoffPosition} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(40, 40) }} />}
            </GoogleMap>
        </div>

        {/* Scrolling Interaction Shell */}
        <main className="relative z-30 pt-20 pb-40 max-w-xl mx-auto px-4 space-y-6">
            
            {/* Address Navigator Card */}
            <div className="bg-background/90 dark:bg-surface/90 backdrop-blur-xl rounded-[2.5rem] p-6 border border-white/5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between px-2">
                    <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Route Corridor</h2>
                    {distance && <Badge variant="outline" className="text-[9px] font-black h-5 border-primary/20 text-primary uppercase">{distance}</Badge>}
                </div>
                
                <div className="space-y-4 relative">
                    <div className="absolute left-3 top-8 bottom-8 w-px bg-gradient-to-b from-primary via-primary/40 to-surface-container-highest"></div>
                    
                    <div className="flex items-center gap-4 group">
                        <div className="w-6 h-6 flex items-center justify-center z-10 bg-primary rounded-full ring-4 ring-primary/20 shrink-0">
                            <Navigation size={12} className="text-white" />
                        </div>
                        <div className="flex-1">
                            <label className="block text-[9px] text-on-surface/50 uppercase font-black mb-1 ml-1 tracking-widest">Collection Node</label>
                            <Autocomplete onLoad={setPickupAutocomplete} onPlaceChanged={handlePickupPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <input 
                                    className="w-full bg-surface-container-low/50 border-none focus:ring-1 focus:ring-primary rounded-2xl text-black dark:text-white font-bold py-3.5 px-5 placeholder:text-muted-foreground/30 transition-all text-sm shadow-inner" 
                                    type="text" 
                                    value={pickupLocation}
                                    onChange={(e) => setPickupLocation(e.target.value)}
                                />
                            </Autocomplete>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 group">
                        <div className="w-6 h-6 flex items-center justify-center z-10 bg-surface-container-highest rounded-full border-2 border-primary/40 shrink-0">
                            <MapPin size={12} className="text-primary" />
                        </div>
                        <div className="flex-1">
                            <label className="block text-[9px] text-on-surface/50 uppercase font-black mb-1 ml-1 tracking-widest">Delivery Terminal</label>
                            <Autocomplete onLoad={setDropoffAutocomplete} onPlaceChanged={handleDropoffPlaceChanged} fields={['formatted_address', 'geometry']}>
                                <input 
                                    className="w-full bg-surface-container-low/50 border-none focus:ring-1 focus:ring-primary rounded-2xl text-black dark:text-white font-bold py-3.5 px-5 placeholder:text-muted-foreground/30 transition-all text-sm shadow-inner" 
                                    placeholder="Enter destination terminal..." 
                                    type="text"
                                    value={dropoffLocation}
                                    onChange={(e) => setDropoffLocation(e.target.value)}
                                />
                            </Autocomplete>
                        </div>
                    </div>
                </div>
            </div>

            {/* Manifest Item Node */}
            <div className="bg-background/90 dark:bg-surface/90 backdrop-blur-xl rounded-[2.5rem] p-6 border border-white/5 shadow-2xl space-y-6">
                <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-primary ml-1">Asset Manifest</label>
                    <input 
                        className="w-full h-14 bg-surface-container-low/50 border-none rounded-3xl font-black px-6 text-black dark:text-white placeholder:text-muted-foreground/30 shadow-inner" 
                        placeholder="e.g. Critical Hard Drive" 
                        value={itemName} 
                        onChange={(e) => setItemName(e.target.value)}
                    />
                </div>

                {/* Asymmetric Size Matrix */}
                <div className="grid grid-cols-3 gap-3">
                    {packageSizes.map(size => (
                        <button 
                            key={size.id} 
                            onClick={() => setSelectedSize(size.id)}
                            className={cn(
                                "p-4 rounded-[2rem] border transition-all duration-300 flex flex-col items-center justify-center gap-3 active:scale-95 group",
                                selectedSize === size.id ? "bg-primary/10 border-primary" : "bg-surface-container-low border-white/5 opacity-60 hover:opacity-100"
                            )}
                        >
                            <div className={cn(
                                "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500",
                                selectedSize === size.id ? "bg-primary text-white scale-110 shadow-lg shadow-primary/20" : "bg-white/5 text-on-surface/40 group-hover:bg-white/10"
                            )}>
                                <size.icon size={28} />
                            </div>
                            <div className="text-center">
                                <span className={cn("text-[9px] font-black uppercase tracking-tighter block", selectedSize === size.id ? "text-primary" : "text-black/60 dark:text-white/60")}>{size.label}</span>
                                <span className="text-[7px] font-bold text-muted-foreground hidden sm:block">{size.description}</span>
                            </div>
                        </button>
                    ))}
                </div>

                {/* Precision Weight Control */}
                <div className="space-y-4 px-2">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <Weight size={14} className="text-primary" />
                            <span className="text-[9px] font-black uppercase tracking-widest text-on-surface/60">Verified Mass</span>
                        </div>
                        <span className="text-sm font-black text-primary bg-primary/10 px-3 py-1 rounded-xl">{weight.toFixed(1)} <span className="text-[10px] opacity-60">KG</span></span>
                    </div>
                    <Slider defaultValue={[weight]} max={20} min={0.5} step={0.5} onValueChange={(v) => setWeight(v[0])} className="py-2" />
                </div>
            </div>

            {/* Velocity Bento Grid */}
            <section className="grid grid-cols-2 gap-4">
                {deliverySpeeds.map(speed => (
                    <div 
                        key={speed.id}
                        onClick={() => setSelectedSpeed(speed.id)}
                        className={cn(
                            "p-5 rounded-[2.5rem] border transition-all duration-500 relative overflow-hidden group cursor-pointer active:scale-95",
                            selectedSpeed === speed.id 
                                ? "bg-surface-container-highest/20 border-primary/40 shadow-xl" 
                                : "bg-surface-container-low border-white/5 opacity-70 hover:opacity-100"
                        )}
                    >
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        <div className="flex justify-between items-start mb-4">
                            <div className={cn(
                                "w-10 h-10 rounded-xl flex items-center justify-center",
                                selectedSpeed === speed.id ? "bg-primary text-white" : "bg-white/5 text-on-surface/40"
                            )}>
                                <speed.icon size={20} />
                            </div>
                            <span className={cn(
                                "text-[8px] px-2 py-0.5 rounded-full font-black tracking-widest uppercase",
                                speed.id === 'express' ? "bg-primary text-white" : "bg-surface-container-highest text-on-surface/60"
                            )}>{speed.time}</span>
                        </div>
                        <h3 className={cn("font-black text-lg uppercase tracking-tighter leading-tight", selectedSpeed === speed.id ? "text-primary" : "text-black dark:text-white")}>{speed.label}</h3>
                        <p className="text-[10px] font-bold text-muted-foreground opacity-60 leading-snug mt-1">{speed.description}</p>
                    </div>
                ))}
            </section>

            {/* Final Settlement Module */}
            <div className="bg-background/90 dark:bg-surface/90 backdrop-blur-xl rounded-[2.5rem] p-6 border border-white/5 shadow-2xl space-y-6">
                {/* Promo Node */}
                <div className="flex items-center gap-3 bg-surface-container-low p-2 rounded-2xl border border-white/5 focus-within:border-primary/20 transition-all">
                    <Tag className={cn("size-4 shrink-0 transition-colors ml-2", appliedPromo ? "text-primary" : "text-on-surface/30")} />
                    <input 
                        className="bg-transparent border-none p-0 h-8 text-[10px] font-black uppercase tracking-widest focus-visible:ring-0 text-black dark:text-white placeholder:text-muted-foreground/20 flex-1" 
                        placeholder={appliedPromo ? `VOUCHER SYNCED: -₣${appliedPromo.discountAmount}` : "MANIFEST PROMO CODE"} 
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    />
                    {promoCode && !appliedPromo && (
                        <button onClick={handleApplyPromo} disabled={isValidatingPromo} className="text-[9px] font-black text-primary px-4 py-1.5 rounded-xl bg-primary/10 active:scale-90 transition-all">APPLY</button>
                    )}
                    {appliedPromo && (
                        <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }} className="text-on-surface/30 pr-2">
                            <X size={14} />
                        </button>
                    )}
                </div>

                <div className="flex justify-between items-end">
                    <div>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-1 opacity-60">Estimated Manifest Total</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-4xl font-black text-black dark:text-white tracking-tighter">₣{estimatedPrice.toLocaleString()}</span>
                            {distance && <span className="text-[10px] text-primary font-black uppercase tracking-widest underline underline-offset-4 decoration-primary/20">Synced</span>}
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] mb-1 opacity-60">Pickup ETA</p>
                        <p className="text-sm font-black text-black dark:text-white uppercase">{duration || 'Calculating...'}</p>
                    </div>
                </div>

                <Button 
                    onClick={handleConfirm}
                    disabled={isBooking || estimatedPrice <= 0 || !itemName}
                    className="w-full h-16 bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-2xl shadow-primary/30 flex items-center justify-center gap-4 group relative overflow-hidden rounded-2.5xl"
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                    <span className="text-xs font-black uppercase tracking-[0.3em] relative z-10">{isBooking ? 'LOCKING MANIFEST...' : 'DISPATCH MISSION'}</span>
                    <ChevronRight size={20} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                </Button>
            </div>
        </main>

        {/* Tactical Nav Overlay */}
        <nav className="fixed bottom-0 w-full z-50 rounded-t-[2.5rem] bg-background/90 dark:bg-background/90 backdrop-blur-xl border-t border-white/5 shadow-2xl flex justify-around items-center h-20 px-6 pb-2">
            <Link href="/dashboard" className="flex flex-col items-center justify-center text-on-surface/40 hover:text-primary transition-all active:scale-90">
                <Grid3X3 size={22} />
                <span className="font-headline font-black text-[9px] uppercase tracking-widest mt-1">Grid</span>
            </Link>
            <Link href="/parcel" className="flex flex-col items-center justify-center text-primary scale-110 drop-shadow-[0_0_8px_rgba(242,13,13,0.3)]">
                <Truck size={22} />
                <span className="font-headline font-black text-[9px] uppercase tracking-widest mt-1">Book</span>
            </Link>
            <Link href="/wallet" className="flex flex-col items-center justify-center text-on-surface/40 hover:text-primary transition-all active:scale-90">
                <Wallet size={22} />
                <span className="font-headline font-black text-[9px] uppercase tracking-widest mt-1">Vault</span>
            </Link>
            <Link href="/profile" className="flex flex-col items-center justify-center text-on-surface/40 hover:text-primary transition-all active:scale-90">
                <User size={22} />
                <span className="font-headline font-black text-[9px] uppercase tracking-widest mt-1">Node</span>
            </Link>
        </nav>

        {/* Information Protocol Dialog */}
        <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
            <DialogContent className="max-w-md rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background/95 backdrop-blur-xl">
                <DialogHeader className="p-8 bg-surface-container-highest/20 border-b border-white/5">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-primary">
                        <Activity className="size-6 animate-pulse" /> Dispatch Protocol
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Universal Logistics Oversight</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6">
                    <div className="space-y-6">
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20"><ShieldCheck size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-widest text-black dark:text-white">Chain of Custody</h4>
                                <p className="text-[11px] text-muted-foreground font-bold leading-relaxed mt-1 uppercase opacity-60">Verified pilots. Real-time encryption. Secure hand-offs.</p>
                            </div>
                        </div>
                        <div className="flex items-start gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 border border-primary/20"><Clock size={20}/></div>
                            <div>
                                <h4 className="font-black text-sm uppercase tracking-widest text-black dark:text-white">Grid Velocity</h4>
                                <p className="text-[11px] text-muted-foreground font-bold leading-relaxed mt-1 uppercase opacity-60">Instant ranking system ensures the fastest pilot matching.</p>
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
                <Truck className="text-primary size-12 animate-bounce" />
                <div className="space-y-2">
                    <h2 className="text-xl font-black uppercase tracking-tighter text-black dark:text-white">Logistics Node Offline</h2>
                    <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest max-w-[200px] leading-relaxed opacity-60 mx-auto">
                        Geospatial authentication required. Initialize API manifest to activate terminal.
                    </p>
                </div>
                <Button variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-primary" onClick={() => window.location.reload()}>RE-INITIALIZE HUB</Button>
            </div>
        );
    }

    if (loadError) return <div className="flex h-svh items-center justify-center text-primary font-black uppercase animate-pulse">Critical Map Node Failure</div>;
    if (!isLoaded) return <LoadingSpinner />;
    return <Suspense fallback={<LoadingSpinner />}><ParcelHubContent /></Suspense>;
}
