'use client';

/**
 * EataLyft — Book a Ride (unified page)
 * Replaces both /ride and /services/ride with one booking experience.
 *
 * Ride types are dynamic — loaded from Firestore `system/settings/rides/config`.
 * Admin can add ride types + upload images in the admin panel.
 * Fare is calculated from tier config (baseFare, perKm, perMin, minFare).
 */

import React, { useState, useEffect, useMemo, useRef, Suspense, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import LoadingSpinner from '@/components/loading-spinner';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ArrowLeft, ArrowUpDown, Clock, MapPin, Navigation, Users,
  Tag, Wallet, Smartphone, Banknote, CreditCard, Shield,
  CheckCircle2, X, Car, Map, CircleDot, SlidersHorizontal,
  ChevronDown, Loader2, Info,
} from 'lucide-react';

// ─────────────────────────── constants ────────────────────────────────────────

const lightMapStyle = [
  { featureType: 'poi',      stylers: [{ visibility: 'off' }] },
  { featureType: 'transit',  stylers: [{ visibility: 'off' }] },
  { featureType: 'road',     elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f5f5f3' }] },
  { featureType: 'water',    elementType: 'geometry', stylers: [{ color: '#dde8ef' }] },
  { featureType: 'road',     elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
];
const darkMapStyle = [
  { elementType: 'geometry',           stylers: [{ color: '#1a0a0a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a0a0a' }] },
  { elementType: 'labels.text.fill',   stylers: [{ color: '#c9b8b8' }] },
  { featureType: 'road',   elementType: 'geometry', stylers: [{ color: '#2e1515' }] },
  { featureType: 'water',  elementType: 'geometry', stylers: [{ color: '#090303' }] },
];

const PAYMENT_METHODS = [
  { id: 'wallet', label: 'EataPay',    Icon: Wallet,      color: 'text-primary'     },
  { id: 'momo',   label: 'MTN MoMo',  Icon: Smartphone,  color: 'text-yellow-500'  },
  { id: 'orange', label: 'Orange',    Icon: Smartphone,  color: 'text-orange-500'  },
  { id: 'cash',   label: 'Cash',      Icon: Banknote,    color: 'text-emerald-600' },
] as const;

type PaymentId = typeof PAYMENT_METHODS[number]['id'];

interface ExtendedTier extends RideTierConfig {
  imageUrl?:      string;
  description?:   string;
  maxPassengers?: number;
}

// ─────────────────────────── main content ─────────────────────────────────────

function RidePageContent() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router    = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const { isLoaded } = useGoogleMaps();
  const [isDark, setIsDark] = useState(false);
  const mapRef = useRef<google.maps.Map | null>(null);

  // ── location state ──────────────────────────────────────────────────────────
  const [pickup,     setPickup]     = useState('');
  const [dropoff,    setDropoff]    = useState(searchParams?.get('dropoff') || '');
  const [pickupPos,  setPickupPos]  = useState<{ latitude: number; longitude: number } | null>(null);
  const [dropoffPos, setDropoffPos] = useState<{ latitude: number; longitude: number } | null>(() => {
    const dlat = searchParams?.get('dlat');
    const dlng = searchParams?.get('dlng');
    if (dlat && dlng) return { latitude: parseFloat(dlat), longitude: parseFloat(dlng) };
    return null;
  });

  // ── route state ─────────────────────────────────────────────────────────────
  const [directionsResult, setDirectionsResult] = useState<google.maps.DirectionsResult | null>(null);
  const [routeMeta,  setRouteMeta]  = useState<{ distanceMeters: number; durationSeconds: number; polyline: string } | null>(null);
  const [distance,   setDistance]   = useState('');
  const [duration,   setDuration]   = useState('');

  // ── booking state ────────────────────────────────────────────────────────────
  const [selectedTierId, setSelectedTierId] = useState('');
  const [paymentMethod,  setPaymentMethod]  = useState<PaymentId>('wallet');
  const [showPromo,      setShowPromo]      = useState(false);
  const [promoInput,     setPromoInput]     = useState('');
  const [appliedPromo,   setAppliedPromo]   = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [showFareDetails,   setShowFareDetails]   = useState(false);

  // ── Firestore ────────────────────────────────────────────────────────────────
  const configRef = useMemoFirebase(() =>
    firestore ? doc(firestore, 'system/settings/rides', 'config') : null,
    [firestore]);
  const walletRef = useMemoFirebase(() =>
    (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
    [firestore, user]);

  const { data: rideConfig } = useDoc<{ tiers: ExtendedTier[] }>(configRef);
  const { data: walletData } = useDoc<{ balance: number }>(walletRef);
  const { requestRide, isBooking } = useBooking();

  const tiers: ExtendedTier[] = rideConfig?.tiers || [];

  // ── init ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    setIsDark(typeof window !== 'undefined' && localStorage.getItem('theme') === 'dark');
  }, []);

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login');
  }, [isUserLoading, user, router]);

  // Auto-fill pickup from geolocation
  useEffect(() => {
    if (location && (window as any).google && !pickup) {
      new (window as any).google.maps.Geocoder().geocode(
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
      new (window as any).google.maps.Geocoder().geocode(
        { address: qs, region: 'cm' },
        (results: any, status: any) => {
          if (status === 'OK' && results?.[0]?.geometry?.location) {
            setDropoffPos({
              latitude:  results[0].geometry.location.lat(),
              longitude: results[0].geometry.location.lng(),
            });
          }
        },
      );
    }
  }, [searchParams, dropoffPos]);

  // Auto-select first tier
  useEffect(() => {
    if (tiers.length > 0 && !selectedTierId) setSelectedTierId(tiers[0].id);
  }, [tiers, selectedTierId]);

  // ── routing ──────────────────────────────────────────────────────────────────
  const calculateRoute = useCallback(() => {
    if (!(window as any).google || !pickupPos || !dropoffPos) {
      setDirectionsResult(null); setRouteMeta(null); setDistance(''); setDuration('');
      return;
    }
    new google.maps.DirectionsService().route(
      {
        origin:      { lat: pickupPos.latitude,  lng: pickupPos.longitude  },
        destination: { lat: dropoffPos.latitude, lng: dropoffPos.longitude },
        travelMode:  google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === google.maps.DirectionsStatus.OK && result) {
          setDirectionsResult(result);
          const leg = result.routes[0].legs[0];
          setDistance(leg.distance?.text ?? '');
          setDuration(leg.duration?.text ?? '');
          const polyline = (result.routes[0] as any).overview_polyline as string | undefined;
          setRouteMeta({ distanceMeters: leg.distance?.value || 0, durationSeconds: leg.duration?.value || 0, polyline: polyline || '' });
          if (mapRef.current) {
            const bounds = new google.maps.LatLngBounds();
            bounds.extend({ lat: pickupPos.latitude,  lng: pickupPos.longitude  });
            bounds.extend({ lat: dropoffPos.latitude, lng: dropoffPos.longitude });
            mapRef.current.fitBounds(bounds, 56);
          }
        }
      },
    );
  }, [pickupPos, dropoffPos]);

  useEffect(() => { calculateRoute(); }, [calculateRoute]);

  // ── fare ─────────────────────────────────────────────────────────────────────
  const distanceKm   = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedTier = tiers.find(t => t.id === selectedTierId) || tiers[0];

  const baseFare = useMemo(() => {
    if (!selectedTier || distanceKm === 0) return 0;
    return calculateRideFare({
      distanceMeters:  distanceKm * 1000,
      durationMinutes: duration ? parseInt(duration) : 0,
      config:          selectedTier,
    });
  }, [selectedTier, distanceKm, duration]);

  const discount  = appliedPromo?.discountAmount ?? 0;
  const totalFare = Math.max(0, baseFare - discount);
  const walletBal = walletData?.balance ?? 0;

  // ── handlers ─────────────────────────────────────────────────────────────────
  const handleSwap = () => {
    setPickup(dropoff);   setDropoff(pickup);
    setPickupPos(dropoffPos); setDropoffPos(pickupPos);
  };

  const handleApplyPromo = async () => {
    if (!promoInput || !user) return;
    if (baseFare <= 0) { toast({ variant: 'destructive', title: 'Set a destination first to apply a promo code' }); return; }
    setIsValidatingPromo(true);
    try {
      const result = await validatePromoAction({ code: promoInput, userId: user.uid, serviceType: 'Rides', orderAmount: baseFare });
      if (result.isValid) {
        setAppliedPromo(result);
        toast({ title: '🎉 Promo applied!' });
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
    if (!pickupPos || !dropoffPos) { toast({ variant: 'destructive', title: 'Set both pickup and destination' }); return; }
    if (!selectedTier)             { toast({ variant: 'destructive', title: 'Select a ride type' }); return; }
    if (paymentMethod === 'wallet' && walletBal < totalFare) {
      toast({ variant: 'destructive', title: `Insufficient EataPay balance (XAF ${walletBal.toLocaleString()} available)` }); return;
    }

    // Mobile Money → checkout page
    if (paymentMethod === 'momo' || paymentMethod === 'orange') {
      const params = new URLSearchParams({
        type: 'Ride', fare: String(totalFare),
        pickup: pickup, dropoff: dropoff,
        lat1: String(pickupPos.latitude),  lng1: String(pickupPos.longitude),
        lat2: String(dropoffPos.latitude), lng2: String(dropoffPos.longitude),
        class: selectedTierId, provider: paymentMethod,
      });
      router.push(`/checkout?${params}`);
      return;
    }

    await requestRide({
      pickupCoords:  pickupPos,
      dropoffCoords: dropoffPos,
      pickupAddress: pickup,
      dropoffAddress: dropoff,
      fare:          totalFare,
      distanceKm,
      etaMinutes:    duration ? parseInt(duration) : 0,
      paymentMethod: paymentMethod as 'wallet' | 'cash',
      serviceClass:  selectedTierId,
      ...(routeMeta && {
        routeDistanceMeters:  routeMeta.distanceMeters,
        routeDurationSeconds: routeMeta.durationSeconds,
        ...(routeMeta.polyline && { routePolyline: routeMeta.polyline }),
      }),
      ...(appliedPromo && {
        promoId:   appliedPromo.promo?.id,
        promoCode: appliedPromo.promo?.code,
        discount:  appliedPromo.discountAmount,
      }),
    });
  };

  const mapCenter = pickupPos
    ? { lat: pickupPos.latitude, lng: pickupPos.longitude }
    : { lat: 4.04, lng: 9.7 };

  if (isUserLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="min-h-dvh bg-gray-50 dark:bg-background text-foreground flex flex-col">

      {/* ── Header ── */}
      <header
        className="sticky top-0 z-30 bg-white/95 dark:bg-background/95 backdrop-blur-xl border-b border-border/30 flex items-center px-4 gap-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top,0px) + 0.75rem)', paddingBottom: '0.75rem' }}
      >
        <button type="button" onClick={() => router.back()}
          className="size-9 rounded-full bg-gray-100 dark:bg-secondary flex items-center justify-center active:scale-90 transition-transform shrink-0">
          <ArrowLeft size={18} />
        </button>
        <h1 className="flex-1 text-center text-base font-black tracking-tight">Book a Ride</h1>
        <div className="size-9" />
      </header>

      {/* ── Scrollable body ── */}
      <div className="flex-1 max-w-xl mx-auto w-full px-4 pt-4 space-y-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom,0px) + 15rem)' }}>

        {/* ── From / To card ── */}
        <div className="bg-white dark:bg-card rounded-2xl border border-border/40 shadow-sm overflow-visible">
          {/* From row */}
          <div className="relative flex items-center gap-3 px-4 py-3">
            {/* vertical connector */}
            <div className="absolute left-[1.85rem] top-[3.25rem] h-3 w-0 border-l-2 border-dashed border-border/50 pointer-events-none" />
            <CircleDot className="size-3 text-blue-500 shrink-0 z-10" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground w-7 shrink-0">From</span>
            <div className="flex-1 min-w-0">
              <InAppPlaceAutocomplete
                variant="soft" value={pickup} onInputChange={setPickup}
                onPlaceSelect={(place: any) => {
                  if (place?.formatted_address) setPickup(place.formatted_address);
                  if (place?.geometry?.location) setPickupPos({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
                }}
                countryRestriction="cm" placeholder="Pickup location" enableCurrentLocation
              />
            </div>
            <button type="button" onClick={handleSwap} aria-label="Swap locations"
              className="size-8 rounded-full border border-border/50 bg-gray-50 dark:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-border active:scale-90 transition-all shrink-0">
              <ArrowUpDown size={13} />
            </button>
          </div>

          <div className="mx-4 h-px bg-border/30" />

          {/* To row */}
          <div className="flex items-center gap-3 px-4 py-3">
            <MapPin className="size-3.5 text-primary shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground w-7 shrink-0">To</span>
            <div className="flex-1 min-w-0">
              <InAppPlaceAutocomplete
                variant="soft" value={dropoff} onInputChange={setDropoff}
                onPlaceSelect={(place: any) => {
                  if (place?.formatted_address) setDropoff(place.formatted_address);
                  if (place?.geometry?.location) setDropoffPos({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
                }}
                countryRestriction="cm" placeholder="Where to?" dropUp
              />
            </div>
            {dropoff && (
              <button type="button" onClick={() => { setDropoff(''); setDropoffPos(null); setDirectionsResult(null); }}
                className="size-5 rounded-full bg-gray-100 dark:bg-secondary flex items-center justify-center text-muted-foreground active:scale-90 shrink-0">
                <X size={10} />
              </button>
            )}
          </div>
        </div>

        {/* ── Map ── */}
        <div className="rounded-2xl overflow-hidden relative bg-gray-100 dark:bg-secondary" style={{ height: 200 }}>
          {isLoaded && (
            <GoogleMap
              onLoad={(m) => { mapRef.current = m; }}
              mapContainerStyle={{ width: '100%', height: '100%' }}
              center={mapCenter} zoom={13}
              options={{ disableDefaultUI: true, gestureHandling: 'greedy', clickableIcons: false, styles: isDark ? darkMapStyle : lightMapStyle }}
            >
              {directionsResult && (
                <DirectionsRenderer
                  directions={directionsResult}
                  options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#e11d1d', strokeOpacity: 0.95, strokeWeight: 4, zIndex: 50 } }}
                />
              )}
              {pickupPos && (window as any).google && (
                <AdvancedMarker position={{ lat: pickupPos.latitude, lng: pickupPos.longitude }}
                  icon={{ url: '/user-location-marker.svg', scaledSize: new google.maps.Size(28, 28) }} />
              )}
              {dropoffPos && (window as any).google && (
                <AdvancedMarker position={{ lat: dropoffPos.latitude, lng: dropoffPos.longitude }}
                  icon={{ url: '/home-pin.svg', scaledSize: new google.maps.Size(28, 28) }} />
              )}
            </GoogleMap>
          )}

          {/* ETA / distance pill */}
          {distance && duration && (
            <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 bg-white/95 dark:bg-black/80 backdrop-blur rounded-xl px-3 py-1.5 shadow-md">
              <Clock size={10} className="text-muted-foreground" />
              <span className="text-[11px] font-black">{duration} ({distance})</span>
            </div>
          )}

          {/* View on map */}
          <button type="button"
            onClick={() => {
              if (pickupPos && dropoffPos)
                window.open(`https://www.google.com/maps/dir/${pickupPos.latitude},${pickupPos.longitude}/${dropoffPos.latitude},${dropoffPos.longitude}`, '_blank');
            }}
            className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 bg-white/95 dark:bg-black/80 backdrop-blur rounded-xl px-3 py-1.5 shadow-md text-primary active:scale-95 transition-transform">
            <Map size={10} />
            <span className="text-[11px] font-black">View on map</span>
          </button>
        </div>

        {/* ── Choose a Ride ── */}
        <div className="bg-white dark:bg-card rounded-2xl border border-border/40 shadow-sm p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-black tracking-tight">Choose a Ride</h2>
            {tiers.length > 1 && (
              <span className="flex items-center gap-1 text-[12px] font-black text-primary">
                Compare <SlidersHorizontal size={11} />
              </span>
            )}
          </div>

          {tiers.length === 0 ? (
            <div className="py-8 flex flex-col items-center gap-2 text-center">
              <Car className="size-9 text-muted-foreground/30" />
              <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground/50">No ride types configured</p>
              <p className="text-[10px] text-muted-foreground/40">Admin can add ride types in Settings → Rides</p>
            </div>
          ) : (
            <div className="space-y-2">
              {tiers.map((tier) => {
                const tierFare = calculateRideFare({
                  distanceMeters:  distanceKm * 1000,
                  durationMinutes: duration ? parseInt(duration) : 0,
                  config:          tier,
                });
                const isActive = selectedTierId === tier.id;
                return (
                  <button key={tier.id} type="button" onClick={() => setSelectedTierId(tier.id)}
                    className={cn(
                      'w-full flex items-center gap-3 rounded-xl p-3 border-2 transition-all active:scale-[0.99] text-left',
                      isActive
                        ? 'border-primary/60 bg-primary/5 shadow-sm shadow-primary/10'
                        : 'border-border/40 bg-white dark:bg-card/50 hover:border-border/60',
                    )}>
                    {/* Vehicle image */}
                    <div className="w-[60px] h-11 rounded-xl bg-gray-100 dark:bg-secondary/60 shrink-0 flex items-center justify-center overflow-hidden relative">
                      <Image
                        src={tier.imageUrl || '/eatalyft-car.png'}
                        alt={tier.name} fill className="object-contain p-1.5"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/eatalyft-car.png'; }}
                        sizes="60px"
                      />
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-black tracking-tight">{tier.name}</span>
                        <span className="flex items-center gap-0.5 text-[10px] font-bold text-muted-foreground">
                          <Users size={9} /> {tier.maxPassengers || 4}
                        </span>
                      </div>
                      {tier.description && (
                        <p className="text-[10px] text-muted-foreground truncate">{tier.description}</p>
                      )}
                      {distance && duration && (
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] text-muted-foreground/70 flex items-center gap-0.5">
                            <Clock size={8} /> {duration}
                          </span>
                          <span className="text-[10px] text-muted-foreground/70 flex items-center gap-0.5">
                            <Navigation size={8} /> {distance}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Fare + radio */}
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span className={cn('text-[14px] font-black tracking-tight', isActive ? 'text-primary' : 'text-foreground')}>
                        {distanceKm > 0 ? `XAF ${tierFare.toLocaleString()}` : '—'}
                      </span>
                      <div className={cn(
                        'size-5 rounded-full border-2 transition-all flex items-center justify-center',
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
        <div className="bg-white dark:bg-card rounded-2xl border border-border/40 shadow-sm p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-primary">
              <Tag size={14} />
              <span className="text-sm font-black">Promo Code</span>
            </div>
            {!showPromo && !appliedPromo && (
              <button type="button" onClick={() => setShowPromo(true)}
                className="text-primary text-sm font-black hover:underline">Apply</button>
            )}
          </div>

          {appliedPromo ? (
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl px-3 py-2">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              <span className="text-[12px] font-black text-emerald-700 dark:text-emerald-400 flex-1">
                {appliedPromo.promo?.code} — XAF {discount.toLocaleString()} off
              </span>
              <button type="button" onClick={() => { setAppliedPromo(null); setPromoInput(''); }}
                className="text-muted-foreground hover:text-foreground active:scale-90">
                <X size={13} />
              </button>
            </div>
          ) : showPromo ? (
            <div className="flex gap-2">
              <input
                value={promoInput} onChange={e => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Enter promo code"
                className="flex-1 h-10 rounded-xl bg-gray-100 dark:bg-secondary border-none px-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button type="button" onClick={handleApplyPromo} disabled={isValidatingPromo || !promoInput}
                className="h-10 px-5 rounded-xl bg-primary text-white text-sm font-black disabled:opacity-50 active:scale-95 transition-transform flex items-center gap-1.5">
                {isValidatingPromo ? <Loader2 size={13} className="animate-spin" /> : null}
                Apply
              </button>
            </div>
          ) : null}
        </div>

        {/* ── Payment Method ── */}
        <div className="bg-white dark:bg-card rounded-2xl border border-border/40 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-black">Payment Method</span>
            <div className="flex items-center gap-1 text-[11px] text-emerald-600">
              <Shield size={11} />
              <span className="font-bold">Secure Payment</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {PAYMENT_METHODS.map(({ id, label, Icon, color }) => {
              const active = paymentMethod === id;
              const isWallet = id === 'wallet';
              return (
                <button key={id} type="button" onClick={() => setPaymentMethod(id)}
                  className={cn(
                    'relative flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl border-2 transition-all active:scale-95',
                    active
                      ? 'border-primary bg-primary/5 shadow-sm shadow-primary/10'
                      : 'border-border/40 bg-gray-50 dark:bg-secondary/40 hover:border-border/60',
                  )}>
                  {active && (
                    <div className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-primary flex items-center justify-center shadow-sm">
                      <CheckCircle2 size={9} className="text-white" />
                    </div>
                  )}
                  <div className="relative">
                    <Icon size={20} className={active ? 'text-primary' : color} />
                    {active && isWallet && walletBal > 0 && (
                      <div className="absolute -bottom-0.5 -right-1 size-2 rounded-full bg-emerald-500" />
                    )}
                  </div>
                  <span className="text-[9px] font-black uppercase tracking-wider leading-tight text-center">
                    {label}
                  </span>
                  {isWallet && (
                    <span className="text-[8px] text-muted-foreground font-bold">
                      {walletBal > 0 ? `XAF ${walletBal.toLocaleString()}` : 'Top up'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {paymentMethod === 'wallet' && walletBal < totalFare && totalFare > 0 && (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl px-3 py-2">
              <Info size={12} />
              <span className="text-[11px] font-bold">
                Insufficient balance. <Link href="/profile/wallet?action=topup" className="font-black hover:opacity-80">Top up →</Link>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Fixed bottom bar ── */}
      <div
        className="fixed bottom-0 left-0 right-0 bg-white/97 dark:bg-background/97 backdrop-blur-xl border-t border-border/30 px-4 pt-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom,0px) + 0.75rem)' }}
      >
        <div className="max-w-xl mx-auto">
          {/* Fare + confirm row */}
          <div className="flex items-center gap-3 mb-2">
            {/* Fare */}
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Total Fare</p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xl font-black tracking-tight">
                  {totalFare > 0 ? `XAF ${totalFare.toLocaleString()}` : '—'}
                </span>
                {appliedPromo && discount > 0 && (
                  <span className="text-[10px] font-black text-emerald-600">-XAF {discount.toLocaleString()}</span>
                )}
              </div>
              {totalFare > 0 && (
                <button type="button" onClick={() => setShowFareDetails(v => !v)}
                  className="flex items-center gap-0.5 text-[10px] text-primary font-bold mt-0.5">
                  View fare details <ChevronDown size={10} className={cn('transition-transform', showFareDetails && 'rotate-180')} />
                </button>
              )}
            </div>

            {/* Confirm button */}
            <button type="button" onClick={handleConfirm}
              disabled={isBooking || !pickupPos || !dropoffPos || tiers.length === 0}
              className="flex-[1.4] h-13 min-h-[3.25rem] rounded-2xl bg-primary text-white text-sm font-black tracking-tight disabled:opacity-50 active:scale-[0.98] transition-transform flex items-center justify-center gap-2 shadow-lg shadow-primary/25">
              {isBooking ? <><Loader2 size={15} className="animate-spin" /> Booking…</> : 'Confirm Ride'}
            </button>
          </div>

          {/* Fare breakdown (collapsible) */}
          {showFareDetails && totalFare > 0 && selectedTier && (
            <div className="mb-2 p-3 rounded-xl bg-gray-50 dark:bg-secondary/40 border border-border/30 text-[11px] space-y-1">
              <div className="flex justify-between font-bold">
                <span className="text-muted-foreground">Base fare</span>
                <span>XAF {selectedTier.baseFare.toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-muted-foreground">Distance ({distanceKm.toFixed(1)} km)</span>
                <span>XAF {(Math.max(0, distanceKm - selectedTier.baseKm) * selectedTier.perKmCost).toLocaleString()}</span>
              </div>
              {appliedPromo && discount > 0 && (
                <div className="flex justify-between font-bold text-emerald-600">
                  <span>Promo ({appliedPromo.promo?.code})</span>
                  <span>-XAF {discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between font-black border-t border-border/30 pt-1 mt-1">
                <span>Total</span>
                <span>XAF {totalFare.toLocaleString()}</span>
              </div>
            </div>
          )}

          <p className="text-center text-[10px] text-muted-foreground mb-2.5">
            You can cancel up to 5 mins before pickup
          </p>

          {/* Trust badges */}
          <div className="grid grid-cols-3 gap-1 pt-2 border-t border-border/20">
            {[
              { icon: Navigation,  label: 'Live Tracking',      desc: 'Track your ride in real-time'     },
              { icon: Shield,      label: 'Safe & Reliable',    desc: 'Verified drivers & secure rides'  },
              { icon: CheckCircle2, label: 'Easy Cancellation', desc: 'Cancel up to 5 mins before'       },
            ].map(b => (
              <div key={b.label} className="flex flex-col items-center gap-0.5 text-center px-1">
                <b.icon size={13} className="text-muted-foreground/70" />
                <span className="text-[9px] font-black text-foreground leading-tight">{b.label}</span>
                <span className="text-[8px] text-muted-foreground/70 leading-tight">{b.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────── export ───────────────────────────────────────────

export default function RidePage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RidePageContent />
    </Suspense>
  );
}
