/**
 * Location registry loaders (shared by the three public routes + admin).
 * Service-role reads (RLS is enabled-only public, but the mirror-friendly
 * service path keeps behavior identical with/without anon keys).
 */
import { supabaseAdmin } from '@/lib/supabase/admin';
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
    const { data, error } = await supabaseAdmin.from('countries').select('code, name, currency_code').eq('is_enabled', true).order('name');
    if (error) throw new Error(error.message);
    return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({ code: r.code as string, name: r.name as string, currency: r.currency_code as string }));
  });
}

export function listCities(country: string): Promise<Array<{ id: string; name: string; lat: number | null; lng: number | null }>> {
  return cached(`loc:cities:${country}`, 3600, async () => {
    const { data, error } = await supabaseAdmin.from('cities').select('id, name, lat, lng').eq('country_code', country).eq('is_enabled', true).order('name');
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{ id: string; name: string; lat: number | null; lng: number | null }>;
  });
}

export function listNeighborhoods(cityId: string): Promise<Array<{ id: string; name: string }>> {
  return cached(`loc:hoods:${cityId}`, 3600, async () => {
    const { data, error } = await supabaseAdmin.from('neighborhoods').select('id, name').eq('city_id', cityId).eq('is_enabled', true).order('name');
    if (error) throw new Error(error.message);
    return (data ?? []) as Array<{ id: string; name: string }>;
  });
}
