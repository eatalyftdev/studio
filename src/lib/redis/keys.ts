/**
 * Eatalyft Redis — Key Naming Convention
 *
 *   eatalyft:{env}:{vertical}:{entity}:{id}:{field?}
 *
 * The prefix is auto-derived from REDIS_KEY_PREFIX (e.g. "eatalyft:prod:")
 * so callers should NEVER include the prefix manually. Use `buildKey(...)`
 * for everything that lands in Redis.
 */

const RAW_PREFIX =
  process.env.REDIS_KEY_PREFIX ??
  (process.env.NODE_ENV === "production"
    ? "eatalyft:prod:"
    : "eatalyft:dev:");

export const KEY_PREFIX = RAW_PREFIX.endsWith(":") ? RAW_PREFIX : RAW_PREFIX + ":";

export function buildKey(...segments: Array<string | number>): string {
  if (segments.length === 0) {
    throw new Error("buildKey requires at least one segment");
  }
  const cleaned = segments
    .map((s) => String(s).trim())
    .filter((s) => s.length > 0)
    .map((s) => s.replace(/\s+/g, "_"));
  return KEY_PREFIX + cleaned.join(":");
}

/** Strip the prefix from a fully-qualified key (useful for logs/metrics). */
export function stripPrefix(key: string): string {
  return key.startsWith(KEY_PREFIX) ? key.slice(KEY_PREFIX.length) : key;
}

/** Vertical name constants — keep all callers consistent. */
export const VERTICALS = {
  rides: "rides",
  logistics: "logistics",
  food: "food",
  grocery: "grocery",
  pharmacy: "pharmacy",
  bus: "bus",
  hotel: "hotel",
  flights: "flights",
  homeservices: "homeservices",
  nanny: "nanny",
  rentals: "rentals",
} as const;

export type Vertical = keyof typeof VERTICALS;
