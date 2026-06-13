'use client';

/**
 * LiveRideTrackingMap — real-time driver tracking for the user PWA.
 * Shows driver moving marker, pickup pin, route polyline, and ETA.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleMap } from '@react-google-maps/api';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Car, Clock, MapPin, Phone, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DriverLocation {
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  status?: string;
  driverName?: string;
  vehicleType?: string;
  plateNumber?: string;
  photoURL?: string;
}

interface Props {
  driverUid: string;
  pickupLat: number;
  pickupLng: number;
  dropoffLat?: number;
  dropoffLng?: number;
  driverName?: string;
  driverPhone?: string;
  driverRating?: number;
  plateNumber?: string;
  vehicleType?: string;
}

const mapContainerStyle = { width: '100%', height: '100%' };

function driverMarkerSvg(heading = 0): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
      <g transform="rotate(${heading}, 20, 20)">
        <circle cx="20" cy="20" r="18" fill="#3b82f6" fill-opacity="0.25" stroke="#3b82f6" stroke-width="2"/>
        <text x="20" y="26" text-anchor="middle" font-size="18">🚗</text>
      </g>
    </svg>
  `)}`;
}

export function LiveRideTrackingMap({
  driverUid, pickupLat, pickupLng, dropoffLat, dropoffLng,
  driverName, driverPhone, driverRating, plateNumber, vehicleType,
}: Props) {
  const { isLoaded } = useGoogleMaps();
  const firestore = useFirestore();
  const mapRef = useRef<google.maps.Map | null>(null);
  const driverMarkerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const [driverLoc, setDriverLoc] = useState<DriverLocation | null>(null);
  const [eta, setEta] = useState<string>('Calculating…');

  // Subscribe to driver location
  useEffect(() => {
    if (!firestore || !driverUid) return;
    const unsubscribe = onSnapshot(doc(firestore, 'driver_locations', driverUid), snap => {
      if (snap.exists()) setDriverLoc(snap.data() as DriverLocation);
    });
    return () => unsubscribe();
  }, [firestore, driverUid]);

  // Update marker position when driver moves
  useEffect(() => {
    if (!isLoaded || !mapRef.current || !driverLoc?.lat || !driverLoc?.lng) return;
    const pos = { lat: driverLoc.lat, lng: driverLoc.lng };

    if (!driverMarkerRef.current && window.google?.maps?.marker?.AdvancedMarkerElement) {
      const el = document.createElement('div');
      el.innerHTML = `<img src="${driverMarkerSvg(driverLoc.heading)}" width="40" height="40"/>`;
      driverMarkerRef.current = new window.google.maps.marker.AdvancedMarkerElement({
        map: mapRef.current, position: pos, content: el, title: driverName || 'Driver',
      });
    } else if (driverMarkerRef.current) {
      driverMarkerRef.current.position = pos;
      (driverMarkerRef.current.content as HTMLElement).innerHTML =
        `<img src="${driverMarkerSvg(driverLoc.heading)}" width="40" height="40"/>`;
    }

    // Draw/update route polyline
    if (window.google?.maps) {
      const directionsService = new window.google.maps.DirectionsService();
      const waypoints = pickupLat && pickupLng ? [{
        location: new window.google.maps.LatLng(pickupLat, pickupLng),
        stopover: true,
      }] : [];

      const destination = dropoffLat && dropoffLng
        ? { lat: dropoffLat, lng: dropoffLng }
        : { lat: pickupLat, lng: pickupLng };

      directionsService.route({
        origin: pos,
        destination,
        waypoints,
        travelMode: window.google.maps.TravelMode.DRIVING,
      }, (result, status) => {
        if (status === 'OK' && result) {
          if (polylineRef.current) polylineRef.current.setMap(null);
          const path = result.routes[0].overview_path;
          polylineRef.current = new window.google.maps.Polyline({
            path, strokeColor: '#3b82f6', strokeWeight: 4, strokeOpacity: 0.8,
            map: mapRef.current!,
          });
          const leg = result.routes[0].legs[0];
          if (leg?.duration?.text) setEta(leg.duration.text);
        }
      });
    }
  }, [driverLoc, isLoaded, pickupLat, pickupLng, dropoffLat, dropoffLng, driverName]);

  const onMapLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    // Add pickup marker
    if (window.google?.maps?.marker?.AdvancedMarkerElement) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="background:#ef4444;color:white;padding:4px 8px;border-radius:20px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.3)">📍 Pickup</div>`;
      new window.google.maps.marker.AdvancedMarkerElement({
        map, position: { lat: pickupLat, lng: pickupLng }, content: el,
      });
    }
  }, [pickupLat, pickupLng]);

  if (!isLoaded) {
    return (
      <div className="h-full flex items-center justify-center bg-secondary/40 rounded-2xl text-muted-foreground text-sm">
        Loading map…
      </div>
    );
  }

  return (
    <div className="relative h-full rounded-2xl overflow-hidden">
      <GoogleMap
        mapContainerStyle={mapContainerStyle}
        center={driverLoc ? { lat: driverLoc.lat, lng: driverLoc.lng } : { lat: pickupLat, lng: pickupLng }}
        zoom={15}
        onLoad={onMapLoad}
        options={{
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: 'greedy',
        }}
      />

      {/* Driver info card — bottom overlay */}
      <div className="absolute bottom-3 left-3 right-3 bg-card/95 backdrop-blur rounded-2xl border border-border/50 shadow-xl p-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-500/10 shrink-0">
            <Car size={20} className="text-blue-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-sm">{driverName || driverLoc?.driverName || 'Your Driver'}</p>
            <div className="flex items-center gap-2 mt-0.5">
              {driverRating && (
                <span className="flex items-center gap-0.5 text-[10px] text-amber-500 font-bold">
                  <Star size={9} className="fill-amber-500" /> {driverRating}
                </span>
              )}
              <span className="text-[10px] text-muted-foreground">{plateNumber || driverLoc?.plateNumber || '—'}</span>
              <span className="text-[10px] text-muted-foreground capitalize">· {vehicleType || driverLoc?.vehicleType || 'car'}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1 text-blue-600 font-black text-xs">
              <Clock size={11} /> {eta}
            </div>
            {driverPhone && (
              <a
                href={`tel:${driverPhone}`}
                className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
              >
                <Phone size={10} /> Call
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
