'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import LoadingSpinner from '@/components/loading-spinner';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  ArrowUpDown,
  Clock,
  MapPin,
  Navigation,
  Users,
  Tag,
  Wallet,
  Smartphone,
  Banknote,
  Shield,
  CheckCircle2,
  X,
  Car,
  Map,
  CircleDot,
} from 'lucide-react';

const lightMapStyle = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f5f5f3' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dde8ef' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#fafafa' }] },
];
const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#1a0a0a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a0a0a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#c9b8b8' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2e1515' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#090303' }] },
];

const PAYMENT_METHODS = [
  { id: 'wallet', label: 'EataPay', Icon: Wallet, desc: 'Wallet' },
  { id: 'momo',   label: 'MoMo',    Icon: Smartphone, desc: 'Mobile Money' },
  { id: 'cash',   label: 'Cash',    Icon: Banknote, desc: 'Pay Cash' },
];

interface ExtendedTier extends RideTierConfig {
  imageUrl?: string;
  description?: string;
  maxPassengers?: number;
}

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const [isDark, setIsDark] = useState(false);
  const mapRef = useRef<google.maps.Map | null>(null);

  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState(searchParams?.get('dropoff') || '');
  const [pickupPos, setPickupPos] = useState<{ latitude: number; longitude: number } | null>(null);
  const [dropoffPos, setDropoffPos] = useState<{ latitude: number; longitude: number } | null>(() => {
    const dlat = searchParams?.get('dlat');
    const dlng = searchParams?.get('dlng');
    if (dlat && dlng) return { latitude: parseFloat(dlat), longitude: parseFloat(dlng) };
    return null;
  });

  const [directionsResult, setDirectionsResult] = useState<google.maps.DirectionsResult | null>(null);
  const [routeMeta, setRouteMeta] = useState<{ distanceMeters: number; durationSeconds: number; polyline: string } | null>(null);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');

  const [selectedTierId, setSelectedTierId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momo' | 'cash'>('wallet');

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/rides', 'config') : null, [firestore]);
  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const { data: rideConfig } = useDoc<{ tiers: ExtendedTier[] }>(configRef);
  const { data: walletData } = useDoc<{ balance: number }>(walletRef);
  const { requestRide, isBooking } = useBooking();

  const tiers: ExtendedTier[] = rideConfig?.tiers || [];

  useEffect(() => {
    setIsDark((typeof window !== 'undefined' && localStorage.getItem('theme')) === 'dark');
  }, []);

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/user/login');
  }, [isUserLoading, user, router]);

  // Auto-fill pickup from geolocation
  useEffect(() => {
    if (location && (window as any).google && !pickup) {
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode(
        { location: { lat: location.latitude, lng: location.longitude } },
        (results: any, status: any) => {
          if (status === 'OK' && results?.[0]) {
            setPickup(results[0].formatted_address);
            setPickupPos({ latitude: location.latitude, longitude: location.longitude });
          }
        },
      );
    }
  }, [location, pickup]);

  // Auto-geocode dropoff from query string
  useEffect(() => {
    const qs = searchParams?.get('dropoff');
    if (qs && !dropoffPos && (window as any).google) {
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode({ address: qs, region: 'cm' }, (results: any, status: any) => {
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          setDropoffPos({
            latitude: results[0].geometry.location.lat(),
            longitude: results[0].geometry.location.lng(),
          });
        }
      });
    }
  }, [searchParams, dropoffPos]);

  // Auto-select first tier when tiers load
  useEffect(() => {
    if (tiers.length > 0 && !selectedTierId) {
      setSelectedTierId(tiers[0].id);
    }
  }, [tiers, selectedTierId]);

  const calculateRoute = useCallback(() => {
    if (!(window as any).google || !pickupPos || !dropoffPos) {
      setDirectionsResult(null);
      setRouteMeta(null);
      setDistance('');
      setDuration('');
      return;
    }
    const svc = new google.maps.DirectionsService();
    svc.route(
      {
        origin: { lat: pickupPos.latitude, lng: pickupPos.longitude },
        destination: { lat: dropoffPos.latitude, lng: dropoffPos.longitude },
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResult(result);
          const leg = result.routes[0].legs[0];
          setDistance(leg.distance?.text ?? '');
          setDuration(leg.duration?.text ?? '');
          const overview = (result.routes[0] as any).overview_polyline as string | undefined;
          setRouteMeta({
            distanceMeters: leg.distance?.value || 0,
            durationSeconds: leg.duration?.value || 0,
            polyline: overview || '',
          });
          if (mapRef.current) {
            const bounds = new google.maps.LatLngBounds();
            bounds.extend({ lat: pickupPos.latitude, lng: pickupPos.longitude });
            bounds.extend({ lat: dropoffPos.latitude, lng: dropoffPos.longitude });
            mapRef.current.fitBounds(bounds, 56);
          }
        }
      },
    );
  }, [pickupPos, dropoffPos]);

  useEffect(() => { calculateRoute(); }, [calculateRoute]);

  const distanceKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedTier = tiers.find(t => t.id === selectedTierId) || tiers[0];

  const baseFare = useMemo(() => {
    if (!selectedTier || distanceKm === 0) return 0;
    return calculateRideFare({
      distanceMeters: distanceKm * 1000,
      durationMinutes: duration ? parseInt(duration) : 0,
      config: selectedTier,
    });
  }, [selectedTier, distanceKm, duration]);

  const discount = appliedPromo?.discountAmount ?? 0;
  const totalFare = Math.max(0, baseFare - discount);

  const handleSwap = () => {
    setPickup(dropoff);
    setDropoff(pickup);
    setPickupPos(dropoffPos);
    setDropoffPos(pickupPos);
  };

  const handleApplyPromo = async () => {
    if (!promoInput || !user) return;
    if (baseFare <= 0) {
      toast({ variant: 'destructive', title: 'Set destination first to apply a promo code' });
      return;
    }
    setIsValidatingPromo(true);
    try {
      const result = await validatePromoAction({
        code: promoInput,
        userId: user.uid,
        serviceType: 'Rides',
        orderAmount: baseFare,
      });
      if (result.isValid) {
        setAppliedPromo(result);
        toast({ title: '🎉 Promo applied!', variant: 'success' });
      } else {
        toast({ variant: 'destructive', title: (result as any).error || 'Invalid promo code' });
      }
    } catch {
      toast({ variant: 'destructive', title: 'Network error. Try again.' });
    } finally {
      setIsValidatingPromo(false);
    }
  };

  const handleConfirm = async () => {
    if (isBooking) return;
    if (!pickupPos || !dropoffPos) {
      toast({ variant: 'destructive', title: 'Set both pickup and destination' });
      return;
    }
    if (!selectedTier) {
      toast({ variant: 'destructive', title: 'Select a ride type' });
      return;
    }
    if (paymentMethod === 'wallet' && (walletData?.balance ?? 0) < totalFare) {
      toast({ variant: 'destructive', title: 'Insufficient EataPay balance' });
      return;
    }
    if (paymentMethod === 'momo') {
      const params = new URLSearchParams({
        type: 'Ride',
        fare: String(totalFare),
        pickup: pickup,
        dropoff: dropoff,
        lat1: String(pickupPos.latitude),
        lng1: String(pickupPos.longitude),
        lat2: String(dropoffPos.latitude),
        lng2: String(dropoffPos.longitude),
        class: selectedTierId,
      });
      router.push(`/checkout?${params.toString()}`);
      return;
    }
    await requestRide({
      pickupCoords: pickupPos,
      dropoffCoords: dropoffPos,
      pickupAddress: pickup,
      dropoffAddress: dropoff,
      fare: totalFare,
      distanceKm,
      etaMinutes: duration ? parseInt(duration) : 0,
      paymentMethod: paymentMethod as 'wallet' | 'cash',
      serviceClass: selectedTierId,
      ...(routeMeta && {
        routeDistanceMeters: routeMeta.distanceMeters,
        routeDurationSeconds: routeMeta.durationSeconds,
        ...(routeMeta.polyline && { routePolyline: routeMeta.polyline }),
      }),
      ...(appliedPromo && {
        promoId: appliedPromo.promo?.id,
        promoCode: appliedPromo.promo?.code,
        discount: appliedPromo.discountAmount,
      }),
    });
  };

  const mapCenter = pickupPos
    ? { lat: pickupPos.latitude, lng: pickupPos.longitude }
    : { lat: 4.04, lng: 9.7 };

  if (isUserLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col pb-32">
      {/* ── Header ── */}
      <header
        className="sticky top-0 z-30 bg-background/95 backdrop-blur-xl border-b border-border/30 flex items-center px-4 gap-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)', paddingBottom: '0.75rem' }}
      >
        <button
          type="button"
          onClick={() => router.back()}
          className="size-9 rounded-full bg-secondary flex items-center justify-center text-foreground active:scale-90 transition-transform shrink-0"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="flex-1 text-center text-[15px] font-black tracking-tight">Book a Ride</h1>
        <div className="size-9" />
      </header>

      <div className="flex flex-col gap-0 max-w-xl mx-auto w-full">
        {/* ── From / To card ── */}
        <div className="mx-4 mt-4 bg-card border border-border/50 rounded-2xl shadow-sm overflow-hidden">
          {/* From row */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-border/30">
            <CircleDot className="size-3 text-green-500 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground w-8 shrink-0">From</span>
            <div className="flex-1 min-w-0">
              <InAppPlaceAutocomplete
                variant="soft"
                value={pickup}
                onInputChange={setPickup}
                onPlaceSelect={(place: any) => {
                  if (place?.formatted_address) setPickup(place.formatted_address);
                  if (place?.geometry?.location) {
                    setPickupPos({
                      latitude: place.geometry.location.lat(),
                      longitude: place.geometry.location.lng(),
                    });
                  }
                }}
                countryRestriction="cm"
                placeholder="Pickup location"
                enableCurrentLocation
              />
            </div>
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap"
              className="size-7 rounded-full border border-border/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors active:scale-90 shrink-0"
            >
              <ArrowUpDown size={13} />
            </button>
          </div>
          {/* To row */}
          <div className="flex items-center gap-3 px-4 py-3">
            <MapPin className="size-3.5 text-primary shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground w-8 shrink-0">To</span>
            <div className="flex-1 min-w-0">
              <InAppPlaceAutocomplete
                variant="soft"
                value={dropoff}
                onInputChange={setDropoff}
                onPlaceSelect={(place: any) => {
                  if (place?.formatted_address) setDropoff(place.formatted_address);
                  if (place?.geometry?.location) {
                    setDropoffPos({
                      latitude: place.geometry.location.lat(),
                      longitude: place.geometry.location.lng(),
                    });
                  }
                }}
                countryRestriction="cm"
                placeholder="Where to?"
                dropUp
              />
            </div>
            {dropoff && (
              <button
                type="button"
                onClick={() => { setDropoff(''); setDropoffPos(null); setDirectionsResult(null); }}
                className="size-5 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground active:scale-90"
                aria-label="Clear"
              >
                <X size={11} />
              </button>
            )}
          </div>
        </div>

        {/* ── Map ── */}
        <div className="mx-4 mt-3 rounded-2xl overflow-hidden relative" style={{ height: 210 }}>
          <GoogleMap
            onLoad={(m) => { mapRef.current = m; }}
            mapContainerStyle={{ width: '100%', height: '100%' }}
            center={mapCenter}
            zoom={14}
            options={{
              disableDefaultUI: true,
              gestureHandling: 'greedy',
              clickableIcons: false,
              styles: isDark ? darkMapStyle : lightMapStyle,
            }}
          >
            {directionsResult && (
              <DirectionsRenderer
                directions={directionsResult}
                options={{
                  suppressMarkers: true,
                  polylineOptions: { strokeColor: '#e11d1d', strokeOpacity: 0.95, strokeWeight: 5, zIndex: 50 },
                }}
              />
            )}
            {pickupPos && (window as any).google && (
              <AdvancedMarker
                position={{ lat: pickupPos.latitude, lng: pickupPos.longitude }}
                icon={{ url: '/user-location-marker.svg', scaledSize: new google.maps.Size(30, 30) }}
              />
            )}
            {dropoffPos && (window as any).google && (
              <AdvancedMarker
                position={{ lat: dropoffPos.latitude, lng: dropoffPos.longitude }}
                icon={{ url: '/home-pin.svg', scaledSize: new google.maps.Size(30, 30) }}
              />
            )}
          </GoogleMap>

          {/* ETA/Distance pill */}
          {distance && duration && (
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-white/95 dark:bg-black/80 backdrop-blur-md rounded-xl px-3 py-1.5 shadow-md">
              <Clock size={11} className="text-muted-foreground" />
              <span className="text-[11px] font-black text-foreground">{duration} ({distance})</span>
            </div>
          )}

          {/* View on map */}
          <button
            type="button"
            onClick={() => {
              if (pickupPos && dropoffPos) {
                window.open(
                  `https://www.google.com/maps/dir/${pickupPos.latitude},${pickupPos.longitude}/${dropoffPos.latitude},${dropoffPos.longitude}`,
                  '_blank',
                );
              }
            }}
            className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-white/95 dark:bg-black/80 backdrop-blur-md rounded-xl px-3 py-1.5 shadow-md text-primary active:scale-95 transition-transform"
          >
            <Map size={11} />
            <span className="text-[11px] font-black">View on map</span>
          </button>
        </div>

        {/* ── Choose a Ride ── */}
        <div className="mx-4 mt-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-black tracking-tight">Choose a Ride</h2>
            {tiers.length > 1 && (
              <span className="text-[11px] font-black text-primary">
                {tiers.length} options
              </span>
            )}
          </div>

          {tiers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/60 py-8 text-center">
              <Car className="size-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/60">
                No ride types configured
              </p>
              <p className="text-[10px] text-muted-foreground/40 mt-1">Admin can add ride types in settings</p>
            </div>
          ) : (
            <div className="space-y-2">
              {tiers.map((tier) => {
                const tierFare = calculateRideFare({
                  distanceMeters: distanceKm * 1000,
                  durationMinutes: duration ? parseInt(duration) : 0,
                  config: tier,
                });
                const isActive = selectedTierId === tier.id;
                const imgSrc = tier.imageUrl || '/eatalyft-car.png';

                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={cn(
                      'w-full text-left flex items-center gap-3 rounded-2xl px-3 py-3 border-2 transition-all active:scale-[0.99]',
                      isActive
                        ? 'bg-primary/5 border-primary shadow-sm shadow-primary/10'
                        : 'bg-card border-border/40 hover:border-border',
                    )}
                  >
                    {/* Vehicle image */}
                    <div className="w-16 h-12 rounded-xl bg-secondary/50 shrink-0 flex items-center justify-center overflow-hidden relative">
                      <Image
                        src={imgSrc}
                        alt={tier.name}
                        fill
                        className="object-contain p-1"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/eatalyft-car.png';
                        }}
                        sizes="64px"
                      />
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[13px] font-black tracking-tight">{tier.name}</span>
                        <span className="flex items-center gap-0.5 text-[10px] font-bold text-muted-foreground">
                          <Users size={9} /> {tier.maxPassengers || 4}
                        </span>
                      </div>
                      {tier.description && (
                        <p className="text-[10px] font-bold text-muted-foreground truncate">{tier.description}</p>
                      )}
                      {distance && duration && (
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground/70">
                            <Clock size={8} /> {duration}
                          </span>
                          <span className="flex items-center gap-0.5 text-[10px] text-muted-foreground/70">
                            <Navigation size={8} /> {distance}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Fare + selector */}
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={cn(
                        'text-[14px] font-black tracking-tight',
                        isActive ? 'text-primary' : 'text-foreground',
                      )}>
                        {distanceKm > 0 ? `FCFA ${tierFare.toLocaleString()}` : '—'}
                      </span>
                      <div className={cn(
                        'size-5 rounded-full border-2 flex items-center justify-center transition-all',
                        isActive ? 'border-primary bg-primary' : 'border-border/60',
                      )}>
                        {isActive && <div className="size-2 rounded-full bg-white" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Promo Code ── */}
        <div className="mx-4 mt-5">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-primary">
              <Tag size={13} />
              <span className="text-[12px] font-black">Promo Code</span>
            </div>
            {!appliedPromo && (
              <button
                type="button"
                onClick={handleApplyPromo}
                disabled={!promoInput || isValidatingPromo}
                className="text-[11px] font-black text-primary uppercase tracking-widest disabled:opacity-40"
              >
                {isValidatingPromo ? '...' : 'Apply'}
              </button>
            )}
          </div>
          <div className={cn(
            'flex items-center gap-2 h-11 px-3 rounded-xl bg-card border transition-colors',
            appliedPromo ? 'border-primary/50 bg-primary/5' : 'border-border/50 focus-within:border-primary/40',
          )}>
            <Input
              className="bg-transparent border-none p-0 h-auto text-[12px] font-bold focus-visible:ring-0 placeholder:text-muted-foreground/50 flex-1"
              placeholder={appliedPromo ? `✓ Applied — save FCFA ${appliedPromo.discountAmount?.toLocaleString()}` : 'Enter promo code'}
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              disabled={!!appliedPromo}
            />
            {appliedPromo ? (
              <button
                type="button"
                onClick={() => { setAppliedPromo(null); setPromoInput(''); }}
                className="size-5 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Remove promo"
              >
                <X size={11} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplyPromo}
                disabled={!promoInput || isValidatingPromo}
                className="h-7 px-3 rounded-lg bg-primary text-white text-[11px] font-black disabled:opacity-40 active:scale-95 transition-transform"
              >
                {isValidatingPromo ? '...' : 'Apply'}
              </button>
            )}
          </div>
        </div>

        {/* ── Payment Method ── */}
        <div className="mx-4 mt-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-black tracking-tight">Payment Method</h2>
            <div className="flex items-center gap-1 text-green-600 dark:text-green-400">
              <Shield size={11} />
              <span className="text-[10px] font-black">Secure Payment</span>
            </div>
          </div>
          <div className="flex gap-2">
            {PAYMENT_METHODS.map(({ id, label, Icon, desc }) => {
              const isActive = paymentMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaymentMethod(id as any)}
                  className={cn(
                    'flex-1 flex flex-col items-center gap-1.5 rounded-2xl py-3 px-2 border-2 transition-all active:scale-95',
                    isActive
                      ? 'border-primary bg-primary/5'
                      : 'border-border/40 bg-card hover:border-border',
                  )}
                >
                  <div className={cn(
                    'size-9 rounded-xl flex items-center justify-center',
                    isActive ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground',
                  )}>
                    <Icon size={17} />
                  </div>
                  <span className={cn(
                    'text-[11px] font-black tracking-tight',
                    isActive ? 'text-primary' : 'text-foreground',
                  )}>{label}</span>
                  <span className="text-[9px] font-bold text-muted-foreground/60">{desc}</span>
                  {isActive && (
                    <div className="absolute top-1.5 right-1.5">
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {paymentMethod === 'wallet' && (
            <p className="text-[10px] font-bold text-muted-foreground mt-2 px-1">
              EataPay balance: FCFA {(walletData?.balance ?? 0).toLocaleString()}
            </p>
          )}
        </div>

        {/* ── Feature badges ── */}
        <div className="mx-4 mt-6 grid grid-cols-3 gap-2">
          {[
            { icon: Navigation, title: 'Live Tracking', desc: 'Track your ride in real-time' },
            { icon: Shield, title: 'Safe & Reliable', desc: 'Verified drivers & secure rides' },
            { icon: CheckCircle2, title: 'Easy Cancellation', desc: 'Cancel up to 5 mins before' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex flex-col items-center text-center gap-1.5 rounded-2xl bg-secondary/40 border border-border/30 px-2 py-3">
              <Icon size={16} className="text-primary" />
              <span className="text-[10px] font-black leading-tight">{title}</span>
              <span className="text-[9px] text-muted-foreground/70 leading-tight">{desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Fixed bottom bar ── */}
      <div
        className="fixed bottom-0 inset-x-0 z-40 bg-background/95 backdrop-blur-xl border-t border-border/30 px-4 pt-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.75rem)' }}
      >
        <div className="max-w-xl mx-auto flex items-center gap-3">
          {/* Fare summary */}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Fare</p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-lg font-black text-foreground tracking-tight">
                {totalFare > 0 ? `FCFA ${totalFare.toLocaleString()}` : '—'}
              </span>
              {discount > 0 && (
                <span className="text-[10px] font-bold text-green-600 dark:text-green-400">
                  −FCFA {discount.toLocaleString()}
                </span>
              )}
            </div>
          </div>

          {/* Confirm button */}
          <Button
            onClick={handleConfirm}
            disabled={isBooking || !pickupPos || !dropoffPos || tiers.length === 0}
            className="h-12 px-6 rounded-2xl bg-primary text-white font-black tracking-tight text-[13px] shadow-lg shadow-primary/25 active:scale-[0.98] transition-transform disabled:opacity-50 flex-[1.4]"
          >
            {isBooking ? 'Confirming...' : 'Confirm Ride'}
          </Button>
        </div>
        <p className="text-center text-[9px] font-bold text-muted-foreground/50 mt-1.5 max-w-xl mx-auto">
          You can cancel up to 5 mins before pickup
        </p>
      </div>
    </div>
  );
}

export default function RidePage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';
  const { isLoaded, loadError } = useGoogleMaps();

  if (!isKeyValid) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 bg-background text-center">
        <Car className="size-12 text-primary" />
        <div className="space-y-1">
          <h2 className="text-xl font-black tracking-tight">Maps not configured</h2>
          <p className="text-xs text-muted-foreground max-w-[200px]">A Google Maps API key is required to book rides.</p>
        </div>
        <Button variant="ghost" className="text-xs font-black text-primary" onClick={() => window.location.reload()}>Retry</Button>
      </div>
    );
  }
  if (loadError) return <div className="flex min-h-screen items-center justify-center font-black text-primary">Map failed to load</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RidePageContent />
    </Suspense>
  );
}
