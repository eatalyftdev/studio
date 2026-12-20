/**
 * Location registry loaders (shared by the three public routes + admin).
 * Firestore-backed reads for countries, cities, neighborhoods.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
import { safeGetJSON, safeSetJSON } from '@/lib/redis/helpers';

async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await safeGetJSON<T>(key);
  if (hit) return hit;
  const fresh = await load();
  await safeSetJSON(key, fresh, ttl);
  return fresh;
}

export function listCountries(): Promise<Array<{ code: string; name: string; currency: string }>> {
  return cached('loc:countries', 3600, async () => {
    const db = getAdminFirestore();
    if (!db) return [];
    const snap = await db.collection('countries').where('is_enabled', '==', true).orderBy('name').get();
    return snap.docs.map((d) => {
      const r = d.data() as Record<string, unknown>;
      return { code: String(r.code), name: String(r.name), currency: String(r.currency_code) };
    });
  });
}

export function listCities(country: string): Promise<Array<{ id: string; name: string; lat: number | null; lng: number | null }>> {
  return cached(`loc:cities:${country}`, 3600, async () => {
    const db = getAdminFirestore();
    if (!db) return [];
    const snap = await db.collection('cities')
      .where('country_code', '==', country)
      .where('is_enabled', '==', true)
      .orderBy('name')
      .get();
    return snap.docs.map((d) => {
      const r = d.data() as Record<string, unknown>;
      return { id: d.id, name: String(r.name), lat: (r.lat as number | null) ?? null, lng: (r.lng as number | null) ?? null };
    });
  });
}

export function listNeighborhoods(cityId: string): Promise<Array<{ id: string; name: string }>> {
  return cached(`loc:hoods:${cityId}`, 3600, async () => {
    const db = getAdminFirestore();
    if (!db) return [];
    const snap = await db.collection('neighborhoods')
      .where('city_id', '==', cityId)
      .where('is_enabled', '==', true)
      .orderBy('name')
      .get();
    return snap.docs.map((d) => {
      const r = d.data() as Record<string, unknown>;
      return { id: d.id, name: String(r.name) };
    });
  });
}
