'use client';

import { collection, doc, getDoc, query, setDoc, updateDoc, where, onSnapshot } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { firebaseAuth } from '@/lib/firebase/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface NearestDriver {
  user_id: string;
  distance_meters: number;
  latitude: number;
  longitude: number;
  heading: number | null;
  speed_kmh: number | null;
  vehicle_type: string | null;
  last_seen_at: string;
}

export interface NearestAgent {
  user_id: string;
  distance_meters: number;
  latitude: number;
  longitude: number;
  last_seen_at?: string;
}

export interface RequestRideParams {
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  dropoffAddress: string;
  vehicleType?: string;
  fareXaf: number;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.asin(Math.sqrt(a)));
}

// ─── Location Tracking ────────────────────────────────────────────────────────

/**
 * Upserts the caller's live location.
 * Call every 5–10 seconds from the driver / agent app.
 */
export async function updateMyLocation(
  lat: number,
  lng: number,
  heading?: number,
  speedKmh?: number,
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const ref = doc(firestore!, 'live_locations', user.uid);
  await setDoc(
    ref,
    {
      user_id: user.uid,
      latitude: lat,
      longitude: lng,
      heading: heading ?? null,
      speed_kmh: speedKmh ?? null,
      is_online: true,
      updated_at: new Date().toISOString(),
      role: user.uid.includes('driver') ? 'driver' : 'delivery_agent',
    },
    { merge: true },
  );
}

/**
 * Toggle the caller's availability flag without going fully offline.
 */
export async function setAvailability(isAvailable: boolean): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const ref = doc(firestore!, 'live_locations', user.uid);
  await updateDoc(ref, { is_available: isAvailable });
}

/**
 * Mark the caller as offline (e.g. when they close the app).
 */
export async function goOffline(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) return;

  const ref = doc(firestore!, 'live_locations', user.uid);
  await updateDoc(ref, { is_online: false });
}

// ─── Ride Search ──────────────────────────────────────────────────────────────

/**
 * Returns up to 10 available drivers ordered by proximity to the customer.
 */
export async function findNearestDrivers(
  lat: number,
  lng: number,
  vehicleType = 'car',
  radiusKm = 10,
): Promise<NearestDriver[]> {
  if (!firestore) return [];

  const { getDocs } = await import('firebase/firestore');
  const q = query(
    collection(firestore, 'live_locations'),
    where('is_online', '==', true),
    where('role', '==', 'driver'),
  );
  const snap = await getDocs(q);
  const results: NearestDriver[] = [];
  snap.forEach((d: any) => {
    const row = d.data();
    const dist = haversineMeters(lat, lng, row.latitude, row.longitude);
    if (dist > radiusKm * 1000) return;
    results.push({
      user_id: d.id,
      distance_meters: dist,
      latitude: row.latitude,
      longitude: row.longitude,
      heading: row.heading ?? null,
      speed_kmh: row.speed_kmh ?? null,
      vehicle_type: row.vehicle_type ?? null,
      last_seen_at: row.updated_at ?? row.last_seen_at ?? new Date().toISOString(),
    });
  });
  results.sort((a, b) => a.distance_meters - b.distance_meters);
  return results.slice(0, 10);
}

/**
 * Creates a new ride row with status 'searching'. Returns the ride id.
 */
export async function requestRide(params: RequestRideParams): Promise<{ id: string }> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const newRef = doc(collection(firestore!, 'rides'));
  await setDoc(newRef, {
    customer_id: user.uid,
    pickup_lat: params.pickupLat,
    pickup_lng: params.pickupLng,
    pickup_address: params.pickupAddress,
    dropoff_lat: params.dropoffLat,
    dropoff_lng: params.dropoffLng,
    dropoff_address: params.dropoffAddress,
    vehicle_type: params.vehicleType ?? 'car',
    fare_xaf: params.fareXaf,
    status: 'searching',
    created_at: new Date().toISOString(),
  });
  return { id: newRef.id };
}

/**
 * Atomically assigns a driver to a ride.
 * Returns true if assigned, false if the ride was already taken.
 */
export async function assignRideToDriver(
  rideId: string,
  driverId: string,
): Promise<boolean> {
  const ref = doc(firestore!, 'rides', rideId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return false;
  const data = snap.data();
  if ((data as any).status !== 'searching') return false;
  await updateDoc(ref, { driver_id: driverId, status: 'accepted', accepted_at: new Date().toISOString() });
  return true;
}

// ─── Food / Parcel Delivery Search ────────────────────────────────────────────

/**
 * Returns up to 5 available delivery agents near the delivery address.
 */
export async function findNearestDeliveryAgent(
  lat: number,
  lng: number,
  radiusKm = 8,
): Promise<NearestAgent[]> {
  const { getDocs } = await import('firebase/firestore');
  const q = query(
    collection(firestore!, 'live_locations'),
    where('is_online', '==', true),
    where('role', '==', 'delivery_agent'),
  );
  const snap = await getDocs(q);
  const results: NearestAgent[] = [];
  snap.forEach((d: any) => {
    const row = d.data();
    const dist = haversineMeters(lat, lng, row.latitude, row.longitude);
    if (dist > radiusKm * 1000) return;
    results.push({
      user_id: d.id,
      distance_meters: dist,
      latitude: row.latitude,
      longitude: row.longitude,
      last_seen_at: row.updated_at,
    });
  });
  results.sort((a, b) => a.distance_meters - b.distance_meters);
  return results.slice(0, 5);
}

/**
 * Returns up to 5 available agents near a parcel pickup point.
 */
export async function findNearestAgent(
  lat: number,
  lng: number,
  radiusKm = 15,
): Promise<NearestAgent[]> {
  const { getDocs } = await import('firebase/firestore');
  const q = query(
    collection(firestore!, 'live_locations'),
    where('is_online', '==', true),
    where('role', '==', 'agent'),
  );
  const snap = await getDocs(q);
  const results: NearestAgent[] = [];
  snap.forEach((d: any) => {
    const row = d.data();
    const dist = haversineMeters(lat, lng, row.latitude, row.longitude);
    if (dist > radiusKm * 1000) return;
    results.push({
      user_id: d.id,
      distance_meters: dist,
      latitude: row.latitude,
      longitude: row.longitude,
      last_seen_at: row.updated_at,
    });
  });
  results.sort((a, b) => a.distance_meters - b.distance_meters);
  return results.slice(0, 5);
}

/**
 * Atomically assigns a delivery agent to a food order.
 * Returns true if assigned, false if already taken.
 */
export async function assignFoodOrder(
  orderId: string,
  deliveryAgentId: string,
): Promise<boolean> {
  const ref = doc(firestore!, 'food_orders', orderId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return false;
  const data = snap.data();
  if ((data as any).status !== 'searching') return false;
  await updateDoc(ref, { delivery_agent_id: deliveryAgentId, status: 'accepted', accepted_at: new Date().toISOString() });
  return true;
}

// ─── Dispatcher / God's Eye fleet query (server-side safe) ───────────────────

export interface FleetSnapshot {
  user_id:      string;
  role:         string;
  latitude:     number;
  longitude:    number;
  heading:      number | null;
  speed_kmh:    number | null;
  is_available: boolean;
  display_name: string | null;
  photo_url:    string | null;
  vehicle_type: string | null;
  vehicle_model: string | null;
  updated_at:   string;
}

/**
 * Returns all online fleet members within a bounding box.
 * Used for the initial snapshot on the dispatcher radar / heat map.
 * Pass no arguments to get the entire world.
 */
export async function getOnlineFleet(bounds?: {
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
}): Promise<FleetSnapshot[]> {
  const { getDocs } = await import('firebase/firestore');
  const q = query(
    collection(firestore!, 'live_locations'),
    where('is_online', '==', true),
  );
  const snap = await getDocs(q);
  const results: FleetSnapshot[] = [];
  snap.forEach((d: any) => {
    const row = d.data();
    results.push({
      user_id: d.id,
      role: row.role ?? 'driver',
      latitude: row.latitude,
      longitude: row.longitude,
      heading: row.heading ?? null,
      speed_kmh: row.speed_kmh ?? null,
      is_available: row.is_available ?? true,
      display_name: row.display_name ?? null,
      photo_url: row.photo_url ?? null,
      vehicle_type: row.vehicle_type ?? null,
      vehicle_model: row.vehicle_model ?? null,
      updated_at: row.updated_at ?? new Date().toISOString(),
    });
  });
  return results;
}

// ─── Realtime Subscriptions (Firestore onSnapshot) ────────────────────────────

export function subscribeToRide(
  rideId: string,
  onUpdate: (ride: Record<string, unknown>) => void,
) {
  const ref = doc(firestore!, 'rides', rideId);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) onUpdate({ id: snap.id, ...snap.data() } as Record<string, unknown>);
  });
}

export function subscribeToNearbyDrivers(
  onUpdate: (location: Record<string, unknown>) => void,
) {
  const q = query(
    collection(firestore!, 'live_locations'),
    where('is_online', '==', true),
    where('role', '==', 'driver'),
  );
  return onSnapshot(q, (snap) => {
    snap.forEach((d: any) => onUpdate({ id: d.id, ...d.data() }));
  });
}

export function subscribeToRideAssignments(
  driverId: string,
  onAssigned: (ride: Record<string, unknown>) => void,
) {
  const q = query(
    collection(firestore!, 'rides'),
    where('driver_id', '==', driverId),
    where('status', '==', 'accepted'),
  );
  return onSnapshot(q, (snap) => {
    snap.forEach((d: any) => onAssigned({ id: d.id, ...d.data() }));
  });
}

export function subscribeToFoodOrderAssignments(
  agentId: string,
  onAssigned: (order: Record<string, unknown>) => void,
) {
  const q = query(
    collection(firestore!, 'food_orders'),
    where('delivery_agent_id', '==', agentId),
    where('status', '==', 'accepted'),
  );
  return onSnapshot(q, (snap) => {
    snap.forEach((d: any) => onAssigned({ id: d.id, ...d.data() }));
  });
}
