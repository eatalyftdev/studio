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
'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { getSupabaseClient } from '@/lib/supabase-client';

export type SettingsMap = Record<string, unknown>;

export interface UseSupabaseSettingsReturn {
  settings:      SettingsMap;
  isLoading:     boolean;
  error:         string | null;
  /** Read a setting, with an optional default if the key is missing */
  getSetting:    <T = unknown>(key: string, defaultVal?: T) => T;
  /** Upsert a single key → value (any JSON-serialisable value) */
  updateSetting: (key: string, value: unknown, description?: string) => Promise<void>;
  /** Upsert multiple key-value pairs atomically */
  updateMany:    (entries: Record<string, unknown>) => Promise<void>;
  /** Force a full refetch from Supabase */
  refetch:       () => Promise<void>;
}

export function useSupabaseSettings(): UseSupabaseSettingsReturn {
  const [settings, setSettings]   = useState<SettingsMap>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const channelRef                = useRef<ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null>(null);

  const sb = getSupabaseClient();

  // ── Fetch all settings ───────────────────────────────────────────────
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
        // Supabase returns JSONB as parsed JS already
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

  // ── Initial load ─────────────────────────────────────────────────────
  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // ── Realtime subscription ────────────────────────────────────────────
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

  // ── Typed getter ─────────────────────────────────────────────────────
  const getSetting = useCallback(
    <T = unknown>(key: string, defaultVal?: T): T => {
      return key in settings ? (settings[key] as T) : (defaultVal as T);
    },
    [settings]
  );

  // ── Single-key upsert ────────────────────────────────────────────────
  const updateSetting = useCallback(
    async (key: string, value: unknown, description?: string) => {
      if (!sb) throw new Error('Supabase not configured');

      // Optimistic update
      setSettings(prev => ({ ...prev, [key]: value }));

      const row: Record<string, unknown> = { key, value };
      if (description) row.description = description;

      const { error: err } = await sb
        .from('app_settings')
        .upsert(row, { onConflict: 'key' });

      if (err) {
        // Rollback on failure
        await fetchAll();
        throw new Error(err.message);
      }
    },
    [sb, fetchAll]
  );

  // ── Multi-key upsert ─────────────────────────────────────────────────
  const updateMany = useCallback(
    async (entries: Record<string, unknown>) => {
      if (!sb) throw new Error('Supabase not configured');

      // Optimistic update
      setSettings(prev => ({ ...prev, ...entries }));

      const rows = Object.entries(entries).map(([key, value]) => ({ key, value }));
      const { error: err } = await sb
        .from('app_settings')
        .upsert(rows, { onConflict: 'key' });

      if (err) {
        await fetchAll();
        throw new Error(err.message);
      }
    },
    [sb, fetchAll]
  );

  return {
    settings,
    isLoading,
    error,
    getSetting,
    updateSetting,
    updateMany,
    refetch: fetchAll,
  };
}
