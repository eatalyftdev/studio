/**
 * Loads app_settings from Supabase once at boot and caches in-memory.
 * Works in both server and client environments.
 */
import { supabase } from '@/lib/supabase/client';

let _cache: Record<string, any> | null = null;
let _fetchPromise: Promise<Record<string, any>> | null = null;

export async function getSettings(): Promise<Record<string, any>> {
  if (_cache) return _cache;
  if (_fetchPromise) return _fetchPromise;

  _fetchPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('key, value');
      if (error) throw error;
      _cache = Object.fromEntries((data || []).map((r: any) => [r.key, r.value]));
      return _cache!;
    } catch (e) {
      console.warn('[Supabase Settings] Failed to load app_settings:', e);
      _cache = {};
      return _cache;
    } finally {
      _fetchPromise = null;
    }
  })();

  return _fetchPromise;
}

export async function getSetting<T = any>(key: string, fallback?: T): Promise<T> {
  const s = await getSettings();
  return (s[key] ?? fallback) as T;
}

/** Force a settings cache refresh (e.g. after an admin update). */
export function invalidateSettingsCache(): void {
  _cache = null;
  _fetchPromise = null;
}
