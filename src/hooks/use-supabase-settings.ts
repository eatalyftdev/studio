'use client';

/**
 * EataLyft — useSupabaseSettings
 *
 * Reads all rows from Firestore system/app_settings once on mount,
 * exposes typed getters, and provides an updateSetting() writer.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';

export type SettingsMap = Record<string, unknown>;

export interface UseSupabaseSettingsReturn {
  settings:      SettingsMap;
  isLoading:     boolean;
  error:         string | null;
  getSetting:    <T = unknown>(key: string, defaultVal?: T) => T;
  updateSetting: (key: string, value: unknown, description?: string) => Promise<void>;
  updateMany:    (entries: Record<string, unknown>) => Promise<void>;
  refetch:       () => Promise<void>;
}

export function useSupabaseSettings(): UseSupabaseSettingsReturn {
  const [settings, setSettings]   = useState<SettingsMap>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const unsubRef                  = useRef<(() => void) | null>(null);

  const fetchAll = useCallback(async () => {
    if (!firestore) { setIsLoading(false); return; }
    setIsLoading(true);
    try {
      const snap = await getDoc(doc(firestore, 'system', 'app_settings'));
      const map: SettingsMap = snap.exists() ? (snap.data() as SettingsMap) : {};
      setSettings(map);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load settings');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();

    // Realtime listener for instant updates across tabs
    if (firestore) {
      unsubRef.current = onSnapshot(doc(firestore, 'system', 'app_settings'), (snap) => {
        const map: SettingsMap = snap.exists() ? (snap.data() as SettingsMap) : {};
        setSettings(map);
      });
    }
    return () => {
      if (unsubRef.current) unsubRef.current();
    };
  }, [fetchAll]);

  const getSetting = useCallback(
    <T = unknown>(key: string, defaultVal?: T): T =>
      key in settings ? (settings[key] as T) : (defaultVal as T),
    [settings]
  );

  const updateSetting = useCallback(
    async (key: string, value: unknown, description?: string) => {
      if (!firestore) throw new Error('Firestore not configured');
      setSettings(prev => ({ ...prev, [key]: value }));
      const row: Record<string, unknown> = { [key]: value };
      if (description) row['description_' + key] = description;
      await setDoc(doc(firestore, 'system', 'app_settings'), row, { merge: true });
      await fetchAll();
    },
    [firestore, fetchAll]
  );

  const updateMany = useCallback(
    async (entries: Record<string, unknown>) => {
      if (!firestore) throw new Error('Firestore not configured');
      setSettings(prev => ({ ...prev, ...entries }));
      await setDoc(doc(firestore, 'system', 'app_settings'), entries, { merge: true });
      await fetchAll();
    },
    [firestore, fetchAll]
  );

  return { settings, isLoading, error, getSetting, updateSetting, updateMany, refetch: fetchAll };
}
