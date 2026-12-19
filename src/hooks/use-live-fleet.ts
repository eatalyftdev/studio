'use client';

/**
 * @fileOverview useLiveFleet — Firestore polling fleet tracker.
 *
 * Polls the `live_locations` collection in Firestore to provide a live
 * Map<userId, FleetMember> that updates as drivers and agents move.
 *
 * Used by:
 *  • /dispatch/radar  — god's eye map (merges with Firestore profiles)
 *  • /dispatch/dashboard — dispatcher command hub
 *  • /admin/management/dispatch — admin dispatcher panel
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';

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
  fleet:        Map<string, FleetMember>;
  members:      FleetMember[];
  online:       FleetMember[];
  onlineCount:  number;
  isConnected:  boolean;
  isReady:      boolean;
}

// ─── Row → FleetMember ────────────────────────────────────────────────────────

function rowToMember(docId: string, row: Record<string, unknown>): FleetMember {
  return {
    userId:       docId,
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

  useEffect(() => {
    if (!firestore) {
      setReady(true);
      return;
    }

    setConnected(true);

    const q = query(
      collection(firestore, 'live_locations'),
      where('is_online', '==', true),
    );

    const unsub = onSnapshot(q, (snap) => {
      const next = new Map<string, FleetMember>();
      const cutoff = Date.now() - staleThresholdMinutes * 60 * 1000;
      for (const d of snap.docs) {
        const row = d.data() as Record<string, unknown>;
        const updatedAt = row.updated_at ? new Date(row.updated_at as string).getTime() : 0;
        if (updatedAt < cutoff) continue;
        const member = rowToMember(d.id, row);
        if (roles && !roles.includes(member.role)) continue;
        next.set(member.userId, member);
      }
      setFleet(next);
      setReady(true);
    }, (err) => {
      console.warn('[useLiveFleet] Snapshot failed:', err);
      setReady(true);
    });

    return () => unsub();
  }, [roles, staleThresholdMinutes]);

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
