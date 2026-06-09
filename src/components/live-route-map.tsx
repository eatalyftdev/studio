'use client';

/**
 * @fileOverview <LiveRouteMap />
 *
 * Reusable Google-Maps view for the customer-facing tracking pages
 * (`/parcel/[parcelId]`, `/track/[parcelId]`, `/ride/[rideId]`).
 *
 * Two route-rendering paths:
 *   1. Fast path (default) — decode the encoded `routePolyline` that was
 *      persisted at booking time via `google.maps.geometry.encoding.decodePath`.
 *      No extra Directions API call, no billing, no flicker.
 *   2. Fallback — if no polyline is present (legacy bookings), call the
 *      Directions API once and render via <DirectionsRenderer />.
 *
 * The partner marker is fed by the WebSocket `useLivePartnerLocation` hook in
 * the parent and animates between updates. A faint trail of the last few
 * positions is rendered as a thin polyline so the user can see "where the car
 * just came from".
 *
 * IMPORTANT: the parent must load the Maps JS API with the `geometry` library
 * (and `places` if it also needs autocomplete). This is enforced via a
 * runtime guard so a missing library degrades gracefully.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, DirectionsRenderer, PolylineF } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import type { LivePosition } from '@/hooks/use-live-partner-location';

// ── Types ────────────────────────────────────────────────────────────────────
export type LatLng = { lat: number; lng: number };

export type RouteInfo = {
  /** Human-readable distance e.g. "12.4 km" */
  distance: string;
  /** Human-readable duration e.g. "23 mins" */
  duration: string;
  /** Duration in seconds (for arrival-time math) */
  durationValue: number;
};

type Props = {
  pickup: LatLng | null;
  dropoff: LatLng | null;
  /** Encoded polyline string (Google Directions encoding). */
  routePolyline?: string | null;
  /** Pre-computed distance from booking time, in meters. */
  routeDistanceMeters?: number | null;
  /** Pre-computed duration from booking time, in seconds. */
  routeDurationSeconds?: number | null;
  /** Live partner GPS position (from socket). */
  partnerPosition?: LivePosition | null;
  /** Last N partner positions for the trail. */
  partnerTrail?: LivePosition[];
  /** Color of the planned route. Defaults to brand red. */
  routeColor?: string;
  /** Color of the live partner trail. Defaults to brand blue. */
  trailColor?: string;
  /** Optional dark-map style. */
  darkStyle?: google.maps.MapTypeStyle[];
  /** Reports route distance/duration back to the parent. */
  onRouteInfo?: (info: RouteInfo) => void;
  /** Custom container style (default fills parent). */
  containerStyle?: React.CSSProperties;
};

const DEFAULT_CENTER: LatLng = { lat: 4.04, lng: 9.7 }; // Douala
const DEFAULT_CONTAINER_STYLE: React.CSSProperties = { width: '100%', height: '100%' };

// ── Helpers ──────────────────────────────────────────────────────────────────
function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

// ── Component ────────────────────────────────────────────────────────────────
export function LiveRouteMap({
  pickup,
  dropoff,
  routePolyline,
  routeDistanceMeters,
  routeDurationSeconds,
  partnerPosition,
  partnerTrail,
  routeColor   = '#f20d0d',
  trailColor   = '#0ea5e9',
  darkStyle,
  onRouteInfo,
  containerStyle,
}: Props) {
  const mapRef = useRef<google.maps.Map | null>(null);
  const hasFitRef = useRef(false);

  // Decoded route path (from the stored polyline)
  const [routePath, setRoutePath] = useState<LatLng[] | null>(null);

  // Fallback DirectionsService result if polyline is missing
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);

  // ── 1. Fast path — decode stored polyline ─────────────────────────────────
  useEffect(() => {
    if (!routePolyline || typeof window === 'undefined' || !window.google?.maps?.geometry?.encoding) {
      setRoutePath(null);
      return;
    }
    try {
      const path = google.maps.geometry.encoding.decodePath(routePolyline);
      setRoutePath(path.map(p => ({ lat: p.lat(), lng: p.lng() })));
    } catch {
      setRoutePath(null);
    }
  }, [routePolyline]);

  // ── 2. Fallback — call DirectionsService if no polyline ───────────────────
  useEffect(() => {
    if (routePath || !pickup || !dropoff || typeof window === 'undefined' || !window.google) return;
    if (routePolyline) return; // Polyline present but decode failed — don't double-bill the API.
    const svc = new google.maps.DirectionsService();
    svc.route(
      {
        origin: pickup,
        destination: dropoff,
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (res, status) => {
        if (status === 'OK' && res) setDirections(res);
      },
    );
  }, [routePath, routePolyline, pickup, dropoff]);

  // ── 3. Report route info up to parent (distance + duration + ETA seconds) ─
  useEffect(() => {
    if (!onRouteInfo) return;
    if (routeDistanceMeters && routeDurationSeconds) {
      onRouteInfo({
        distance:      formatDistance(routeDistanceMeters),
        duration:      formatDuration(routeDurationSeconds),
        durationValue: routeDurationSeconds,
      });
    } else if (directions) {
      const leg = directions.routes[0]?.legs[0];
      if (leg) {
        onRouteInfo({
          distance:      leg.distance?.text || '',
          duration:      leg.duration?.text || '',
          durationValue: leg.duration?.value || 0,
        });
      }
    }
  }, [routeDistanceMeters, routeDurationSeconds, directions, onRouteInfo]);

  // ── 4. Fit bounds once we have a route + endpoints ────────────────────────
  useEffect(() => {
    if (!mapRef.current || hasFitRef.current) return;
    if (!pickup || !dropoff) return;
    const bounds = new google.maps.LatLngBounds();
    bounds.extend(pickup);
    bounds.extend(dropoff);
    if (partnerPosition) bounds.extend({ lat: partnerPosition.lat, lng: partnerPosition.lng });
    if (routePath) routePath.forEach(p => bounds.extend(p));
    mapRef.current.fitBounds(bounds, 80);
    hasFitRef.current = true;
  }, [routePath, pickup, dropoff, partnerPosition]);

  // Re-pan to keep the partner in view when they move significantly
  useEffect(() => {
    if (!mapRef.current || !partnerPosition || !pickup || !dropoff) return;
    const inBounds = mapRef.current.getBounds()?.contains({ lat: partnerPosition.lat, lng: partnerPosition.lng });
    if (!inBounds) {
      mapRef.current.panTo({ lat: partnerPosition.lat, lng: partnerPosition.lng });
    }
  }, [partnerPosition, pickup, dropoff]);

  // Map options
  const mapOptions = useMemo<google.maps.MapOptions>(
    () => ({
      disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
      zoomControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
      styles: darkStyle,
    }),
    [darkStyle],
  );

  // ── Live partner ETA hint (pure haversine — quick, no API call) ──────────
  const remainingHintKm = useMemo(() => {
    if (!partnerPosition || !dropoff) return null;
    return haversineKm({ lat: partnerPosition.lat, lng: partnerPosition.lng }, dropoff);
  }, [partnerPosition, dropoff]);

  return (
    <GoogleMap
      onLoad={m => { mapRef.current = m; }}
      mapContainerStyle={containerStyle ?? DEFAULT_CONTAINER_STYLE}
      center={pickup ?? DEFAULT_CENTER}
      zoom={14}
      options={mapOptions}
    >
      {/* ── Planned route ── */}
      {routePath && routePath.length > 1 && (
        <PolylineF
          path={routePath}
          options={{
            strokeColor:   routeColor,
            strokeWeight:  5,
            strokeOpacity: 0.85,
            geodesic:      true,
            zIndex:        1,
          }}
        />
      )}
      {!routePath && directions && (
        <DirectionsRenderer
          directions={directions}
          options={{
            suppressMarkers: true,
            polylineOptions: { strokeColor: routeColor, strokeWeight: 5, strokeOpacity: 0.85 },
          }}
        />
      )}

      {/* ── Partner trail ── */}
      {partnerTrail && partnerTrail.length > 1 && (
        <PolylineF
          path={partnerTrail.map(p => ({ lat: p.lat, lng: p.lng }))}
          options={{
            strokeColor:   trailColor,
            strokeWeight:  3,
            strokeOpacity: 0.6,
            geodesic:      true,
            zIndex:        2,
            icons: [{
              icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 2 },
              offset: '100%',
            }],
          }}
        />
      )}

      {/* ── Pickup pin (only when partner not yet visible) ── */}
      {pickup && !partnerPosition && (
        <AdvancedMarker
          position={pickup}
          icon={{
            url: '/home-pin.svg',
            scaledSize: new window.google.maps.Size(40, 40),
            anchor: new window.google.maps.Point(20, 40),
          }}
        />
      )}

      {/* ── Dropoff pin ── */}
      {dropoff && (
        <AdvancedMarker
          position={dropoff}
          icon={{
            url: '/location-pin.svg',
            scaledSize: new window.google.maps.Size(40, 40),
            anchor: new window.google.maps.Point(20, 40),
          }}
        />
      )}

      {/* ── Live partner marker ── */}
      {partnerPosition && (
        <AdvancedMarker
          position={{ lat: partnerPosition.lat, lng: partnerPosition.lng }}
          icon={{
            url: '/car-icon.svg',
            scaledSize: new window.google.maps.Size(44, 44),
            anchor: new window.google.maps.Point(22, 22),
          }}
          zIndex={3}
          title={remainingHintKm ? `~${remainingHintKm.toFixed(1)} km to drop` : undefined}
        />
      )}
    </GoogleMap>
  );
}

export default LiveRouteMap;
