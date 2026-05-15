'use client';

/**
 * EataLyft — useSupabaseSettings
 * Reads all rows from public.app_settings via the internal /api/settings route.
 * No longer uses Supabase directly — data is served from Replit PostgreSQL.
 */

import { useEffect, useState, useCallback } from 'react';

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

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load settings');
      setSettings(json.settings ?? {});
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load settings');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const getSetting = useCallback(
    <T = unknown>(key: string, defaultVal?: T): T =>
      key in settings ? (settings[key] as T) : (defaultVal as T),
    [settings]
  );

  const updateSetting = useCallback(
    async (key: string, value: unknown, description?: string) => {
      setSettings(prev => ({ ...prev, [key]: value }));
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value, description }),
      });
      if (!res.ok) {
        await fetchAll();
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to update setting');
      }
    },
    [fetchAll]
  );

  const updateMany = useCallback(
    async (entries: Record<string, unknown>) => {
      setSettings(prev => ({ ...prev, ...entries }));
      for (const [key, value] of Object.entries(entries)) {
        const res = await fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value }),
        });
        if (!res.ok) {
          await fetchAll();
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to update settings');
        }
      }
    },
    [fetchAll]
  );

  return { settings, isLoading, error, getSetting, updateSetting, updateMany, refetch: fetchAll };
}
