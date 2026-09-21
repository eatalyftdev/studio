'use client';

/**
 * useNotifyCenter — in-app notification center data (Phase 1).
 *
 * Sources, in order: Supabase broadcast (private `notify:{uid}` topic) for
 * instant updates → 15s polling fallback when realtime drops → `storage`
 * event so "mark read on one tab/device clears the others" after next poll.
 * Auth: session cookie (same-origin fetch); uid resolved server-side from it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface CenterItem {
  id: string;
  event: string;
  title: string;
  body: string;
  deepLink: string;
  priority: string;
  category: string;
  readAt: string | null;
  createdAt?: string;
}

export function useNotifyCenter(pollMs = 15000) {
  const [items, setItems] = useState<CenterItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications?limit=20', { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = await res.json();
      setItems((json.items ?? []) as CenterItem[]);
      setUnread(Number(json.unread ?? 0));
    } catch { /* offline — keep stale list */ }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      setItems((prev) => prev.map((i) => ({ ...i, readAt: new Date().toISOString() })));
      setUnread(0);
      try {
        localStorage.setItem('eatalyft_notify_read', String(Date.now()));
      } catch { /* noop */ }
    } catch { /* noop */ }
  }, []);

  useEffect(() => {
    refresh();
    timer.current = setInterval(refresh, pollMs);

    // Supabase broadcast (private topic; RLS enforced server-side on join).
    let channel: { unsubscribe: () => void } | null = null;
    (async () => {
      try {
        const { supabase } = await import('@/lib/supabase/client');
        // Topic needs our uid — ask the server (never trust client claims).
        const me = await fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const uid = me?.uid as string | undefined;
        if (!uid || !supabase) return;
        channel = supabase
          .channel(`notify:${uid}`, { config: { private: true } })
          .on('broadcast', { event: 'notification' }, () => refresh())
          .subscribe((status: string) => setConnected(status === 'SUBSCRIBED')) as unknown as { unsubscribe: () => void };
      } catch {
        setConnected(false);
      }
    })();

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'eatalyft_notify_read') refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      if (timer.current) clearInterval(timer.current);
      window.removeEventListener('storage', onStorage);
      try {
        channel?.unsubscribe();
      } catch { /* noop */ }
    };
  }, [refresh, pollMs]);

  return { items, unread, connected, refresh, markAllRead };
}
