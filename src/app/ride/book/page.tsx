'use client';

/**
 * EataLyft Horizon — Ride Booking Terminal (mobile-first redesign).
 *
 * Map at the top with the live route, pickup + dropoff cards, the assigned
 * driver card, and a bottom card containing distance / ETA / fare summary,
 * three vehicle classes (LYFTGO / PREMIUM / CAMPUS), voucher input, and the
 * confirm-ride CTA. Wired to the existing useBooking() request flow.
 */

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Image from 'next/image';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, doc, query, where, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField } from '@/components/ui/form';
import {
  ArrowLeft,
  Wallet,
  CircleDollarSign,
  LocateFixed,
  MapPin,
  X,
  Car,
  Gem,
  SmartphoneNfc,
  Ticket,
  Users,
  Phone,
  MessageSquare,
  Shield,
  Plus,
  Star,
  Check,
  SlidersHorizontal,
  Navigation,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import { Input } from '@/components/ui/input';
import { calculateRideFare, type RideTierConfig } from '@/lib/fare';
import { useBooking } from '@/hooks/use-booking';
import { useGeolocation } from '@/hooks/use-geolocation';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import Head from 'next/head';

const formSchema = z.object({
  pickupLocation: z.string().min(1, 'Pickup required.'),
  dropoffLocation: z.string().min(1, 'Destination required.'),
  paymentMethod: z.enum(['wallet', 'cash', 'momo']),
  serviceClass: z.string(),
});
type RideFormValue = z.infer<typeof formSchema>;

const paymentMethods = [
  { id: 'wallet', name: 'EataPay', icon: Wallet },
  { id: 'momo',   name: 'MoMo',    icon: SmartphoneNfc },
  { id: 'cash',   name: 'Cash',    icon: CircleDollarSign },
];

const lightMapStyle = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#f6f6f4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#dbe9f1' }] },
];
const darkMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#120505' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#120505' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#d1c1c0' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#341818' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0303' }] },
];


function tierIcon(tierId: string) {
  const id = tierId?.toLowerCase() || '';
  if (id.includes('premium'))  return Gem;
  if (id.includes('campus') || id.includes('xl') || id.includes('share')) return Users;
  return Car;
}

function tierImage(tierId: string) {
  const id = tierId?.toLowerCase() || '';
  if (id.includes('premium')) return '/eatalyft-car.png';
  if (id.includes('campus') || id.includes('xl')) return '/eatalyft-car.png';
  return '/eatalyft-car.png';
}

function RideBookContent() {
  const { user } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { location } = useGeolocation();

  const [directionsResponse, setDirectionsResponse] = useState<google.maps.DirectionsResult | null>(null);
  // Live route metadata captured from the Google Directions API and persisted
  // on the ride doc so the customer tracking page can render the planned route
  // without re-routing.
  const [routeMeta, setRouteMeta] = useState<{
    distanceMeters:  number;
    durationSeconds: number;
    polyline:        string;
  } | null>(null);
  const [distance, setDistance] = useState<string>('');
  const [duration, setDuration] = useState<string>('');

  const [promoCode, setPromoCode] = useState<string>('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [pickupPosition, setPickupPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [dropoffPosition, setDropoffPosition] = useState<{ latitude: number; longitude: number } | null>(() => {
    const dlat = searchParams?.get('dlat');
    const dlng = searchParams?.get('dlng');
    if (dlat && dlng) return { latitude: parseFloat(dlat), longitude: parseFloat(dlng) };
    return null;
  });
  const [isDark, setIsDark] = useState(false);

  const mapRef = useRef<google.maps.Map | null>(null);

  useEffect(() => {
    setIsDark((typeof window !== 'undefined' && localStorage.getItem('theme')) === 'dark');
  }, []);

  const mapOptions = useMemo(() => ({
    disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
    zoomControl: false,
    gestureHandling: 'greedy' as const,
    clickableIcons: false,
    styles: isDark ? darkMapStyle : lightMapStyle,
  }), [isDark]);

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const configRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/rides', 'config') : null, [firestore]);

  const { data: walletData } = useDoc<{ balance: number }>(walletRef);
  const { data: rideConfig } = useDoc<{ tiers: RideTierConfig[] }>(configRef);
  const { requestRide, isBooking } = useBooking();

  // Surface the current active driver assignment, if any (for the "Arriving in" card)
  const activeRideQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(
      collection(firestore, 'rides'),
      where('userId', '==', user.uid),
      where('status', 'in', ['accepted', 'arriving', 'arrived']),
      limit(1),
    );
  }, [firestore, user]);
  const { data: activeRides } = useCollection<any>(activeRideQuery);
  const activeRide = activeRides?.[0];

  const form = useForm<RideFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      pickupLocation: 'Locating...',
      dropoffLocation: searchParams?.get('dropoff') || '',
      paymentMethod: 'wallet',
      serviceClass: 'lyftgo',
    },
  });

  // Auto-populate pickup with current geolocation.
  useEffect(() => {
    if (location && (window as any).google && form.getValues('pickupLocation') === 'Locating...') {
      const latlng = { latitude: location.latitude, longitude: location.longitude };
      setPickupPosition(latlng);
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode({ location: { lat: latlng.latitude, lng: latlng.longitude } }, (results: any, status: any) => {
        if (status === 'OK' && results?.[0]) {
          form.setValue('pickupLocation', results[0].formatted_address);
        } else {
          form.setValue('pickupLocation', 'Current Location');
        }
      });
    }
  }, [location, form]);

  // Geocode the dropoff if it came from query string but coords were missing.
  useEffect(() => {
    const dropoffQS = searchParams?.get('dropoff');
    if (dropoffQS && !dropoffPosition && (window as any).google) {
      const geocoder = new (window as any).google.maps.Geocoder();
      geocoder.geocode({ address: dropoffQS, region: 'cm' }, (results: any, status: any) => {
        if (status === 'OK' && results?.[0]?.geometry?.location) {
          setDropoffPosition({
            latitude: results[0].geometry.location.lat(),
            longitude: results[0].geometry.location.lng(),
          });
        }
      });
    }
  }, [searchParams, dropoffPosition]);

  // Compute the route whenever both points are present. We also capture the
  // encoded `overview_polyline` so that downstream tracking screens can render
  // the planned path without spending another Directions API call.
  const calculateRoute = React.useCallback(() => {
    if (!(window as any).google || !pickupPosition || !dropoffPosition) {
      setDirectionsResponse(null);
      setRouteMeta(null);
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
          const route = result.routes[0];
          const leg   = route.legs[0];
          setDistance(leg.distance?.text ?? '');
          setDuration(leg.duration?.text ?? '');

          // Prefer the overview_polyline if Google encoded it; otherwise
          // synthesize one by encoding the leg path. Either gives us a
          // compact string we can persist on the ride doc.
          const overview = (route as any).overview_polyline as string | undefined;
          let polyline = overview || '';
          if (!polyline && (window as any).google?.maps?.geometry?.encoding) {
            try {
              const path: google.maps.LatLng[] = [];
              leg.steps.forEach(step => step.path.forEach(p => path.push(p)));
              polyline = google.maps.geometry.encoding.encodePath(path);
            } catch { /* polyline stays empty */ }
          }
          setRouteMeta({
            distanceMeters:  leg.distance?.value || 0,
            durationSeconds: leg.duration?.value || 0,
            polyline,
          });

          if (mapRef.current) {
            const bounds = new google.maps.LatLngBounds();
            bounds.extend({ lat: pickupPosition.latitude, lng: pickupPosition.longitude });
            bounds.extend({ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude });
            mapRef.current.fitBounds(bounds, 80);
          }
        }
      },
    );
  }, [pickupPosition, dropoffPosition]);

  useEffect(() => {
    calculateRoute();
  }, [pickupPosition, dropoffPosition, calculateRoute]);

  const distanceInKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;
  const selectedClassId = form.watch('serviceClass');
  const tiers = rideConfig?.tiers || [];
  const selectedTier = tiers.find(t => t.id === selectedClassId) || tiers[0];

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
      toast({ variant: 'destructive', title: 'Set pickup & destination first' });
      return;
    }
    if (data.paymentMethod === 'wallet' && (walletData?.balance ?? 0) < finalFare) {
      toast({ variant: 'destructive', title: 'Insufficient EataPay balance' });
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
      // Live route metadata for the customer tracking page (/ride/[rideId]).
      ...(routeMeta && {
        routeDistanceMeters:  routeMeta.distanceMeters,
        routeDurationSeconds: routeMeta.durationSeconds,
        ...(routeMeta.polyline && { routePolyline: routeMeta.polyline }),
      }),
      ...(appliedPromo && {
        promoId: appliedPromo.promo.id,
        promoCode: appliedPromo.promo.code,
        discount: appliedPromo.discountAmount,
      }),
    });
  };

  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    if (baseFare <= 0) {
      toast({ variant: 'destructive', title: 'Set destination first' });
      return;
    }
    setIsValidatingPromo(true);
    try {
      const result = await validatePromoAction({
        code: promoCode,
        userId: user.uid,
        serviceType: 'Rides',
        orderAmount: baseFare,
      });
      if (result.isValid) {
        setAppliedPromo(result);
        toast({ title: 'Voucher applied', variant: 'success' });
      } else {
        toast({ variant: 'destructive', title: (result as { error?: string }).error });
      }
    } catch (e) {
      toast({ variant: 'destructive', title: 'Network error' });
    } finally {
      setIsValidatingPromo(false);
    }
  };

  const handlePickupPlaceChanged = (place: any) => {
    if (place?.formatted_address) form.setValue('pickupLocation', place.formatted_address);
    if (place?.geometry?.location) {
      setPickupPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
    }
  };
  const handleDropoffPlaceChanged = (place: any) => {
    if (place?.formatted_address) form.setValue('dropoffLocation', place.formatted_address);
    if (place?.geometry?.location) {
      setDropoffPosition({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
    }
  };

  return (
    <div className="bg-background text-foreground font-body overflow-hidden h-dvh w-full relative flex flex-col">
      <Head>
        <title>EataLyft · Book Ride</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
      </Head>

      {/* === Map (top half) === */}
      <div className="relative flex-1 min-h-[42vh]">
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
                polylineOptions: { strokeColor: '#f20d0d', strokeOpacity: 0.95, strokeWeight: 5, zIndex: 50 },
              }}
            />
          )}
          {pickupPosition && (window as any).google && (
            <AdvancedMarker
              position={{ lat: pickupPosition.latitude, lng: pickupPosition.longitude }}
              icon={{ url: '/user-location-marker.svg', scaledSize: new google.maps.Size(32, 32) }}
            />
          )}
          {dropoffPosition && (window as any).google && (
            <AdvancedMarker
              position={{ lat: dropoffPosition.latitude, lng: dropoffPosition.longitude }}
              icon={{ url: '/home-pin.svg', scaledSize: new google.maps.Size(32, 32) }}
            />
          )}
        </GoogleMap>

        {/* Top safe-area bar — back + safety */}
        <div
          className="absolute inset-x-0 top-0 z-20 px-4 pb-2 flex items-center justify-between"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0) + 0.75rem)' }}
        >
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Back"
            className="size-10 rounded-full bg-white/95 dark:bg-black/70 backdrop-blur-md shadow-lg flex items-center justify-center text-foreground active:scale-95 transition-transform"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => toast({ title: 'Safety toolkit', description: 'Emergency, share trip, and trusted contacts coming.' })}
            className="h-10 px-3.5 rounded-full bg-white/95 dark:bg-black/70 backdrop-blur-md shadow-lg flex items-center gap-2 text-foreground text-xs font-black tracking-tight active:scale-95 transition-transform"
          >
            <Shield size={14} /> Safety
          </button>
        </div>

        {/* Pickup / Dropoff floating cards */}
        <div className="absolute inset-x-0 bottom-3 z-20 px-4">
          <Form {...form}>
            <div className="bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-border/40 overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border/40">
                <span className="size-2.5 rounded-full bg-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <InAppPlaceAutocomplete
                    variant="soft"
                    value={form.watch('pickupLocation') || ''}
                    onInputChange={(v) => form.setValue('pickupLocation', v)}
                    onPlaceSelect={handlePickupPlaceChanged}
                    countryRestriction="cm"
                    placeholder="Pickup location"
                    enableCurrentLocation
                    dropUp
                  />
                </div>
                <span className="text-[9px] uppercase font-black tracking-widest text-muted-foreground shrink-0">Pickup</span>
              </div>
              <div className="flex items-center gap-3 px-4 py-3">
                <MapPin className="text-primary size-4 shrink-0" />
                <div className="flex-1 min-w-0">
                  <InAppPlaceAutocomplete
                    variant="soft"
                    value={form.watch('dropoffLocation') || ''}
                    onInputChange={(v) => form.setValue('dropoffLocation', v)}
                    onPlaceSelect={handleDropoffPlaceChanged}
                    countryRestriction="cm"
                    placeholder="Drop-off location"
                    dropUp
                  />
                </div>
                {form.watch('dropoffLocation') ? (
                  <button
                    type="button"
                    onClick={() => { form.setValue('dropoffLocation', ''); setDropoffPosition(null); setDirectionsResponse(null); }}
                    className="size-6 rounded-full bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground"
                    aria-label="Clear destination"
                  >
                    <X size={12} />
                  </button>
                ) : (
                  <Plus size={14} className="text-muted-foreground" />
                )}
              </div>
            </div>
          </Form>
        </div>
      </div>

      {/* === Bottom sheet === */}
      <section
        className="relative z-30 bg-background border-t border-border/40 rounded-t-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.08)] overflow-y-auto"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0)' }}
      >
        <div className="max-w-xl mx-auto px-5 pt-2 pb-5">
          <div className="w-10 h-1 bg-border rounded-full mx-auto mb-3" />

          {/* Driver Arrival card */}
          {activeRide && (
            <div className="mb-4 bg-card border border-border/60 rounded-2xl px-3 py-3 flex items-center gap-3 shadow-sm">
              <div className="flex flex-col items-start min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Arriving in</span>
                <span className="text-primary text-base font-black tracking-tight">{activeRide.driverEtaMinutes || 6} min</span>
              </div>
              <div className="flex-1 flex items-center gap-2.5 min-w-0">
                <div className="size-10 rounded-full overflow-hidden bg-secondary shrink-0 relative">
                  {activeRide.driverPhotoURL ? (
                    <Image src={activeRide.driverPhotoURL} alt="driver" fill className="object-cover" />
                  ) : (
                    <div className="size-full flex items-center justify-center text-foreground text-xs font-black">{(activeRide.driverName || 'D')[0]}</div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-black tracking-tight truncate">{activeRide.driverName || 'Driver'}</p>
                    <span className="flex items-center gap-0.5 text-[10px] font-black text-amber-600">
                      <Star size={10} className="fill-amber-500 text-amber-500" /> {activeRide.driverRating?.toFixed(1) || '4.8'}
                    </span>
                  </div>
                  <p className="text-[10px] font-bold text-muted-foreground truncate">
                    {activeRide.vehicleModel || 'Toyota Camry'} · {activeRide.vehiclePlate || 'LT 123 AB'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" aria-label="Call driver" className="size-9 rounded-full bg-primary/10 text-primary flex items-center justify-center active:scale-90 transition-transform">
                  <Phone size={14} />
                </button>
                <button type="button" aria-label="Message driver" className="size-9 rounded-full bg-secondary text-foreground flex items-center justify-center active:scale-90 transition-transform">
                  <MessageSquare size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Distance · ETA · Fare */}
          {distance && duration ? (
            <div className="grid grid-cols-3 gap-2 mb-4">
              <Stat label="Distance" value={distance} icon={Navigation} />
              <Stat label="ETA" value={duration} icon={Car} />
              <div className="bg-primary/10 border border-primary/30 rounded-2xl p-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-primary/80">Fare</p>
                <p className="mt-1 text-sm font-black text-primary tracking-tight">FCFA {finalFare.toLocaleString()}</p>
              </div>
            </div>
          ) : (
            <div className="mb-4 rounded-2xl bg-secondary/40 border border-border/40 px-3 py-2.5 text-center">
              <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                Set destination to see fare
              </span>
            </div>
          )}

          {/* Vehicle classes */}
          <div className="space-y-2 mb-4">
            {tiers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-4 text-center text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                No ride classes configured
              </div>
            ) : tiers.map((tier) => {
              const tierFare = calculateRideFare({
                distanceMeters: distanceInKm * 1000,
                durationMinutes: duration ? parseInt(duration) : 0,
                config: tier,
              });
              const isActive = selectedClassId === tier.id;
              const Icon = tierIcon(tier.id);
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => form.setValue('serviceClass', tier.id)}
                  className={cn(
                    'w-full text-left flex items-center gap-3 rounded-2xl px-3 py-2.5 border-2 transition-all active:scale-[0.99]',
                    isActive ? 'bg-card border-primary shadow-md shadow-primary/10' : 'bg-card border-border/50 hover:border-border',
                  )}
                >
                  <div className="size-14 rounded-xl bg-secondary/60 shrink-0 flex items-center justify-center relative overflow-hidden">
                    <Image
                      src={tierImage(tier.id)}
                      alt={tier.name}
                      width={56}
                      height={40}
                      className="object-contain"
                      onError={(e) => { (e.currentTarget as any).style.display = 'none'; }}
                    />
                    <Icon className="size-5 text-foreground/70 absolute" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-black tracking-tight truncate">{tier.name}</p>
                      <p className="text-xs font-bold text-muted-foreground flex items-center gap-1 shrink-0">
                        <Users size={10} /> {(tier as any).maxPassengers || 4}
                      </p>
                    </div>
                    <p className="text-foreground text-[13px] font-black mt-0.5">FCFA {tierFare.toLocaleString()}</p>
                    {(tier as any).description && (
                      <p className="text-[10px] font-bold text-muted-foreground truncate">{(tier as any).description}</p>
                    )}
                  </div>
                  {isActive && (
                    <div className="size-6 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                      <Check size={13} strokeWidth={3} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Voucher */}
          <div className={cn(
            'flex items-center gap-2 mb-3 px-3 h-11 rounded-2xl bg-secondary/40 border transition-colors',
            appliedPromo ? 'border-primary/40' : 'border-border/40 focus-within:border-primary/30',
          )}>
            <Ticket size={14} className={appliedPromo ? 'text-primary' : 'text-muted-foreground'} />
            <Input
              className="bg-transparent border-none p-0 h-auto text-[12px] font-bold focus-visible:ring-0 text-foreground placeholder:text-muted-foreground/60 flex-1"
              placeholder={appliedPromo ? `Applied: −FCFA ${appliedPromo.discountAmount?.toLocaleString()}` : 'Voucher code'}
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              disabled={!!appliedPromo}
            />
            {!appliedPromo ? (
              <button
                type="button"
                onClick={handleApplyPromo}
                disabled={!promoCode || isValidatingPromo}
                className="text-[11px] font-black text-primary uppercase tracking-widest disabled:opacity-40"
              >
                {isValidatingPromo ? '...' : 'Add'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { setAppliedPromo(null); setPromoCode(''); }}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Remove promo"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Confirm */}
          <div className="flex gap-2">
            <Button
              onClick={form.handleSubmit(onSubmit)}
              disabled={isBooking || finalFare <= 0}
              className="flex-1 h-13 min-h-[3.25rem] rounded-2xl bg-primary text-white font-black tracking-tight text-sm shadow-xl shadow-primary/20 active:scale-[0.99] transition-transform disabled:opacity-50"
            >
              {isBooking ? 'Confirming...' : selectedTier ? `Confirm ${selectedTier.name}` : 'Confirm Ride'}
              {finalFare > 0 && (
                <span className="block text-[11px] font-bold opacity-90 mt-0.5">FCFA {finalFare.toLocaleString()}</span>
              )}
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <button
                  type="button"
                  aria-label="Payment method"
                  className="size-13 min-h-[3.25rem] aspect-square rounded-2xl bg-card border border-border/50 flex items-center justify-center active:scale-95 transition-transform shadow-sm"
                >
                  <SlidersHorizontal size={18} />
                </button>
              </DialogTrigger>
              <DialogContent className="max-w-[320px] rounded-3xl p-6">
                <DialogHeader>
                  <DialogTitle className="text-base font-black tracking-tight">Payment Method</DialogTitle>
                </DialogHeader>
                <div className="grid gap-2 mt-3">
                  {paymentMethods.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => form.setValue('paymentMethod', m.id as any)}
                      className={cn(
                        'flex items-center gap-3 p-3.5 rounded-2xl border transition-colors active:scale-[0.99]',
                        form.watch('paymentMethod') === m.id
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'bg-card border-border/50 text-foreground',
                      )}
                    >
                      <m.icon className="size-4" />
                      <span className="text-sm font-black tracking-tight">{m.name}</span>
                    </button>
                  ))}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div className="bg-card border border-border/50 rounded-2xl p-3">
      <div className="flex items-center gap-1.5">
        <Icon size={11} className="text-muted-foreground" />
        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{label}</span>
      </div>
      <p className="mt-1 text-sm font-black text-foreground tracking-tight">{value}</p>
    </div>
  );
}

export default function RideBookPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useGoogleMaps();

  if (!isKeyValid) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-background text-center gap-4">
        <Navigation className="text-primary size-12" />
        <div className="space-y-1">
          <h2 className="text-xl font-black tracking-tight">Maps not configured</h2>
          <p className="text-xs text-muted-foreground max-w-[220px] leading-relaxed">
            A Google Maps key is required to book a ride.
          </p>
        </div>
        <Button variant="ghost" className="text-xs font-black text-primary" onClick={() => window.location.reload()}>Retry</Button>
      </div>
    );
  }
  if (loadError) return <div className="flex min-h-screen items-center justify-center font-black text-primary bg-background">Map failed to load</div>;
  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RideBookContent />
    </Suspense>
  );
}
