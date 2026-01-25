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

export function calculateRideFare({
  distanceMeters,
  durationMinutes,
  options,
}: {
  distanceMeters: number;
  durationMinutes: number;
  options?: {
    baseFare?: number;
    baseKm?: number;
    perKm?: number;
    perMin?: number;
    minFare?: number;
    surge?: number;
  };
}): number {
  const cfg = {
    baseFare: 1000, // cents
    baseKm: 3, // km
    perKm: 200, // cents per km beyond base
    perMin: 15, // cents per minute
    minFare: 600, // cents
    surge: 1.0,
    ...options,
  };

  const distanceKm = Math.max(0, distanceMeters / 1000);
  const extraKm = Math.max(0, distanceKm - cfg.baseKm);
  const distanceCost = extraKm * cfg.perKm;
  const timeCost = durationMinutes * cfg.perMin;
  let fare = cfg.baseFare + distanceCost + timeCost;
  fare = Math.max(fare, cfg.minFare);
  fare = Math.round(fare * cfg.surge);
  return Math.max(0, Math.round(fare));
}
