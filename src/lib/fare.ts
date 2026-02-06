/**
 * Fare calculation utilities to be used by client and server.
 *
 * - getHaversineDistanceMeters: returns meters between two coords.
 * - calculateRideFare: returns fare (integer cents).
 *
 * Keep logic here so both client and server compute the exact same estimate.
 */

export function getHaversineDistanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371e3; // metres
  const φ1 = toRad(a.latitude);
  const φ2 = toRad(b.latitude);
  const Δφ = toRad(b.latitude - a.latitude);
  const Δλ = toRad(b.longitude - a.longitude);

  const sinΔφ2 = Math.sin(Δφ / 2) ** 2;
  const sinΔλ2 = Math.sin(Δλ / 2) ** 2;
  const aVal = sinΔφ2 + Math.cos(φ1) * Math.cos(φ2) * sinΔλ2;
  const c = 2 * Math.atan2(Math.sqrt(aVal), Math.sqrt(1 - aVal));
  return R * c;
}

export interface RideTierConfig {
    id: string;
    name: string;
    baseFare: number;
    baseKm: number;
    perKmCost: number;
    perMinCost: number;
    minFare: number;
}

export function calculateRideFare({
  distanceMeters,
  durationMinutes,
  config,
  options,
}: {
  distanceMeters: number;
  durationMinutes: number;
  config?: RideTierConfig;
  options?: {
    surge?: number;
  };
}): number {
  const cfg = config || {
    baseFare: 1000, 
    baseKm: 3,
    perKmCost: 200, 
    perMinCost: 15,
    minFare: 600,
  };

  const surge = options?.surge || 1.0;

  const distanceKm = Math.max(0, distanceMeters / 1000);
  const extraKm = Math.max(0, distanceKm - cfg.baseKm);
  const distanceCost = extraKm * cfg.perKmCost;
  const timeCost = durationMinutes * cfg.perMinCost;
  let fare = cfg.baseFare + distanceCost + timeCost;
  fare = Math.max(fare, cfg.minFare);
  fare = Math.round(fare * surge);
  return Math.max(0, Math.round(fare));
}
