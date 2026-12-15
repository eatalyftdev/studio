'use client';

/**
 * @fileOverview useLivePartnerLocation
 *
 * Previously subscribed to the EataLyft WebSocket Engine (`server/websocket.ts`,
 * retired) for live GPS broadcasts of a single partner. The socket singleton
 * now always returns null, so this hook runs in Firestore-only mode: it
 * reports `isLive: false` and consumers fall back to Firestore `onSnapshot`
 * location updates (drivers/{id}.location etc).
 *
 * Resilient design — Firestore is the source of truth.
 *  - If the socket singleton returns null (connection failed / disabled), the
 *    hook gracefully reports `isLive: false` and the consumer can fall back to
 *    Firestore `onSnapshot` location updates (drivers/{id}.location etc).
 *  - When the socket reconnects we re-join the tracking room automatically.
 *  - We keep a small in-memory trail (last `trailSize` positions) so the map
 *    can render the last few seconds of the partner's path.
 */

import { useEffect, useRef, useState } from 'react';
import { getSocket } from '@/lib/socket';

export type LivePosition = {
  lat: number;
  lng: number;
  timestamp: number;
};

export type LivePartnerLocationState = {
  position: LivePosition | null;
  trail: LivePosition[];
  /** True once we've received at least one socket broadcast in this session. */
  isLive: boolean;
  /** ms since last update, or null if no update yet. */
  ageMs: number | null;
};

export function useLivePartnerLocation(
  partnerId: string | null | undefined,
  trailSize: number = 12,
): LivePartnerLocationState {
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [trail,    setTrail]    = useState<LivePosition[]>([]);
  const [isLive,   setIsLive]   = useState(false);
  const [now,      setNow]      = useState(() => Date.now());

  const partnerIdRef = useRef<string | null | undefined>(partnerId);
  partnerIdRef.current = partnerId;

  // Keep the `ageMs` value moving so the UI can show a fading "live" indicator.
  useEffect(() => {
    if (!position) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [position]);

  useEffect(() => {
    if (!partnerId || typeof window === 'undefined') return;

    // Reset state when the partnerId changes so we don't show stale GPS.
    setPosition(null);
    setTrail([]);
    setIsLive(false);

    const socket = getSocket();
    if (!socket) return; // Firestore-only mode — graceful fallback.

    const join = () => {
      socket.emit('trackUser', { targetId: partnerId });
    };

    const onBroadcast = (payload: { userId: string; lat: number; lng: number; timestamp?: number }) => {
      if (!payload || payload.userId !== partnerIdRef.current) return;
      if (typeof payload.lat !== 'number' || typeof payload.lng !== 'number') return;

      const next: LivePosition = {
        lat: payload.lat,
        lng: payload.lng,
        timestamp: payload.timestamp ?? Date.now(),
      };
      setPosition(next);
      setIsLive(true);
      setTrail(prev => {
        // Skip duplicate consecutive points (within ~5 m)
        const last = prev[prev.length - 1];
        if (last && Math.abs(last.lat - next.lat) < 0.00005 && Math.abs(last.lng - next.lng) < 0.00005) {
          return prev;
        }
        const merged = [...prev, next];
        return merged.length > trailSize ? merged.slice(merged.length - trailSize) : merged;
      });
    };

    socket.on('location:broadcast', onBroadcast);
    socket.on('connect', join);

    if (!socket.connected) {
      try { socket.connect(); } catch { /* noop */ }
    } else {
      join();
    }

    return () => {
      try { socket.emit('untrackUser', { targetId: partnerId }); } catch { /* noop */ }
      socket.off('location:broadcast', onBroadcast);
      socket.off('connect', join);
    };
  }, [partnerId, trailSize]);

  const ageMs = position ? Math.max(0, now - position.timestamp) : null;

  return { position, trail, isLive, ageMs };
}
