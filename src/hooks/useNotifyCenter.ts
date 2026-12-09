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
  const failures = useRef(0);
  const authorized = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications?limit=20', { credentials: 'same-origin' });
      // 401/403 → not authenticated. Stop polling entirely; a login will
      // remount this hook and resume. Never hammer an unauthorized endpoint.
      if (res.status === 401 || res.status === 403) {
        authorized.current = false;
        setItems([]);
        setUnread(0);
        return;
      }
      if (!res.ok) {
        failures.current += 1;
        return;
      }
      const json = await res.json();
      failures.current = 0;
      setItems((json.items ?? []) as CenterItem[]);
      setUnread(Number(json.unread ?? 0));
    } catch { /* offline — keep stale list */ }
  }, []);

  const markRead = useCallback(async (id: string) => {
    const target = items.find((i) => i.id === id);
    if (!target || target.readAt) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, readAt: now } : i)));
    setUnread((prev) => Math.max(0, prev - 1));
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [id] }),
      });
      try {
        localStorage.setItem('eatalyft_notify_read', String(Date.now()));
      } catch { /* noop */ }
    } catch { /* next poll reconciles */ }
  }, [items]);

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

  // Polling with backoff + visibility gating. Rebuilt only when pollMs changes;
  // the interval closure reads mutable refs so it never needs refresh in deps.
  useEffect(() => {
    if (!authorized.current) return;

    let timeout: ReturnType<typeof setTimeout>;
    const tick = async () => {
      // Stop the loop entirely once we've learned we're unauthenticated —
      // never re-arm after a 401 (a fresh login remounts the hook and resumes).
      if (!authorized.current) return;
      // Skip while the tab is hidden — resume on focus instead of polling blind.
      // Don't re-arm here; `onVisible` restarts the loop on refocus.
      if (document.visibilityState === 'hidden') return;
      await refresh();
      if (!authorized.current) return;
      // Exponential backoff on repeated failures, capped at 2 min. A single
      // failure still re-arms at the normal cadence via the 2× base floor.
      const backoff = failures.current > 0
        ? Math.min(pollMs * 2 ** failures.current, 120_000)
        : pollMs;
      timeout = setTimeout(tick, backoff);
    };
    tick();

    // Visibility change: refresh immediately on refocus so the bell is current
    // without waiting out a (possibly long) backoff window.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && authorized.current) {
        failures.current = 0;
        clearTimeout(timeout);
        void refresh();
        timeout = setTimeout(tick, pollMs);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    // Supabase broadcast (private topic; RLS enforced server-side on join).
    let channel: { unsubscribe: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import('@/lib/supabase/client');
        // Topic needs our uid — ask the server (never trust client claims).
        const me = await fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const uid = me?.uid as string | undefined;
        if (cancelled || !uid || !supabase) return;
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
      cancelled = true;
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
      try {
        channel?.unsubscribe();
      } catch { /* noop */ }
    };
  }, [refresh, pollMs]);

  return { items, unread, connected, refresh, markRead, markAllRead };
}
