/**
 * Eatalyft Redis — Feature Flags
 *
 * Toggle Redis on per service. Defaults follow the spec's safe-rollout order:
 * sessions + rateLimiting are ON by default; verticals and infrastructure
 * features that change runtime behaviour are OFF until validated.
 *
 * Override via env: REDIS_FLAG_<NAME>=true|false
 *   e.g. REDIS_FLAG_FOODDELIVERY=true
 */

export type RedisFlagName =
  | "sessions"
  | "rateLimiting"
  | "rideHailing"
  | "logistics"
  | "foodDelivery"
  | "groceryPharmacy"
  | "busTravel"
  | "hotelBooking"
  | "flightBooking"
  | "homeServices"
  | "nannyChildcare"
  | "rentalServices"
  | "geoIndex"
  | "pubsub"
  | "jobQueues";

const DEFAULTS: Record<RedisFlagName, boolean> = {
  sessions: true,
  rateLimiting: true,
  rideHailing: false,
  logistics: false,
  foodDelivery: false,
  groceryPharmacy: false,
  busTravel: false,
  hotelBooking: false,
  flightBooking: false,
  homeServices: false,
  nannyChildcare: false,
  rentalServices: false,
  geoIndex: false,
  pubsub: false,
  jobQueues: false,
};

function envFor(name: RedisFlagName): string {
  return `REDIS_FLAG_${name.toUpperCase()}`;
}

function readEnvFlag(name: RedisFlagName): boolean | undefined {
  const v = process.env[envFor(name)];
  if (v === undefined) return undefined;
  return v === "true" || v === "1";
}

export const REDIS_FLAGS: Record<RedisFlagName, boolean> = (Object.keys(DEFAULTS) as RedisFlagName[])
  .reduce((acc, name) => {
    const override = readEnvFlag(name);
    acc[name] = override !== undefined ? override : DEFAULTS[name];
    return acc;
  }, {} as Record<RedisFlagName, boolean>);

export function isFlagEnabled(name: RedisFlagName): boolean {
  return REDIS_FLAGS[name] === true;
}
