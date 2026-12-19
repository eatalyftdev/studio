/**
 * Loads app_settings from Firestore once at boot and caches in-memory.
 * Works in both server and client environments.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';

let _cache: Record<string, any> | null = null;
let _fetchPromise: Promise<Record<string, any>> | null = null;

export async function getSettings(): Promise<Record<string, any>> {
  if (_cache) return _cache;
  if (_fetchPromise) return _fetchPromise;

  _fetchPromise = (async () => {
    try {
      const db = getAdminFirestore();
      if (!db) {
        _cache = {};
        return _cache;
      }
      const snap = await db.collection('system').doc('app_settings').get();
      if (!snap.exists) {
        _cache = {};
        return _cache;
      }
      _cache = snap.data() ?? {};
      return _cache;
    } catch (e) {
      console.warn('[Settings] Failed to load app_settings:', e);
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
