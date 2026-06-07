'use client';

/**
 * @fileOverview useLiveFleet — Supabase Realtime fleet tracker.
 *
 * Subscribes to the `live_locations` table via Supabase Realtime (postgres_changes).
 * Provides a live Map<userId, FleetMember> that updates in real time as drivers
 * and agents move, without polling Firestore.
 *
 * Used by:
 *  • /dispatch/radar  — god's eye map (merges with Firestore profiles)
 *  • /dispatch/dashboard — dispatcher command hub
 *  • /admin/management/dispatch — admin dispatcher panel
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type FleetRole = 'driver' | 'delivery_agent' | 'agent' | 'handyman' | 'nanny';

export interface FleetMember {
  userId:       string;
  role:         FleetRole;
  lat:          number;
  lng:          number;
  heading:      number | null;
  speedKmh:     number | null;
  isOnline:     boolean;
  isAvailable:  boolean;
  displayName:  string | null;
  photoUrl:     string | null;
  vehicleType:  string | null;
  vehicleModel: string | null;
  updatedAt:    string;
}

export interface LiveFleetState {
  /** Keyed Map for O(1) lookups by userId */
  fleet:        Map<string, FleetMember>;
  /** Array form — ready to render */
  members:      FleetMember[];
  /** Only online members */
  online:       FleetMember[];
  onlineCount:  number;
  /** Supabase Realtime channel status */
  isConnected:  boolean;
  /** Whether the initial snapshot has loaded */
  isReady:      boolean;
}

// ─── Row → FleetMember ────────────────────────────────────────────────────────

function rowToMember(row: Record<string, unknown>): FleetMember {
  return {
    userId:       String(row.user_id ?? ''),
    role:         (row.role as FleetRole) ?? 'driver',
    lat:          Number(row.latitude  ?? 0),
    lng:          Number(row.longitude ?? 0),
    heading:      row.heading   != null ? Number(row.heading)    : null,
    speedKmh:     row.speed_kmh != null ? Number(row.speed_kmh)  : null,
    isOnline:     Boolean(row.is_online   ?? true),
    isAvailable:  Boolean(row.is_available ?? true),
    displayName:  (row.display_name  as string)  ?? null,
    photoUrl:     (row.photo_url     as string)  ?? null,
    vehicleType:  (row.vehicle_type  as string)  ?? null,
    vehicleModel: (row.vehicle_model as string)  ?? null,
    updatedAt:    (row.updated_at as string) ?? (row.last_seen_at as string) ?? new Date().toISOString(),
  };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

/**
 * @param roles  Optional filter — default subscribes to all fleet roles.
 * @param staleThresholdMinutes  Members not updated within this window are excluded.
 */
export function useLiveFleet(
  roles?: FleetRole[],
  staleThresholdMinutes = 5,
): LiveFleetState {
  const [fleet, setFleet]           = useState<Map<string, FleetMember>>(new Map());
  const [isConnected, setConnected] = useState(false);
  const [isReady,     setReady]     = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const upsertMember = useCallback(
    (row: Record<string, unknown>) => {
      if (!row.user_id) return;
      const member = rowToMember(row);
      if (roles && !roles.includes(member.role)) return;

      setFleet((prev) => {
        const next = new Map(prev);
        if (!member.isOnline) {
          const existing = next.get(member.userId);
          if (existing) next.set(member.userId, { ...existing, isOnline: false });
          else next.set(member.userId, member);
        } else {
          next.set(member.userId, member);
        }
        return next;
      });
    },
    [roles],
  );

  const removeMember = useCallback((row: Record<string, unknown>) => {
    if (!row.user_id) return;
    setFleet((prev) => {
      const next = new Map(prev);
      next.delete(String(row.user_id));
      return next;
    });
  }, []);

  useEffect(() => {
    const db = supabase as any;

    // ── 1. Initial snapshot ──────────────────────────────────────────────────
    (async () => {
      try {
        const cutoff = new Date(Date.now() - staleThresholdMinutes * 60 * 1000).toISOString();
        let q = db.from('live_locations').select('*').eq('is_online', true).gte('updated_at', cutoff);
        const { data } = await q;
        if (data) {
          setFleet(() => {
            const next = new Map<string, FleetMember>();
            for (const row of data) {
              if (!row.latitude || !row.longitude) continue;
              const member = rowToMember(row);
              if (roles && !roles.includes(member.role)) continue;
              next.set(member.userId, member);
            }
            return next;
          });
        }
      } catch (err) {
        console.warn('[useLiveFleet] Initial snapshot failed:', err);
      } finally {
        setReady(true);
      }
    })();

    // ── 2. Realtime subscription ─────────────────────────────────────────────
    const channelName = roles ? `fleet-${roles.join('-')}` : 'fleet-all';

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'live_locations' },
        (payload) => upsertMember(payload.new as Record<string, unknown>),
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'live_locations' },
        (payload) => upsertMember(payload.new as Record<string, unknown>),
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'live_locations' },
        (payload) => removeMember(payload.old as Record<string, unknown>),
      )
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED');
        if (status === 'CHANNEL_ERROR') {
          console.warn('[useLiveFleet] Realtime channel error — will retry');
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const members      = Array.from(fleet.values());
  const online       = members.filter((m) => m.isOnline);

  return {
    fleet,
    members,
    online,
    onlineCount: online.length,
    isConnected,
    isReady,
  };
}
