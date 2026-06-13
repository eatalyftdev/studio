'use client';

/**
 * Admin Live Tracking Map — real-time fleet view.
 * Shows all online/on_trip drivers with animated vehicle markers.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import LoadingSpinner from '@/components/loading-spinner';
import { GoogleMap } from '@react-google-maps/api';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Car, Bike, Truck, Navigation, Search, Radio, Users, Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

type VehicleType = 'car' | 'bike' | 'truck' | 'van';
type DriverStatus = 'online' | 'on_trip';
type FilterType = 'all' | VehicleType;

interface DriverLocation {
  id: string;
  uid?: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  status: DriverStatus;
  vehicleType?: VehicleType;
  plateNumber?: string;
  driverName?: string;
  photoURL?: string;
  updatedAt?: any;
}

const mapContainerStyle = { width: '100%', height: '100%' };
const defaultCenter = { lat: 5.9631, lng: 10.1591 }; // Bamenda, Cameroon

const DARK_MAP_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#1a1a2e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a1a2e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8899aa' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2d3748' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca3af' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f3460' }] },
];

function vehicleIcon(type: VehicleType | undefined, status: DriverStatus, heading: number = 0): string {
  const color = status === 'on_trip' ? '#3b82f6' : '#22c55e';
  return `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <g transform="rotate(${heading}, 18, 18)">
        <circle cx="18" cy="18" r="16" fill="${color}" fill-opacity="0.2" stroke="${color}" stroke-width="2"/>
        <text x="18" y="23" text-anchor="middle" font-size="16">${type === 'bike' ? '🏍️' : type === 'truck' ? '🚛' : type === 'van' ? '🚐' : '🚗'}</text>
      </g>
    </svg>
  `)}`;
}

const VEHICLE_FILTERS: { key: FilterType; label: string; icon: React.ReactNode }[] = [
  { key: 'all',   label: 'All',    icon: <Users size={13} /> },
  { key: 'car',   label: 'Cars',   icon: <Car size={13} /> },
  { key: 'bike',  label: 'Bikes',  icon: <Bike size={13} /> },
  { key: 'truck', label: 'Trucks', icon: <Truck size={13} /> },
  { key: 'van',   label: 'Vans',   icon: <Navigation size={13} /> },
];

export default function AdminTrackingPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const firestore = useFirestore();
  const { isLoaded, loadError } = useGoogleMaps();
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [selected, setSelected] = useState<DriverLocation | null>(null);

  const locQ = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'driver_locations'),
      where('status', 'in', ['online', 'on_trip']),
    );
  }, [firestore]);

  const { data: drivers } = useCollection<DriverLocation>(locQ);

  const onMapLoad = useCallback((map: google.maps.Map) => { mapRef.current = map; }, []);

  const filtered = (drivers || []).filter(d => {
    if (d.id === '_init') return false;
    if (filter !== 'all' && d.vehicleType !== filter) return false;
    if (search.trim() && !d.driverName?.toLowerCase().includes(search.toLowerCase()) && !d.plateNumber?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  useEffect(() => {
    if (!isLoaded || !mapRef.current || !window.google?.maps?.marker?.AdvancedMarkerElement) return;

    const current = new Set(filtered.map(d => d.id));

    markersRef.current.forEach((marker, id) => {
      if (!current.has(id)) { marker.map = null; markersRef.current.delete(id); }
    });

    filtered.forEach(driver => {
      if (!driver.lat || !driver.lng) return;
      const pos = { lat: driver.lat, lng: driver.lng };

      if (markersRef.current.has(driver.id)) {
        const m = markersRef.current.get(driver.id)!;
        m.position = pos;
      } else {
        const el = document.createElement('div');
        el.innerHTML = `<img src="${vehicleIcon(driver.vehicleType, driver.status, driver.heading)}" width="36" height="36" style="cursor:pointer"/>`;
        const marker = new window.google.maps.marker.AdvancedMarkerElement({
          map: mapRef.current!, position: pos, content: el, title: driver.driverName,
        });
        marker.addListener('click', () => setSelected(driver));
        markersRef.current.set(driver.id, marker);
      }
    });
  }, [filtered, isLoaded]);

  const panTo = (d: DriverLocation) => {
    mapRef.current?.panTo({ lat: d.lat, lng: d.lng });
    mapRef.current?.setZoom(16);
    setSelected(d);
  };

  if (isChecking) return <LoadingSpinner />;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 shrink-0 flex flex-col bg-card border-r border-border/50 z-10">
        <div className="p-4 border-b border-border/30 space-y-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10">
              <Radio size={16} className="text-emerald-500 animate-pulse" />
            </div>
            <div>
              <h2 className="font-black text-sm">Live Fleet</h2>
              <p className="text-[10px] text-muted-foreground">{filtered.length} active driver{filtered.length !== 1 ? 's' : ''}</p>
            </div>
          </div>

          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search driver or plate…" className="pl-8 h-8 text-xs" />
          </div>

          <div className="flex flex-wrap gap-1">
            {VEHICLE_FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold border transition-colors',
                  filter === f.key ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:border-primary/40',
                )}
              >{f.icon} {f.label}</button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No active drivers</div>
          ) : filtered.map(d => (
            <button
              key={d.id}
              onClick={() => panTo(d)}
              className={cn(
                'w-full text-left rounded-xl p-3 hover:bg-secondary/60 transition-colors border',
                selected?.id === d.id ? 'bg-secondary/60 border-primary/30' : 'border-transparent',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold truncate">{d.driverName || 'Driver'}</span>
                <span className={cn(
                  'shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase',
                  d.status === 'on_trip' ? 'bg-blue-500/20 text-blue-500' : 'bg-emerald-500/20 text-emerald-500',
                )}>{d.status === 'on_trip' ? 'On Trip' : 'Online'}</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] text-muted-foreground">{d.plateNumber || 'No plate'}</span>
                <span className="text-[10px] text-muted-foreground capitalize">· {d.vehicleType || 'car'}</span>
              </div>
              {d.updatedAt?.toDate && (
                <p className="text-[9px] text-muted-foreground/60 mt-0.5">
                  Updated {formatDistanceToNow(d.updatedAt.toDate(), { addSuffix: true })}
                </p>
              )}
            </button>
          ))}
        </div>

        {/* Stats bar */}
        <div className="p-3 border-t border-border/30 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg bg-emerald-500/10 py-2">
            <p className="text-lg font-black text-emerald-500">{filtered.filter(d => d.status === 'online').length}</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Online</p>
          </div>
          <div className="rounded-lg bg-blue-500/10 py-2">
            <p className="text-lg font-black text-blue-500">{filtered.filter(d => d.status === 'on_trip').length}</p>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">On Trip</p>
          </div>
        </div>
      </aside>

      {/* Map */}
      <div className="flex-1 relative">
        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-background text-muted-foreground text-sm">
            Map failed to load. Check your Google Maps API key.
          </div>
        )}
        {!isLoaded ? (
          <div className="absolute inset-0 flex items-center justify-center bg-background">
            <LoadingSpinner />
          </div>
        ) : (
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={defaultCenter}
            zoom={12}
            onLoad={onMapLoad}
            options={{
              mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || undefined,
              styles: DARK_MAP_STYLES,
              disableDefaultUI: false,
              zoomControl: true,
              streetViewControl: false,
              mapTypeControl: false,
              fullscreenControl: true,
            }}
          />
        )}

        {/* Selected driver card */}
        {selected && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-card border border-border/50 rounded-2xl shadow-xl p-4 min-w-[260px] flex items-center gap-3">
            <div className={cn(
              'p-2.5 rounded-xl',
              selected.status === 'on_trip' ? 'bg-blue-500/10' : 'bg-emerald-500/10',
            )}>
              <Car size={20} className={selected.status === 'on_trip' ? 'text-blue-500' : 'text-emerald-500'} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-sm">{selected.driverName || 'Driver'}</p>
              <p className="text-xs text-muted-foreground">{selected.plateNumber} · {selected.vehicleType}</p>
              <p className="text-xs text-muted-foreground">{selected.speed ? `${Math.round(selected.speed)} km/h` : ''}</p>
            </div>
            <button onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground text-lg leading-none">×</button>
          </div>
        )}
      </div>
    </div>
  );
}
