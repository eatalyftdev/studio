/**
 * Eatalyft Redis — Geospatial Provider Index
 *
 * One sorted-set (Redis GEO) per active-location vertical:
 *   eatalyft:{env}:geo:rides:drivers
 *   eatalyft:{env}:geo:logistics:couriers
 *   eatalyft:{env}:geo:food:riders
 *   ...
 *
 * Provider entries auto-expire after 30s of no update — this detects offline
 * providers without requiring an explicit logout. (Implemented via a parallel
 * "presence" key per provider with EX 30; offline entries are pruned by the
 * presence-sweep.)
 */

import { getRedis } from "./client";
import { buildKey } from "./keys";

export type GeoVertical =
  | "rides"
  | "logistics"
  | "food"
  | "homeservices"
  | "nanny"
  | "rentals";

export interface NearbyProvider {
  providerId: string;
  distanceKm: number;
  lat: number;
  lng: number;
}

function indexKey(vertical: GeoVertical): string {
  return buildKey("geo", vertical, "providers");
}

function presenceKey(vertical: GeoVertical, providerId: string): string {
  return buildKey("geo", vertical, "presence", providerId);
}

export async function updateProviderLocation(
  vertical: GeoVertical,
  providerId: string,
  lat: number,
  lng: number,
  ttlSeconds = 30,
): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const pipeline = r.pipeline();
    pipeline.geoadd(indexKey(vertical), lng, lat, providerId);
    pipeline.set(presenceKey(vertical, providerId), "1", "EX", ttlSeconds);
    await pipeline.exec();
    return true;
  } catch {
    return false;
  }
}

export async function getNearbyProviders(
  vertical: GeoVertical,
  lat: number,
  lng: number,
  radiusKm: number,
  limit = 20,
): Promise<NearbyProvider[]> {
  const r = getRedis();
  if (!r) return [];
  try {
    // GEOSEARCH BYRADIUS WITHCOORD WITHDIST COUNT N ASC
    const raw = (await (r as unknown as {
      geosearch: (...args: unknown[]) => Promise<unknown>;
    }).geosearch(
      indexKey(vertical),
      "FROMLONLAT",
      lng,
      lat,
      "BYRADIUS",
      radiusKm,
      "km",
      "ASC",
      "COUNT",
      limit,
      "WITHCOORD",
      "WITHDIST",
    )) as Array<[string, string, [string, string]]>;

    if (!Array.isArray(raw)) return [];

    // Filter out providers whose presence key has expired.
    const presencePipeline = r.pipeline();
    for (const entry of raw) {
      presencePipeline.exists(presenceKey(vertical, entry[0]));
    }
    const presenceResults = (await presencePipeline.exec()) ?? [];

    const out: NearbyProvider[] = [];
    for (let i = 0; i < raw.length; i++) {
      const [providerId, distanceStr, coords] = raw[i];
      const isAlive = presenceResults[i]?.[1] === 1;
      if (!isAlive) {
        // Lazy cleanup — provider went offline.
        await r.zrem(indexKey(vertical), providerId).catch(() => undefined);
        continue;
      }
      out.push({
        providerId,
        distanceKm: Number(distanceStr),
        lng: Number(coords[0]),
        lat: Number(coords[1]),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function getProviderLocation(
  vertical: GeoVertical,
  providerId: string,
): Promise<{ lat: number; lng: number } | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const pos = await r.geopos(indexKey(vertical), providerId);
    if (!pos || !pos[0]) return null;
    const [lng, lat] = pos[0];
    return { lat: Number(lat), lng: Number(lng) };
  } catch {
    return null;
  }
}

export async function removeProvider(vertical: GeoVertical, providerId: string): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const pipeline = r.pipeline();
    pipeline.zrem(indexKey(vertical), providerId);
    pipeline.del(presenceKey(vertical, providerId));
    await pipeline.exec();
    return true;
  } catch {
    return false;
  }
}

export async function countProviders(vertical: GeoVertical): Promise<number> {
  const r = getRedis();
  if (!r) return 0;
  try {
    return await r.zcard(indexKey(vertical));
  } catch {
    return 0;
  }
}
