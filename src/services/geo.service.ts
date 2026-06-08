'use client';

import { supabase } from '@/lib/supabase/client';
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

// Cast to `any` for tables/RPCs not yet reflected in database.types.ts.
// Remove casts once the generated types are regenerated from Supabase.
const db = supabase as any;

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
  const { error } = await db.rpc('update_my_location', {
    lat,
    lng,
    heading: heading ?? null,
    speed_kmh: speedKmh ?? null,
  });
  if (error) throw error;
}

/**
 * Toggle the caller's availability flag without going fully offline.
 */
export async function setAvailability(isAvailable: boolean): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const { error } = await db
    .from('live_locations')
    .update({ is_available: isAvailable })
    .eq('user_id', user.uid);
  if (error) throw error;
}

/**
 * Mark the caller as offline (e.g. when they close the app).
 */
export async function goOffline(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) return;

  await db
    .from('live_locations')
    .update({ is_online: false })
    .eq('user_id', user.uid);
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
  const { data, error } = await db.rpc('find_nearest_driver', {
    customer_lat:     lat,
    customer_lng:     lng,
    vehicle_type:     vehicleType,
    search_radius_km: radiusKm,
  });
  if (error) throw error;
  return (data ?? []) as NearestDriver[];
}

/**
 * Creates a new ride row with status 'searching'. Returns the ride id.
 */
export async function requestRide(params: RequestRideParams): Promise<{ id: string }> {
  const user = firebaseAuth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await db
    .from('rides')
    .insert({
      customer_id:      user.uid,
      pickup_location:  `POINT(${params.pickupLng} ${params.pickupLat})`,
      pickup_address:   params.pickupAddress,
      dropoff_location: `POINT(${params.dropoffLng} ${params.dropoffLat})`,
      dropoff_address:  params.dropoffAddress,
      vehicle_type:     params.vehicleType ?? 'car',
      fare_xaf:         params.fareXaf,
      status:           'searching',
    })
    .select('id')
    .single();
  if (error) throw error;
  return data as { id: string };
}

/**
 * Atomically assigns a driver to a ride.
 * Returns true if assigned, false if the ride was already taken.
 */
export async function assignRideToDriver(
  rideId: string,
  driverId: string,
): Promise<boolean> {
  const { data, error } = await db.rpc('assign_ride_to_driver', {
    ride_id:   rideId,
    driver_id: driverId,
  });
  if (error) throw error;
  return data as boolean;
}

// ─── Food / Parcel Delivery Search ───────────────────────────────────────────

/**
 * Returns up to 5 available delivery agents near the delivery address.
 */
export async function findNearestDeliveryAgent(
  lat: number,
  lng: number,
  radiusKm = 8,
): Promise<NearestAgent[]> {
  const { data, error } = await db.rpc('find_nearest_delivery_agent', {
    delivery_lat:     lat,
    delivery_lng:     lng,
    search_radius_km: radiusKm,
  });
  if (error) throw error;
  return (data ?? []) as NearestAgent[];
}

/**
 * Returns up to 5 available agents near a parcel pickup point.
 */
export async function findNearestAgent(
  lat: number,
  lng: number,
  radiusKm = 15,
): Promise<NearestAgent[]> {
  const { data, error } = await db.rpc('find_nearest_agent', {
    pickup_lat:       lat,
    pickup_lng:       lng,
    search_radius_km: radiusKm,
  });
  if (error) throw error;
  return (data ?? []) as NearestAgent[];
}

/**
 * Atomically assigns a delivery agent to a food order.
 * Returns true if assigned, false if already taken.
 */
export async function assignFoodOrder(
  orderId: string,
  deliveryAgentId: string,
): Promise<boolean> {
  const { data, error } = await db.rpc('assign_food_order', {
    order_id:          orderId,
    delivery_agent_id: deliveryAgentId,
  });
  if (error) throw error;
  return data as boolean;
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
  const { data, error } = await db.rpc('find_all_online_fleet', {
    bounding_lat_min: bounds?.latMin ?? -90,
    bounding_lat_max: bounds?.latMax ??  90,
    bounding_lng_min: bounds?.lngMin ?? -180,
    bounding_lng_max: bounds?.lngMax ??  180,
  });
  if (error) throw error;
  return (data ?? []) as FleetSnapshot[];
}

// ─── Realtime Subscriptions ───────────────────────────────────────────────────

/**
 * Subscribes to status changes for a specific ride (customer's tracking view).
 * Returns a channel the caller must unsubscribe from on cleanup.
 */
export function subscribeToRide(
  rideId: string,
  onUpdate: (ride: Record<string, unknown>) => void,
) {
  return supabase
    .channel(`ride:${rideId}`)
    .on(
      'postgres_changes',
      {
        event:  'UPDATE',
        schema: 'public',
        table:  'rides',
        filter: `id=eq.${rideId}`,
      },
      (payload) => onUpdate(payload.new as Record<string, unknown>),
    )
    .subscribe();
}

/**
 * Subscribes to live_locations changes for all online drivers.
 * Useful for the customer's map view showing nearby cars.
 */
export function subscribeToNearbyDrivers(
  onUpdate: (location: Record<string, unknown>) => void,
) {
  return supabase
    .channel('nearby-drivers')
    .on(
      'postgres_changes',
      {
        event:  '*',
        schema: 'public',
        table:  'live_locations',
        filter: `role=eq.driver`,
      },
      (payload) => onUpdate(payload.new as Record<string, unknown>),
    )
    .subscribe();
}

/**
 * Driver watches for new ride assignments (status flips to 'accepted').
 */
export function subscribeToRideAssignments(
  driverId: string,
  onAssigned: (ride: Record<string, unknown>) => void,
) {
  return supabase
    .channel(`driver-rides:${driverId}`)
    .on(
      'postgres_changes',
      {
        event:  'UPDATE',
        schema: 'public',
        table:  'rides',
        filter: `driver_id=eq.${driverId}`,
      },
      (payload) => {
        if ((payload.new as Record<string, unknown>).status === 'accepted') {
          onAssigned(payload.new as Record<string, unknown>);
        }
      },
    )
    .subscribe();
}

/**
 * Delivery agent watches for food order assignments.
 */
export function subscribeToFoodOrderAssignments(
  agentId: string,
  onAssigned: (order: Record<string, unknown>) => void,
) {
  return supabase
    .channel(`agent-food:${agentId}`)
    .on(
      'postgres_changes',
      {
        event:  'UPDATE',
        schema: 'public',
        table:  'food_orders',
        filter: `delivery_agent_id=eq.${agentId}`,
      },
      (payload) => onAssigned(payload.new as Record<string, unknown>),
    )
    .subscribe();
}
