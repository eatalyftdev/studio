'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import {
  ArrowLeft, History, Mail, Package, Package2, Bike, Zap, Tag, X,
  Navigation, Info, Weight, Clock, ChevronRight, Truck, MapPin,
  ShieldCheck, Activity, Star, CheckCircle2, Loader2, Search,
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import BottomNav from '@/components/bottom-nav';

const packageSizes = [
  {
    id: 'small', label: 'Small', sublabel: 'Documents & Envelopes', description: 'Up to 1 kg', icon: Mail,
    img: 'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=400&q=80',
    accent: '#3b82f6',
  },
  {
    id: 'medium', label: 'Medium', sublabel: 'Standard Packages', description: '1 – 5 kg', icon: Package,
    img: 'https://images.unsplash.com/photo-1553413077-190dd305871c?w=400&q=80',
    accent: '#ef4444',
  },
  {
    id: 'large', label: 'Large', sublabel: 'Bulk Goods', description: '5 – 20 kg', icon: Package2,
    img: 'https://images.unsplash.com/photo-1566576721346-d4a3b4eaeb55?w=400&q=80',
    accent: '#f97316',
  },
];

const deliverySpeeds = [
  {
    id: 'eco', label: 'Standard', sub: 'Eco-friendly city transit', time: '~ 60 min', icon: Bike, multiplier: 1.0,
    img: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=80',
    badge: 'ECO', badgeCls: 'bg-green-500 text-white',
  },
  {
    id: 'express', label: 'Express', sub: 'Instant pickup, fastest route', time: '~ 30 min', icon: Zap, multiplier: 1.5,
    img: 'https://images.unsplash.com/photo-1568013516613-5cf7c0f57e50?w=600&q=80',
    badge: 'FASTEST', badgeCls: 'bg-red-600 text-white',
  },
];

const features = [
  { icon: ShieldCheck, label: 'Insured Delivery', sub: 'All parcels covered' },
  { icon: Clock,       label: 'Real-time Tracking', sub: 'Live GPS updates' },
  { icon: Star,        label: 'Rated Pilots',  sub: '4.8 ★ average' },
];

const libraries: ('places')[] = ['places'];
const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: 'geometry',           stylers: [{ color: '#12080a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#12080a' }] },
  { elementType: 'labels.text.fill',   stylers: [{ color: '#c9a9a9' }] },
  { featureType: 'road', elementType: 'geometry',        stylers: [{ color: '#2c1616' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#200e0e' }] },
  { featureType: 'water', elementType: 'geometry',       stylers: [{ color: '#070203' }] },
];
const mapOptions = { disableDefaultUI: true, zoomControl: false, clickableIcons: false, styles: darkMapStyle };

function ParcelHubContent() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { location } = useGeolocation();
  const { requestParcel, isBooking } = useBooking();

  const [pickupLocation, setPickupLocation]     = useState('Locating your position...');
  const [dropoffLocation, setDropoffLocation]   = useState('');
  const [itemName, setItemName]                 = useState('');
  const [pickupAuto, setPickupAuto]             = useState<google.maps.places.Autocomplete | null>(null);
  const [dropoffAuto, setDropoffAuto]           = useState<google.maps.places.Autocomplete | null>(null);
  const [pickupPos, setPickupPos]               = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffPos, setDropoffPos]             = useState<{ lat: number; lng: number } | null>(null);
  const [directionsResp, setDirectionsResp]     = useState<google.maps.DirectionsResult | null>(null);
  const [distance, setDistance]                 = useState('');
  const [duration, setDuration]                 = useState('');
  const [weight, setWeight]                     = useState(2.5);
  const [selectedSize, setSelectedSize]         = useState('medium');
  const [selectedSpeed, setSelectedSpeed]       = useState('eco');
  const [promoCode, setPromoCode]               = useState('');
  const [appliedPromo, setAppliedPromo]         = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [isInfoOpen, setIsInfoOpen]             = useState(false);

  const mapRef = useRef<google.maps.Map | null>(null);
  const configRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/parcels', 'config') : null),
    [firestore],
  );
  const { data: config } = useDoc<any>(configRef);

  useEffect(() => {
    if (location && window.google && pickupLocation.includes('Locating')) {
      const ll = { lat: location.latitude, lng: location.longitude };
      setPickupPos(ll);
      new window.google.maps.Geocoder().geocode({ location: ll }, (res, st) => {
        setPickupLocation(st === 'OK' && res?.[0] ? res[0].formatted_address : 'Current Location');
      });
    }
  }, [location, pickupLocation]);

  useEffect(() => {
    if (!window.google || !pickupPos || !dropoffPos) return;
    new google.maps.DirectionsService().route(
      { origin: pickupPos, destination: dropoffPos, travelMode: google.maps.TravelMode.DRIVING },
      (res, st) => {
        if (st === 'OK' && res) {
          setDirectionsResp(res);
          setDistance(res.routes[0].legs[0].distance?.text ?? '');
          setDuration(res.routes[0].legs[0].duration?.text ?? '');
          if (mapRef.current) {
            const b = new google.maps.LatLngBounds();
            b.extend(pickupPos); b.extend(dropoffPos);
            mapRef.current.fitBounds(b, 80);
          }
        }
      },
    );
  }, [pickupPos, dropoffPos]);

  const handlePickupChange = () => {
    const p = pickupAuto?.getPlace();
    if (p?.formatted_address) setPickupLocation(p.formatted_address);
    if (p?.geometry?.location) setPickupPos({ lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
  };

  const handleDropoffChange = () => {
    const p = dropoffAuto?.getPlace();
    if (p?.formatted_address) setDropoffLocation(p.formatted_address);
    if (p?.geometry?.location) setDropoffPos({ lat: p.geometry.location.lat(), lng: p.geometry.location.lng() });
  };

  const distKm = distance ? parseFloat(distance.replace(/[^0-9.]/g, '')) : 0;

  const price = useMemo(() => {
    if (distKm <= 0 || !config) return 0;
    const tier = config.weightTiers?.find((t: any) => weight >= t.minWeight && weight <= t.maxWeight)
      ?? config.weightTiers?.[0];
    if (!tier) return 500;
    let fare = tier.baseFare + Math.max(0, distKm - tier.baseKm) * config.perKmCost;
    const spd = deliverySpeeds.find(s => s.id === selectedSpeed);
    if (spd) fare *= spd.multiplier;
    return Math.max(0, Math.round(fare - (appliedPromo?.discountAmount ?? 0)));
  }, [weight, distKm, config, selectedSpeed, appliedPromo]);

  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    if (price <= 0) { toast({ variant: 'destructive', title: 'Set your destination first' }); return; }
    setIsValidatingPromo(true);
    try {
      const r = await validatePromoAction({ code: promoCode, userId: user.uid, serviceType: 'Parcels', orderAmount: price + (appliedPromo?.discountAmount || 0) });
      if (r.isValid) { setAppliedPromo(r); toast({ title: 'Promo applied!', variant: 'success' }); }
      else toast({ variant: 'destructive', title: 'Invalid promo', description: (r as any).error });
    } catch { toast({ variant: 'destructive', title: 'Could not validate promo' }); }
    finally { setIsValidatingPromo(false); }
  };

  const handleConfirm = async () => {
    if (!user || !pickupPos || !dropoffPos || price <= 0) return;
    const r = await requestParcel({
      pickupLocation, dropoffLocation, pickupCoords: pickupPos, dropoffCoords: dropoffPos,
      packageSize: selectedSize, packageWeight: weight, deliverySpeed: selectedSpeed,
      itemName, price,
      ...(appliedPromo && { promoId: appliedPromo.promo.id, promoCode: appliedPromo.promo.code, discount: appliedPromo.discountAmount }),
    }, false);
    if (r?.id) router.push(`/checkout?type=Parcel&parcelId=${r.id}&fare=${price}`);
  };

  const mapCenter = pickupPos ?? { lat: 4.04, lng: 9.7 };

  const FormPanel = () => (
    <div className="space-y-5 pb-4">

      {/* ─── Route Card ─── */}
      <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-lg border border-zinc-100 dark:border-zinc-800 p-5 space-y-4">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">Route</p>

        <div className="relative space-y-3">
          <div className="absolute left-[11px] top-10 bottom-10 w-px bg-gradient-to-b from-primary via-primary/30 to-zinc-300 dark:to-zinc-600 pointer-events-none" />

          {/* Pickup */}
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full bg-primary ring-4 ring-primary/20 shrink-0 flex items-center justify-center">
              <Navigation size={9} className="text-white" />
            </div>
            <div className="flex-1">
              <label className="text-[9px] text-zinc-400 font-black uppercase tracking-widest">Pickup</label>
              <Autocomplete onLoad={setPickupAuto} onPlaceChanged={handlePickupChange} fields={['formatted_address', 'geometry']}>
                <input
                  className="w-full mt-0.5 bg-zinc-50 dark:bg-zinc-800 rounded-2xl py-3 px-4 text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 border border-transparent focus:border-primary/40 focus:outline-none transition"
                  value={pickupLocation}
                  onChange={e => setPickupLocation(e.target.value)}
                />
              </Autocomplete>
            </div>
          </div>

          {/* Dropoff */}
          <div className="flex items-center gap-3">
            <div className="w-5 h-5 rounded-full bg-white dark:bg-zinc-800 border-2 border-primary/60 shrink-0 flex items-center justify-center">
              <MapPin size={9} className="text-primary" />
            </div>
            <div className="flex-1">
              <label className="text-[9px] text-zinc-400 font-black uppercase tracking-widest">Destination</label>
              <Autocomplete onLoad={setDropoffAuto} onPlaceChanged={handleDropoffChange} fields={['formatted_address', 'geometry']}>
                <input
                  className="w-full mt-0.5 bg-zinc-50 dark:bg-zinc-800 rounded-2xl py-3 px-4 text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 border border-transparent focus:border-primary/40 focus:outline-none transition"
                  placeholder="Where to deliver?"
                  value={dropoffLocation}
                  onChange={e => setDropoffLocation(e.target.value)}
                />
              </Autocomplete>
            </div>
          </div>
        </div>

        {distance && (
          <div className="flex gap-3 pt-1">
            <div className="flex-1 bg-zinc-50 dark:bg-zinc-800 rounded-2xl py-2.5 px-4 text-center">
              <p className="text-[9px] text-zinc-400 font-black uppercase">Distance</p>
              <p className="text-sm font-black text-zinc-900 dark:text-white">{distance}</p>
            </div>
            <div className="flex-1 bg-zinc-50 dark:bg-zinc-800 rounded-2xl py-2.5 px-4 text-center">
              <p className="text-[9px] text-zinc-400 font-black uppercase">ETA</p>
              <p className="text-sm font-black text-zinc-900 dark:text-white">{duration}</p>
            </div>
          </div>
        )}
      </div>

      {/* ─── Package Config ─── */}
      <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-lg border border-zinc-100 dark:border-zinc-800 p-5 space-y-5">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">Package Details</p>

        <div>
          <label className="text-[9px] text-zinc-400 font-black uppercase tracking-widest mb-2 block">Item Name</label>
          <input
            className="w-full bg-zinc-50 dark:bg-zinc-800 rounded-2xl py-3 px-4 text-sm font-semibold text-zinc-900 dark:text-white placeholder:text-zinc-400 border border-transparent focus:border-primary/40 focus:outline-none transition"
            placeholder="e.g. Birthday Gift, Documents..."
            value={itemName}
            onChange={e => setItemName(e.target.value)}
          />
        </div>

        {/* Size cards */}
        <div>
          <label className="text-[9px] text-zinc-400 font-black uppercase tracking-widest mb-2 block">Package Size</label>
          <div className="grid grid-cols-3 gap-2">
            {packageSizes.map(sz => (
              <button
                key={sz.id}
                onClick={() => setSelectedSize(sz.id)}
                className={cn(
                  'relative overflow-hidden rounded-2xl border-2 transition-all duration-300 active:scale-95 group',
                  selectedSize === sz.id ? 'border-primary shadow-lg shadow-primary/20' : 'border-zinc-100 dark:border-zinc-800 opacity-60 hover:opacity-100',
                )}
              >
                <img
                  src={sz.img}
                  alt={sz.label}
                  className="w-full h-16 object-cover"
                  loading="lazy"
                />
                <div className={cn(
                  'absolute inset-0 transition-all duration-300',
                  selectedSize === sz.id ? 'bg-primary/40' : 'bg-black/40 group-hover:bg-black/30',
                )} />
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-2 px-1">
                  <span className="text-[9px] font-black text-white uppercase tracking-tight leading-none">{sz.label}</span>
                  <span className="text-[7px] text-white/80 font-bold leading-none mt-0.5">{sz.description}</span>
                </div>
                {selectedSize === sz.id && (
                  <div className="absolute top-1.5 right-1.5 w-4 h-4 bg-white rounded-full flex items-center justify-center">
                    <CheckCircle2 size={12} className="text-primary" />
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Weight */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Weight size={13} className="text-primary" />
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Weight</span>
            </div>
            <span className="text-sm font-black text-primary bg-primary/10 px-3 py-1 rounded-xl">{weight.toFixed(1)} kg</span>
          </div>
          <Slider defaultValue={[weight]} max={20} min={0.5} step={0.5} onValueChange={v => setWeight(v[0])} className="py-1" />
          <div className="flex justify-between mt-1">
            <span className="text-[8px] text-zinc-400 font-bold">0.5 kg</span>
            <span className="text-[8px] text-zinc-400 font-bold">20 kg</span>
          </div>
        </div>
      </div>

      {/* ─── Delivery Speed ─── */}
      <div className="space-y-2">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary px-1">Delivery Speed</p>
        <div className="grid grid-cols-2 gap-3">
          {deliverySpeeds.map(spd => (
            <button
              key={spd.id}
              onClick={() => setSelectedSpeed(spd.id)}
              className={cn(
                'relative rounded-3xl overflow-hidden border-2 transition-all duration-300 active:scale-95 text-left group',
                selectedSpeed === spd.id ? 'border-primary shadow-xl shadow-primary/20' : 'border-zinc-100 dark:border-zinc-800 opacity-60 hover:opacity-100',
              )}
            >
              <img
                src={spd.img}
                alt={spd.label}
                className="w-full h-28 object-cover"
                loading="lazy"
              />
              <div className={cn(
                'absolute inset-0 transition-all',
                selectedSpeed === spd.id ? 'bg-gradient-to-t from-black/80 via-black/30 to-transparent' : 'bg-gradient-to-t from-black/70 via-black/20 to-transparent',
              )} />
              <div className="absolute top-2.5 left-2.5">
                <span className={cn('text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest', spd.badgeCls)}>
                  {spd.badge}
                </span>
              </div>
              {selectedSpeed === spd.id && (
                <div className="absolute top-2.5 right-2.5 w-5 h-5 bg-white rounded-full flex items-center justify-center shadow-md">
                  <CheckCircle2 size={13} className="text-primary" />
                </div>
              )}
              <div className="absolute bottom-0 left-0 right-0 p-3">
                <p className="text-white font-black text-sm leading-none">{spd.label}</p>
                <p className="text-white/70 text-[9px] font-bold mt-0.5 leading-none">{spd.time}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ─── Trust Badges ─── */}
      <div className="grid grid-cols-3 gap-2">
        {features.map(f => (
          <div key={f.label} className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800 p-3 text-center">
            <div className="w-8 h-8 bg-primary/10 rounded-xl flex items-center justify-center mx-auto mb-1.5">
              <f.icon size={15} className="text-primary" />
            </div>
            <p className="text-[8px] font-black text-zinc-800 dark:text-white uppercase leading-tight">{f.label}</p>
            <p className="text-[7px] text-zinc-400 font-medium leading-tight mt-0.5">{f.sub}</p>
          </div>
        ))}
      </div>

      {/* ─── Payment Module ─── */}
      <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-lg border border-zinc-100 dark:border-zinc-800 p-5 space-y-4">
        {/* Promo */}
        <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800 rounded-2xl px-4 py-2.5 border border-transparent focus-within:border-primary/30 transition">
          <Tag size={14} className={cn('shrink-0', appliedPromo ? 'text-primary' : 'text-zinc-400')} />
          <input
            className="flex-1 bg-transparent text-[11px] font-black uppercase tracking-widest text-zinc-800 dark:text-white placeholder:text-zinc-400 border-none outline-none"
            placeholder={appliedPromo ? `PROMO APPLIED: -₣${appliedPromo.discountAmount}` : 'ENTER PROMO CODE'}
            value={promoCode}
            onChange={e => setPromoCode(e.target.value.toUpperCase())}
          />
          {promoCode && !appliedPromo && (
            <button onClick={handleApplyPromo} disabled={isValidatingPromo} className="text-[9px] font-black text-primary px-3 py-1 rounded-xl bg-primary/10 active:scale-90 transition-all">
              {isValidatingPromo ? <Loader2 size={12} className="animate-spin" /> : 'APPLY'}
            </button>
          )}
          {appliedPromo && (
            <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }} className="text-zinc-400">
              <X size={14} />
            </button>
          )}
        </div>

        {/* Price row */}
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[9px] font-black text-zinc-400 uppercase tracking-widest mb-1">Estimated Total</p>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-black text-zinc-900 dark:text-white tracking-tighter">
                {price > 0 ? `₣${price.toLocaleString()}` : '—'}
              </span>
              {price > 0 && <span className="text-[9px] text-primary font-black uppercase">FCFA</span>}
            </div>
          </div>
          {price > 0 && (
            <div className="text-right">
              <p className="text-[9px] font-black text-zinc-400 uppercase">Speed</p>
              <p className="text-sm font-black text-zinc-800 dark:text-white capitalize">{selectedSpeed}</p>
            </div>
          )}
        </div>

        <Button
          onClick={handleConfirm}
          disabled={isBooking || price <= 0 || !itemName || !dropoffLocation}
          className="w-full h-14 bg-primary hover:bg-red-600 active:scale-[0.98] transition-all shadow-lg shadow-primary/30 rounded-2xl flex items-center justify-center gap-3 group"
        >
          {isBooking
            ? <><Loader2 size={16} className="animate-spin" /><span className="text-[10px] font-black uppercase tracking-[0.25em]">Booking...</span></>
            : <><span className="text-[10px] font-black uppercase tracking-[0.25em]">Dispatch Now</span><ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" /></>
          }
        </Button>

        <p className="text-[9px] text-zinc-400 text-center font-medium">
          Secure payment · No hidden fees · Cancel anytime
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* ══════════════════════════════════════════
          DESKTOP LAYOUT  (md and above)
      ══════════════════════════════════════════ */}
      <div className="hidden md:flex h-screen bg-zinc-50 dark:bg-zinc-950 overflow-hidden">

        {/* LEFT — Map panel */}
        <div className="relative w-[45%] xl:w-[50%] shrink-0 flex flex-col">
          {/* Map */}
          <div className="flex-1 relative">
            <GoogleMap
              onLoad={m => { mapRef.current = m; }}
              mapContainerStyle={mapContainerStyle}
              center={mapCenter}
              zoom={14}
              options={mapOptions}
            >
              {directionsResp && (
                <DirectionsRenderer
                  directions={directionsResp}
                  options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#ef4444', strokeOpacity: 0.85, strokeWeight: 5 } }}
                />
              )}
              {pickupPos && <MarkerF position={pickupPos} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(38, 38) }} />}
              {dropoffPos && <MarkerF position={dropoffPos} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(38, 38) }} />}
            </GoogleMap>

            {/* Map overlay gradient */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent to-zinc-50/20 dark:to-zinc-950/20 pointer-events-none" />

            {/* Map top badge */}
            <div className="absolute top-4 left-4 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md rounded-2xl px-4 py-2.5 shadow-lg border border-zinc-100 dark:border-zinc-800 flex items-center gap-2.5">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-700 dark:text-white">
                {pickupPos && dropoffPos ? 'Route Active' : 'Live Map'}
              </span>
            </div>

            {/* Hero promo card on map */}
            {!dropoffPos && (
              <div className="absolute bottom-6 left-4 right-4">
                <div className="relative rounded-3xl overflow-hidden h-40 shadow-2xl">
                  <img
                    src="https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=800&q=80"
                    alt="EataLyft Delivery"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-5">
                    <p className="text-white font-black text-lg leading-tight tracking-tight">Fast & Reliable Delivery</p>
                    <p className="text-white/70 text-xs font-medium mt-1">Enter a destination to get started</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT — Form panel */}
        <div className="flex-1 flex flex-col overflow-hidden border-l border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">

          {/* Desktop top bar */}
          <header className="flex items-center justify-between px-6 py-4 bg-white dark:bg-zinc-900 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.back()}
                className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 transition active:scale-95"
              >
                <ArrowLeft size={18} className="text-zinc-700 dark:text-white" />
              </button>
              <div>
                <h1 className="font-black text-lg tracking-tight text-zinc-900 dark:text-white leading-none">Parcel Delivery</h1>
                <p className="text-[10px] text-zinc-400 font-medium mt-0.5">Cameroon-wide logistics</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/parcel/history"
                className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-500 hover:text-primary transition px-3 py-2 rounded-xl hover:bg-primary/5"
              >
                <History size={14} />
                History
              </Link>
              <button
                onClick={() => setIsInfoOpen(true)}
                className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 transition"
              >
                <Info size={16} className="text-zinc-500" />
              </button>
            </div>
          </header>

          {/* Scrollable form */}
          <div className="flex-1 overflow-y-auto px-6 pt-5 pb-8 scrollbar-thin scrollbar-thumb-zinc-200 dark:scrollbar-thumb-zinc-700">
            {FormPanel()}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════
          MOBILE LAYOUT  (below md)
      ══════════════════════════════════════════ */}
      <div className="md:hidden min-h-screen bg-zinc-50 dark:bg-zinc-950">

        {/* Mobile header */}
        <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 h-14 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.back()}
              className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center active:scale-90 transition"
            >
              <ArrowLeft size={16} className="text-zinc-700 dark:text-white" />
            </button>
            <span className="font-black text-base tracking-tight text-zinc-900 dark:text-white">Send a Parcel</span>
          </div>
          <div className="flex items-center gap-1">
            <Link href="/parcel/history" className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
              <History size={15} className="text-zinc-500" />
            </Link>
            <button onClick={() => setIsInfoOpen(true)} className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
              <Info size={15} className="text-zinc-500" />
            </button>
          </div>
        </header>

        {/* Map section (top half) */}
        <div className="relative h-56 mt-14">
          <GoogleMap
            onLoad={m => { mapRef.current = m; }}
            mapContainerStyle={mapContainerStyle}
            center={mapCenter}
            zoom={14}
            options={mapOptions}
          >
            {directionsResp && (
              <DirectionsRenderer
                directions={directionsResp}
                options={{ suppressMarkers: true, polylineOptions: { strokeColor: '#ef4444', strokeOpacity: 0.85, strokeWeight: 4 } }}
              />
            )}
            {pickupPos && <MarkerF position={pickupPos} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(32, 32) }} />}
            {dropoffPos && <MarkerF position={dropoffPos} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(32, 32) }} />}
          </GoogleMap>

          {/* Map status pill */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-full px-4 py-1.5 shadow-lg flex items-center gap-2 border border-zinc-100 dark:border-zinc-800">
            <div className={cn('w-2 h-2 rounded-full', pickupPos && dropoffPos ? 'bg-green-500 animate-pulse' : 'bg-zinc-300')} />
            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600 dark:text-white">
              {pickupPos && dropoffPos ? `Route: ${distance}` : 'Set your route'}
            </span>
          </div>

          {/* Map bottom fade */}
          <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-zinc-50 dark:from-zinc-950 to-transparent pointer-events-none" />
        </div>

        {/* Hero strip with delivery image */}
        <div className="mx-4 -mt-1 rounded-3xl overflow-hidden h-32 relative shadow-lg">
          <img
            src="https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=800&q=80"
            alt="Parcel delivery"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-center pl-5">
            <p className="text-white font-black text-base leading-tight">Same-Day Delivery</p>
            <p className="text-white/70 text-[10px] font-medium mt-0.5">Across Cameroon</p>
            <div className="flex items-center gap-1 mt-2">
              <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
              <span className="text-green-400 text-[9px] font-black uppercase tracking-widest">Agents Online</span>
            </div>
          </div>
        </div>

        {/* Scrollable form */}
        <div className="px-4 pt-4 pb-32 space-y-4">
          {FormPanel()}
        </div>

        {/* Bottom nav — always shown */}
        <BottomNav />
      </div>

      {/* ─── Info Dialog ─── */}
      <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="max-w-sm rounded-3xl p-0 overflow-hidden border-none bg-white dark:bg-zinc-900 shadow-2xl">
          <div className="relative h-40">
            <img
              src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=600&q=80"
              alt="Parcel info"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-4 left-5">
              <DialogTitle className="text-xl font-black text-white tracking-tight">How It Works</DialogTitle>
              <DialogDescription className="text-white/70 text-[10px] font-bold uppercase tracking-widest">EataLyft Parcel</DialogDescription>
            </div>
          </div>
          <div className="p-5 space-y-4">
            {[
              { icon: MapPin, title: 'Set Your Route', desc: 'Enter pickup and destination addresses.' },
              { icon: Package, title: 'Configure Package', desc: 'Choose size, weight and delivery speed.' },
              { icon: Truck, title: 'Dispatch & Track', desc: 'A rated pilot picks up and delivers in real-time.' },
            ].map((s, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="w-8 h-8 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                  <s.icon size={15} className="text-primary" />
                </div>
                <div>
                  <p className="text-sm font-black text-zinc-900 dark:text-white">{s.title}</p>
                  <p className="text-[11px] text-zinc-500 font-medium">{s.desc}</p>
                </div>
              </div>
            ))}
            <Button onClick={() => setIsInfoOpen(false)} className="w-full h-11 rounded-2xl font-black uppercase tracking-widest text-[10px] mt-2">
              Got It
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function ParcelHubPage() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const isKeyValid = apiKey && apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY';

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: isKeyValid ? apiKey : '',
    libraries,
  });

  if (!isKeyValid) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-zinc-50 dark:bg-zinc-950 text-center gap-6">
        <img
          src="https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=600&q=80"
          alt="Delivery"
          className="w-64 h-40 object-cover rounded-3xl shadow-xl"
        />
        <div className="space-y-2">
          <Truck className="text-primary size-10 mx-auto animate-bounce" />
          <h2 className="text-xl font-black uppercase tracking-tight text-zinc-900 dark:text-white">Map Not Available</h2>
          <p className="text-xs text-zinc-500 font-medium max-w-xs mx-auto">
            A Google Maps API key is required. Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to your environment.
          </p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="text-sm font-black uppercase tracking-widest text-primary hover:underline"
        >
          Retry
        </button>
      </div>
    );
  }

  if (loadError) return (
    <div className="flex h-svh items-center justify-center text-primary font-black text-sm uppercase animate-pulse">
      Map failed to load
    </div>
  );

  if (!isLoaded) return <LoadingSpinner />;

  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ParcelHubContent />
    </Suspense>
  );
}
