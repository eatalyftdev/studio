'use client';

/**
 * EataLyft — useSupabaseSettings
 *
 * Reads all rows from public.app_settings once on mount,
 * exposes typed getters, and provides an updateSetting() writer
 * that upserts to Supabase with optimistic local state.
 *
 * Subscribes to Supabase Realtime so any admin on another tab
 * that saves a setting is reflected here instantly.
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { getSupabaseClient } from '@/lib/supabase-client';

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
  const channelRef                = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null>(null);

  const sb = getSupabaseClient();

  const fetchAll = useCallback(async () => {
    if (!sb) { setIsLoading(false); return; }
    setIsLoading(true);
    try {
      const { data, error: err } = await sb
        .from('app_settings')
        .select('key, value')
        .order('key');

      if (err) throw err;

      const map: SettingsMap = {};
      for (const row of data ?? []) {
        map[row.key] = row.value;
      }
      setSettings(map);
      setError(null);
    } catch (e: any) {
      setError(e.message || 'Failed to load settings');
    } finally {
      setIsLoading(false);
    }
  }, [sb]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    if (!sb) return;

    channelRef.current = sb
      .channel('app_settings_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            setSettings(prev => {
              const next = { ...prev };
              delete next[(payload.old as any).key];
              return next;
            });
          } else {
            const row = payload.new as { key: string; value: unknown };
            setSettings(prev => ({ ...prev, [row.key]: row.value }));
          }
        }
      )
      .subscribe();

    return () => {
      if (channelRef.current) sb.removeChannel(channelRef.current);
    };
  }, [sb]);

  const getSetting = useCallback(
    <T = unknown>(key: string, defaultVal?: T): T =>
      key in settings ? (settings[key] as T) : (defaultVal as T),
    [settings]
  );

  const updateSetting = useCallback(
    async (key: string, value: unknown, description?: string) => {
      if (!sb) throw new Error('Supabase not configured');
      setSettings(prev => ({ ...prev, [key]: value }));
      const row: Record<string, unknown> = { key, value };
      if (description) row.description = description;
      const { error: err } = await sb
        .from('app_settings')
        .upsert(row, { onConflict: 'key' });
      if (err) { await fetchAll(); throw new Error(err.message); }
    },
    [sb, fetchAll]
  );

  const updateMany = useCallback(
    async (entries: Record<string, unknown>) => {
      if (!sb) throw new Error('Supabase not configured');
      setSettings(prev => ({ ...prev, ...entries }));
      const rows = Object.entries(entries).map(([key, value]) => ({ key, value }));
      const { error: err } = await sb
        .from('app_settings')
        .upsert(rows, { onConflict: 'key' });
      if (err) { await fetchAll(); throw new Error(err.message); }
    },
    [sb, fetchAll]
  );

  return { settings, isLoading, error, getSetting, updateSetting, updateMany, refetch: fetchAll };
}
