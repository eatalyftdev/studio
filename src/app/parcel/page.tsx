'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore, useCollection } from '@/firebase';
import { Slider } from '@/components/ui/slider';
import {
  ArrowLeft, Bell, Package, Bike, Zap, Tag, X, Navigation, MapPin,
  ChevronRight, ShieldCheck, Clock, Loader2, Package2, Activity,
  PackageCheck, PackageSearch, PackageX, Route, Timer,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGeolocation } from '@/hooks/use-geolocation';
import LoadingSpinner from '@/components/loading-spinner';
import { useLoadScript } from '@react-google-maps/api';
import type { Libraries } from '@react-google-maps/api';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import { useToast } from '@/hooks/use-toast';
import { doc, collection, query, where, orderBy, limit } from 'firebase/firestore';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useBooking } from '@/hooks/use-booking';
import Link from 'next/link';
import BottomNav from '@/components/bottom-nav';
import { format, addDays } from 'date-fns';

const packageSizes = [
  { id: 'small',  label: 'Small',  desc: 'Up to 5 KG' },
  { id: 'medium', label: 'Medium', desc: '5 – 20 KG' },
  { id: 'large',  label: 'Large',  desc: '20 – 50 KG' },
];

type SpeedTier = {
  id: string;
  label: string;
  sub: string;
  multiplier: number;
  etaDays: number;
  enabled?: boolean;
};

const DEFAULT_DELIVERY_SPEEDS: SpeedTier[] = [
  { id: 'eco',      label: 'Standard', sub: '3 – 5 Days', multiplier: 1.0, etaDays: 4, enabled: true },
  { id: 'express',  label: 'Express',  sub: '1 – 2 Days', multiplier: 1.5, etaDays: 1, enabled: true },
  { id: 'same_day', label: 'Same Day', sub: 'Today',      multiplier: 2.2, etaDays: 0, enabled: true },
];

const speedIcon = (id: string) => {
  if (id === 'same_day') return Timer;
  if (id === 'express') return Zap;
  return Bike;
};

const whyFeatures = [
  { icon: Activity,    label: 'Real-time',   sub: 'Tracking'  },
  { icon: ShieldCheck, label: 'Secure',       sub: 'Delivery'  },
  { icon: Tag,         label: 'Best',         sub: 'Prices'    },
  { icon: Clock,       label: '24/7',         sub: 'Support'   },
];

const libraries: Libraries = ['places'];

type RecentParcel = {
  id: string;
  trackingId: string;
  pickupLocation: string;
  dropoffLocation: string;
  price: number;
  packageWeight?: number;
  packageSize?: string;
  createdAt: any;
  status: string;
};

const statusConfig = (status: string) => {
  switch ((status || '').toLowerCase()) {
    case 'delivered':  return { label: 'Delivered',  cls: 'text-green-600 bg-green-50',  icon: PackageCheck };
    case 'cancelled':  return { label: 'Cancelled',  cls: 'text-red-500 bg-red-50',      icon: PackageX };
    case 'in_transit': return { label: 'In Transit', cls: 'text-blue-600 bg-blue-50',    icon: Package };
    default:           return { label: 'Pending',    cls: 'text-amber-600 bg-amber-50',  icon: PackageSearch };
  }
};

function shortAddr(addr: string, max = 10) {
  if (!addr) return '—';
  const city = addr.split(',')[0]?.trim();
  return city.length > max ? city.slice(0, max) + '…' : city;
}

function ParcelPageContent() {
  const { user }    = useUser();
  const router      = useRouter();
  const firestore   = useFirestore();
  const { toast }   = useToast();
  const { location } = useGeolocation();
  const { requestParcel, isBooking } = useBooking();

  const [pickupLocation,  setPickupLocation]  = useState('Locating your position...');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [pickupPos,       setPickupPos]       = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffPos,      setDropoffPos]      = useState<{ lat: number; lng: number } | null>(null);
  const [itemName,        setItemName]        = useState('');
  const [weight,          setWeight]          = useState(10.5);
  const [selectedSize,    setSelectedSize]    = useState('medium');
  const [selectedSpeed,   setSelectedSpeed]   = useState('eco');
  const [promoCode,       setPromoCode]       = useState('');
  const [appliedPromo,    setAppliedPromo]    = useState<any>(null);
  const [isValidating,    setIsValidating]    = useState(false);

  // Live route metadata (Google Directions API)
  const [routeDistanceMeters,  setRouteDistanceMeters]  = useState<number | null>(null);
  const [routeDurationSeconds, setRouteDurationSeconds] = useState<number | null>(null);
  const [routePolyline,        setRoutePolyline]        = useState<string | null>(null);
  const [isRouting,            setIsRouting]            = useState(false);
  const [routeError,           setRouteError]           = useState<string | null>(null);

  const configRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/parcels', 'config') : null),
    [firestore],
  );
  const { data: config } = useDoc<any>(configRef);

  // Delivery speeds — sync from admin config, fall back to defaults.
  const deliverySpeeds: SpeedTier[] = useMemo(() => {
    const fromAdmin: SpeedTier[] = Array.isArray(config?.deliverySpeeds) ? config!.deliverySpeeds : [];
    const enabled = fromAdmin.filter((s) => s?.id && s?.enabled !== false);
    return enabled.length > 0 ? enabled : DEFAULT_DELIVERY_SPEEDS;
  }, [config]);

  // Make sure the selected speed always points at a tier that exists.
  useEffect(() => {
    if (!deliverySpeeds.find((s) => s.id === selectedSpeed)) {
      setSelectedSpeed(deliverySpeeds[0]?.id ?? 'eco');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliverySpeeds]);

  const parcelsRef = useMemoFirebase(
    () => (firestore && user)
      ? query(collection(firestore, 'parcels'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'), limit(3))
      : null,
    [firestore, user],
  );
  const { data: recentParcels } = useCollection<RecentParcel>(parcelsRef);

  useEffect(() => {
    if (location && (window as any).google && pickupLocation.includes('Locating')) {
      const ll = { lat: location.latitude, lng: location.longitude };
      setPickupPos(ll);
      new (window as any).google.maps.Geocoder().geocode({ location: ll }, (res: any, st: any) => {
        setPickupLocation(st === 'OK' && res?.[0] ? res[0].formatted_address : 'Current Location');
      });
    }
  }, [location, pickupLocation]);

  const handlePickupSelect = (p: any) => {
    if (p?.formatted_address) setPickupLocation(p.formatted_address);
    if (p?.geometry?.location) setPickupPos({ lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
  };

  const handleDropoffSelect = (p: any) => {
    if (p?.formatted_address) setDropoffLocation(p.formatted_address);
    if (p?.geometry?.location) setDropoffPos({ lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
  };

  // ── Live Directions API: recompute road distance + ETA whenever
  //    pickup or dropoff coordinates change. Debounced + race-safe. ──
  useEffect(() => {
    if (!pickupPos || !dropoffPos || !(window as any).google?.maps) {
      setRouteDistanceMeters(null);
      setRouteDurationSeconds(null);
      setRoutePolyline(null);
      setRouteError(null);
      return;
    }

    let cancelled = false;
    setIsRouting(true);
    setRouteError(null);

    const t = setTimeout(() => {
      try {
        const svc = new (window as any).google.maps.DirectionsService();
        svc.route(
          {
            origin: pickupPos,
            destination: dropoffPos,
            travelMode: (window as any).google.maps.TravelMode.DRIVING,
          },
          (res: any, status: any) => {
            if (cancelled) return;
            setIsRouting(false);
            if (status === 'OK' && res?.routes?.[0]?.legs?.[0]) {
              const leg = res.routes[0].legs[0];
              setRouteDistanceMeters(leg.distance?.value ?? null);
              setRouteDurationSeconds(leg.duration?.value ?? null);
              setRoutePolyline(res.routes[0].overview_polyline ?? null);
            } else {
              setRouteDistanceMeters(null);
              setRouteDurationSeconds(null);
              setRoutePolyline(null);
              setRouteError('No road route found between those points.');
            }
          },
        );
      } catch (err) {
        if (!cancelled) {
          setIsRouting(false);
          setRouteError('Unable to compute route.');
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pickupPos?.lat, pickupPos?.lng, dropoffPos?.lat, dropoffPos?.lng]);

  // ── Fare breakdown — driven by live road distance when available. ──
  const fareBreakdown = useMemo(() => {
    const spd  = deliverySpeeds.find(s => s.id === selectedSpeed);
    const mult = spd?.multiplier ?? 1;

    const tier = config?.weightTiers?.find((t: any) => weight >= t.minWeight && weight <= t.maxWeight)
      ?? config?.weightTiers?.[0];

    const baseFare      = tier?.baseFare ?? 500;
    const includedKm    = tier?.baseKm   ?? 5;
    const perKmCost     = config?.perKmCost ?? 200;
    const distanceKm    = routeDistanceMeters ? routeDistanceMeters / 1000 : 0;
    const billableKm    = Math.max(0, distanceKm - includedKm);
    const distanceFare  = Math.round(billableKm * perKmCost);

    const subtotal = Math.round((baseFare + distanceFare) * mult);
    const discount = appliedPromo?.discountAmount ?? 0;
    const total    = Math.max(0, subtotal - discount);

    return {
      baseFare,
      includedKm,
      perKmCost,
      distanceKm,
      billableKm,
      distanceFare,
      multiplier: mult,
      subtotal,
      discount,
      total,
    };
  }, [weight, config, selectedSpeed, appliedPromo, routeDistanceMeters]);

  const price = fareBreakdown.total;

  const etaDate = useMemo(() => {
    // Prefer live driving duration when both pins are set; otherwise
    // fall back to the speed-tier default (3–5d / 1–2d).
    if (routeDurationSeconds && routeDurationSeconds > 0) {
      const spd = deliverySpeeds.find(s => s.id === selectedSpeed);
      // Express = pure drive time + 30min handling.
      // Standard = drive time scaled (intercity batching, ~3x).
      const handlingSec = selectedSpeed === 'express' ? 30 * 60 : 60 * 60;
      const scale       = selectedSpeed === 'express' ? 1 : 2.5;
      const ms          = (routeDurationSeconds * scale + handlingSec) * 1000;
      return new Date(Date.now() + ms);
    }
    const spd = deliverySpeeds.find(s => s.id === selectedSpeed);
    const d   = addDays(new Date(), spd?.etaDays ?? 4);
    d.setHours(10, 0, 0, 0);
    return d;
  }, [selectedSpeed, routeDurationSeconds]);

  const etaLabel = useMemo(() => {
    if (routeDurationSeconds && routeDurationSeconds > 0) {
      // Live driving time, formatted as "1h 24m" or "32m".
      const total = Math.round(routeDurationSeconds / 60);
      const h = Math.floor(total / 60);
      const m = total % 60;
      return h > 0 ? `${h}h ${m}m` : `${m} min`;
    }
    return null;
  }, [routeDurationSeconds]);

  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    setIsValidating(true);
    try {
      const r = await validatePromoAction({ code: promoCode, userId: user.uid, serviceType: 'Parcels', orderAmount: price + (appliedPromo?.discountAmount || 0) });
      if (r.isValid) { setAppliedPromo(r); toast({ title: 'Promo applied!', variant: 'success' }); }
      else toast({ variant: 'destructive', title: 'Invalid promo', description: (r as any).error });
    } catch { toast({ variant: 'destructive', title: 'Could not validate promo' }); }
    finally { setIsValidating(false); }
  };

  const handleConfirm = async () => {
    if (!user || !dropoffLocation || price <= 0) {
      toast({ variant: 'destructive', title: 'Set your destination first' });
      return;
    }
    const r = await requestParcel({
      pickupLocation, dropoffLocation,
      pickupCoords:  pickupPos  ?? { lat: 4.04, lng: 9.70 },
      dropoffCoords: dropoffPos ?? { lat: 4.04, lng: 9.70 },
      packageSize: selectedSize, packageWeight: weight,
      deliverySpeed: selectedSpeed, itemName, price,
      // Persist live route metadata so tracking + receipts can render
      // the actual road distance / drive time / polyline.
      routeDistanceMeters:  routeDistanceMeters  ?? undefined,
      routeDurationSeconds: routeDurationSeconds ?? undefined,
      routePolyline:        routePolyline        ?? undefined,
      distanceFareXAF:      fareBreakdown.distanceFare,
      baseFareXAF:          fareBreakdown.baseFare,
      ...(appliedPromo && { promoId: appliedPromo.promo.id, promoCode: appliedPromo.promo.code, discount: appliedPromo.discountAmount }),
    }, false);
    if (r?.id) router.push(`/checkout?type=Parcel&parcelId=${r.id}&fare=${price}`);
  };

  const pickupCity = pickupLocation.split(',')[0]?.trim() || 'Your Location';

  return (
    <div className="min-h-screen bg-[#f7f7f8] pb-28">

      {/* ── Fixed Header (Apple-safe — extends into iOS notch / dynamic island) ── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-zinc-100 pt-safe">
        <div className="flex items-center justify-between px-4 h-14">
          <button
            onClick={() => router.back()}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-700 active:scale-90 transition"
          >
            <ArrowLeft size={20} strokeWidth={2.5} />
          </button>
          <h1 className="font-black text-[15px] tracking-tight text-zinc-900">Parcels</h1>
          <Link href="/parcel/history" className="w-8 h-8 flex items-center justify-center rounded-xl text-zinc-700 relative">
            <Bell size={20} strokeWidth={2} />
            <span className="absolute top-1 right-1 w-2 h-2 bg-primary rounded-full" />
          </Link>
        </div>
      </header>

      <div className="pt-[calc(env(safe-area-inset-top,0px)+3.5rem)] px-4 space-y-3">

        {/* ── Hero Card ── */}
        <div className="mt-4 bg-white rounded-3xl p-5 border border-zinc-100 shadow-sm flex items-center gap-4 overflow-hidden relative">
          <div className="flex-1 space-y-1 z-10">
            <h2 className="text-xl font-black text-zinc-900 leading-tight tracking-tight">Send a Parcel</h2>
            <p className="text-xs text-zinc-500 font-medium leading-relaxed max-w-[180px]">
              Fast, safe and reliable delivery anywhere in{' '}
              <span className="text-primary font-black">Cameroon.</span>
            </p>
          </div>
          <div className="relative shrink-0 w-24 h-20 z-10">
            <div className="w-24 h-20 flex items-end justify-center">
              <div className="relative">
                <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center shadow-lg rotate-6 border-2 border-amber-200">
                  <Package size={28} className="text-amber-500 -rotate-6" />
                </div>
                <div className="absolute -top-2 -right-2 w-6 h-6 bg-primary rounded-full flex items-center justify-center shadow-md">
                  <Navigation size={10} className="text-white" />
                </div>
                <div className="absolute -bottom-1 -left-2 w-4 h-4 bg-primary/20 rounded-full" />
              </div>
            </div>
          </div>
          <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-primary/5 rounded-full" />
          <div className="absolute -right-2 top-2 w-12 h-12 bg-amber-50 rounded-full" />
        </div>

        {/* ── Route Card ── */}
        <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm overflow-hidden">
          {/* Pickup */}
          <div className="flex items-center gap-3 px-5 py-4">
            <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center shrink-0">
              <div className="w-3 h-3 bg-primary rounded-full" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 mb-0.5">Collection Node</p>
              <InAppPlaceAutocomplete
                variant="soft"
                value={pickupLocation}
                onInputChange={setPickupLocation}
                onPlaceSelect={handlePickupSelect}
                countryRestriction="cm"
                placeholder="Enter pickup address..."
                enableCurrentLocation
              />
            </div>
            <ChevronRight size={16} className="text-zinc-300 shrink-0" />
          </div>

          <div className="mx-5 h-px bg-zinc-100" />

          {/* Dropoff */}
          <div className="flex items-center gap-3 px-5 py-4">
            <div className="w-8 h-8 border-2 border-zinc-200 rounded-full flex items-center justify-center shrink-0">
              <MapPin size={13} className="text-zinc-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 mb-0.5">Delivery Terminal</p>
              <InAppPlaceAutocomplete
                variant="soft"
                value={dropoffLocation}
                onInputChange={setDropoffLocation}
                onPlaceSelect={handleDropoffSelect}
                countryRestriction="cm"
                placeholder="Enter delivery destination..."
              />
            </div>
            <ChevronRight size={16} className="text-zinc-300 shrink-0" />
          </div>

          {/* ── Live Route Bar — populated by Google Directions API ── */}
          {(pickupPos && dropoffPos) && (
            <div className="border-t border-zinc-100 bg-gradient-to-r from-primary/5 via-white to-primary/5 px-5 py-2.5 flex items-center gap-3 text-[10px] font-bold">
              {isRouting ? (
                <>
                  <Loader2 size={12} className="animate-spin text-primary shrink-0" />
                  <span className="text-zinc-500">Calculating live road route…</span>
                </>
              ) : routeError ? (
                <>
                  <X size={12} className="text-red-500 shrink-0" />
                  <span className="text-red-500">{routeError}</span>
                </>
              ) : routeDistanceMeters && routeDurationSeconds ? (
                <>
                  <div className="flex items-center gap-1.5 text-zinc-700">
                    <Route size={12} className="text-primary" />
                    <span className="font-black tabular-nums">
                      {(routeDistanceMeters / 1000).toFixed(1)} km
                    </span>
                  </div>
                  <span className="text-zinc-300">·</span>
                  <div className="flex items-center gap-1.5 text-zinc-700">
                    <Timer size={12} className="text-primary" />
                    <span className="font-black tabular-nums">{etaLabel}</span>
                    <span className="text-zinc-400 font-semibold">drive</span>
                  </div>
                  {fareBreakdown.distanceFare > 0 && (
                    <>
                      <span className="text-zinc-300 ml-auto">·</span>
                      <span className="text-zinc-500 font-semibold">
                        +XAF <span className="text-zinc-800 font-black">{fareBreakdown.distanceFare.toLocaleString()}</span>
                      </span>
                    </>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* ── Asset Manifest ── */}
        <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm px-5 py-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 mb-2">Asset Manifest</p>
          <input
            className="w-full bg-transparent text-sm font-semibold text-zinc-800 placeholder:text-zinc-300 outline-none"
            placeholder="e.g. Critical Hard Drive"
            value={itemName}
            onChange={e => setItemName(e.target.value)}
          />
        </div>

        {/* ── Size Selector ── */}
        <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {packageSizes.map(sz => (
              <button
                key={sz.id}
                onClick={() => setSelectedSize(sz.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-1.5 py-3 rounded-2xl border-2 transition-all duration-200 active:scale-95',
                  selectedSize === sz.id
                    ? 'border-primary bg-primary text-white shadow-lg shadow-primary/25'
                    : 'border-zinc-100 bg-zinc-50/80 text-zinc-500 hover:border-zinc-200',
                )}
              >
                <span className={cn('text-[11px] font-black tracking-tight', selectedSize === sz.id ? 'text-white' : 'text-zinc-800')}>
                  {sz.label}
                </span>
                <span className={cn('text-[9px] font-semibold', selectedSize === sz.id ? 'text-white/80' : 'text-zinc-400')}>
                  {sz.desc}
                </span>
              </button>
            ))}
          </div>

          {/* Weight slider */}
          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Verified Mass</p>
              <span className="text-sm font-black text-primary">{weight.toFixed(1)} KG</span>
            </div>
            <Slider
              value={[weight]}
              max={50}
              min={0.5}
              step={0.5}
              onValueChange={v => setWeight(v[0])}
              className="py-1"
            />
          </div>
        </div>

        {/* ── Delivery Speed ── */}
        <div className="space-y-2">
          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 px-1">Delivery Speed</p>
          <div className={cn('grid gap-3', deliverySpeeds.length >= 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {deliverySpeeds.map(spd => {
              const Icon = speedIcon(spd.id);
              const active = selectedSpeed === spd.id;
              return (
                <button
                  key={spd.id}
                  onClick={() => setSelectedSpeed(spd.id)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3.5 rounded-2xl border-2 transition-all duration-200 active:scale-95',
                    active
                      ? 'border-primary bg-primary shadow-lg shadow-primary/25'
                      : 'border-zinc-100 bg-white hover:border-zinc-200',
                  )}
                >
                  <div className={cn(
                    'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                    active ? 'bg-white/20' : 'bg-zinc-100',
                  )}>
                    <Icon size={15} className={active ? 'text-white' : 'text-zinc-500'} />
                  </div>
                  <div className="text-left">
                    <p className={cn('text-[11px] font-black leading-none', active ? 'text-white' : 'text-zinc-800')}>
                      {spd.label}
                    </p>
                    <p className={cn('text-[9px] font-semibold mt-0.5', active ? 'text-white/75' : 'text-zinc-400')}>
                      {spd.sub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Promo Code ── */}
        <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm px-5 py-3.5 flex items-center gap-3">
          <Tag size={14} className={cn('shrink-0', appliedPromo ? 'text-primary' : 'text-zinc-300')} />
          <input
            className="flex-1 bg-transparent text-sm font-semibold text-zinc-800 placeholder:text-zinc-300 outline-none uppercase tracking-widest"
            placeholder="Promo Code (Optional)"
            value={promoCode}
            onChange={e => setPromoCode(e.target.value.toUpperCase())}
          />
          {promoCode && !appliedPromo && (
            <button
              onClick={handleApplyPromo}
              disabled={isValidating}
              className="text-[10px] font-black text-primary bg-primary/10 px-3 py-1.5 rounded-xl active:scale-90 transition"
            >
              {isValidating ? <Loader2 size={11} className="animate-spin" /> : 'Apply'}
            </button>
          )}
          {appliedPromo && (
            <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }}>
              <X size={14} className="text-zinc-400" />
            </button>
          )}
        </div>

        {/* ── Summary Card ── */}
        <div className="bg-zinc-950 rounded-3xl p-5 shadow-xl relative overflow-hidden">
          {/* Box icon decoration */}
          <div className="absolute right-4 top-4 opacity-10">
            <Package2 size={56} className="text-white" />
          </div>

          <div className="space-y-1 mb-4 relative z-10">
            <div className="flex items-center gap-2">
              <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Estimated Total</p>
              {isRouting && (
                <span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-amber-400">
                  <Loader2 size={9} className="animate-spin" /> Live
                </span>
              )}
              {!isRouting && routeDistanceMeters && (
                <span className="text-[8px] font-black uppercase tracking-widest text-emerald-400">
                  · Live route
                </span>
              )}
            </div>
            <p className="text-3xl font-black text-white tracking-tight tabular-nums">
              XAF {price > 0 ? price.toLocaleString() : '—'}
            </p>

            {/* Live distance + drive time row */}
            {routeDistanceMeters && routeDurationSeconds && (
              <div className="flex items-center gap-3 pt-1">
                <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-300">
                  <Route size={10} className="text-primary" />
                  <span className="tabular-nums">{(routeDistanceMeters / 1000).toFixed(1)} km</span>
                </span>
                <span className="text-zinc-600">·</span>
                <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-300">
                  <Timer size={10} className="text-primary" />
                  <span className="tabular-nums">{etaLabel}</span>
                  <span className="text-zinc-500 font-semibold">drive</span>
                </span>
              </div>
            )}

            <div className="space-y-0.5 pt-1">
              <p className="text-[11px] font-bold text-zinc-400">
                Delivery ETA &nbsp;·&nbsp;
                <span className="text-zinc-200">
                  {format(etaDate, "EEEE, h:mm aa")}
                </span>
              </p>
              <p className="text-[11px] text-zinc-500 font-medium">{pickupCity}</p>
            </div>

            {/* Fare breakdown — only render once distance is computed */}
            {routeDistanceMeters && fareBreakdown.distanceFare > 0 && (
              <div className="mt-3 pt-3 border-t border-white/5 space-y-1 text-[10px] font-semibold">
                <div className="flex justify-between text-zinc-400">
                  <span>Base fare ({fareBreakdown.includedKm} km included)</span>
                  <span className="text-zinc-200 tabular-nums">XAF {fareBreakdown.baseFare.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Distance · {fareBreakdown.billableKm.toFixed(1)} km × XAF {fareBreakdown.perKmCost}</span>
                  <span className="text-zinc-200 tabular-nums">XAF {fareBreakdown.distanceFare.toLocaleString()}</span>
                </div>
                {fareBreakdown.multiplier !== 1 && (
                  <div className="flex justify-between text-zinc-400">
                    <span>Express multiplier</span>
                    <span className="text-zinc-200 tabular-nums">×{fareBreakdown.multiplier}</span>
                  </div>
                )}
                {fareBreakdown.discount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Promo discount</span>
                    <span className="tabular-nums">−XAF {fareBreakdown.discount.toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            onClick={handleConfirm}
            disabled={isBooking || !dropoffLocation || price <= 0}
            className={cn(
              'w-full h-12 rounded-2xl flex items-center justify-center gap-2 font-black text-[11px] uppercase tracking-widest transition-all active:scale-[0.98]',
              (!dropoffLocation || price <= 0)
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-gradient-to-r from-primary to-red-400 text-white shadow-lg shadow-primary/30',
            )}
          >
            {isBooking
              ? <><Loader2 size={14} className="animate-spin" /> Booking...</>
              : <>Initialize Node {price > 0 ? `(XAF ${price.toLocaleString()})` : ''} <ChevronRight size={14} /></>
            }
          </button>
        </div>

        {/* ── Why EataLyft ── */}
        <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm p-5 space-y-3">
          <p className="text-[11px] font-black uppercase tracking-widest text-zinc-800">Why choose EataLyft?</p>
          <div className="grid grid-cols-4 gap-2">
            {whyFeatures.map(f => (
              <div key={f.label} className="flex flex-col items-center gap-2 py-2">
                <div className="w-10 h-10 bg-zinc-50 rounded-2xl border border-zinc-100 flex items-center justify-center">
                  <f.icon size={17} className="text-zinc-500" />
                </div>
                <div className="text-center">
                  <p className="text-[9px] font-black text-zinc-800 leading-none">{f.label}</p>
                  <p className="text-[8px] text-zinc-400 font-medium leading-none mt-0.5">{f.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Recent Shipments ── */}
        {recentParcels && recentParcels.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <p className="text-[11px] font-black uppercase tracking-widest text-zinc-800">Recent Shipments</p>
              <Link href="/parcel/history" className="text-[10px] font-black text-primary">View all</Link>
            </div>
            <div className="bg-white rounded-3xl border border-zinc-100 shadow-sm overflow-hidden divide-y divide-zinc-50">
              {recentParcels.map(parcel => {
                const sc   = statusConfig(parcel.status);
                const Icon = sc.icon;
                const safeDate = parcel.createdAt?.toDate
                  ? parcel.createdAt.toDate()
                  : parcel.createdAt?.seconds
                    ? new Date(parcel.createdAt.seconds * 1000)
                    : new Date();

                return (
                  <Link key={parcel.id} href={`/parcel/${parcel.id}`} className="flex items-center gap-3 px-4 py-3.5 active:bg-zinc-50 transition">
                    <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', sc.cls)}>
                      <Icon size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-zinc-800 font-mono">#{parcel.trackingId}</span>
                        <span className={cn('text-[8px] font-black px-2 py-0.5 rounded-full', sc.cls)}>{sc.label}</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 font-medium mt-0.5 truncate">
                        {shortAddr(parcel.pickupLocation)} → {shortAddr(parcel.dropoffLocation)}
                        {parcel.packageWeight ? ` · ${parcel.packageWeight} KG` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {parcel.price > 0 && (
                        <p className="text-[10px] font-black text-zinc-800">
                          XAF {parcel.price.toLocaleString()}
                        </p>
                      )}
                      <p className="text-[8px] text-zinc-400 font-medium mt-0.5">
                        {format(safeDate, 'dd MMM, hh:mm aa')}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

export default function ParcelPage() {
  const apiKey     = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: isKeyValid ? apiKey : '',
    libraries,
  });

  if (loadError) return (
    <div className="flex h-svh items-center justify-center text-primary font-black text-sm uppercase animate-pulse">
      Map failed to load
    </div>
  );

  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ParcelPageContent />
    </Suspense>
  );
}
