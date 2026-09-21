'use client';

/**
 * NewOrderAlertHost — instant new-order popups for the dispatch panel (Phase 3).
 *
 * Polls GET /api/dispatch/alerts (15s) for unacknowledged urgent order alerts:
 * pop-up card (order id, items, zone, amount, live timer) with Accept / Assign /
 * View, urgent sound loop until acknowledged (max duration + visual pulse),
 * document title flash + tab badge, background coverage via SW push.
 * Render once inside the dispatch dashboard.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlarmClock, Check, Eye, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  flashTitle,
  loadDispatchSound,
  startUrgentLoop,
  stopUrgentLoop,
  unlockDispatchAudio,
} from '@/lib/dispatch-sound';

interface AlertItem {
  id: string;
  title: string;
  body: string;
  deepLink: string;
  data?: Record<string, string>;
  createdAt?: { toMillis?: () => number } | string;
}

function ageSec(a: AlertItem): number {
  const c = a.createdAt;
  const ms = typeof c === 'string' ? Date.parse(c) : (c?.toMillis?.() ?? Date.now());
  return Math.max(0, Math.floor((Date.now() - (Number.isFinite(ms) ? ms : Date.now())) / 1000));
}

function fmtAge(s: number): string {
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}

export function NewOrderAlertHost({ pollMs = 15000 }: { pollMs?: number }) {
  const router = useRouter();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return loadDispatchSound().unlocked;
    } catch {
      return false;
    }
  });
  const stopLoop = useRef<(() => void) | null>(null);
  const stopFlash = useRef<(() => void) | null>(null);
  const [, tick] = useState(0);

  const ack = useCallback(async (id: string) => {
    try {
      await fetch('/api/dispatch/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId: id }),
      });
    } catch { /* offline — poll will retry */ }
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/dispatch/alerts', { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = await res.json();
      setAlerts(((json.alerts ?? []) as AlertItem[]).slice(0, 3)); // max 3 stacked cards
    } catch { /* offline — keep stale */ }
  }, []);

  // Poll + 1s timer re-render for the live countdown.
  useEffect(() => {
    refresh();
    const p = setInterval(refresh, pollMs);
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => {
      clearInterval(p);
      clearInterval(t);
    };
  }, [refresh, pollMs]);

  // Sound loop + title flash while unacked alerts exist.
  useEffect(() => {
    if (alerts.length > 0) {
      if (!stopLoop.current) stopLoop.current = startUrgentLoop();
      if (!stopFlash.current) stopFlash.current = flashTitle(alerts.length);
    } else {
      stopLoop.current?.();
      stopLoop.current = null;
      stopFlash.current?.();
      stopFlash.current = null;
      stopUrgentLoop();
    }
    return () => {
      stopLoop.current?.();
      stopFlash.current?.();
    };
  }, [alerts.length]);

  if (alerts.length === 0 && soundOn) return null;

  return (
    <div aria-live="assertive" className="pointer-events-none fixed inset-x-0 top-4 z-[90] flex flex-col items-center gap-3 px-4">
      {!soundOn && alerts.length === 0 && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 shadow-xl backdrop-blur-md">
          <AlarmClock className="size-5 text-amber-500" aria-hidden="true" />
          <p className="text-sm font-semibold">Enable sound alerts to hear new orders.</p>
          <Button
            size="sm"
            onClick={() => {
              if (unlockDispatchAudio()) setSoundOn(true);
            }}
          >
            Enable sound
          </Button>
        </div>
      )}
      {alerts.map((a) => (
        <div
          key={a.id}
          role="alertdialog"
          aria-label={`New order: ${a.title}`}
          className="pointer-events-auto w-full max-w-md animate-pulse rounded-2xl border-2 border-red-500 bg-background p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.25em] text-red-500">🚨 New order · {fmtAge(ageSec(a))}</p>
              <h3 className="mt-1 truncate text-base font-black">{a.title}</h3>
              <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{a.body}</p>
            </div>
            <button
              type="button"
              aria-label="Dismiss (acknowledge)"
              onClick={() => ack(a.id)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Button
              size="sm"
              onClick={() => {
                void ack(a.id);
                router.push(`/dispatch/orders?highlight=${encodeURIComponent(a.data?.entityId ?? '')}`);
              }}
            >
              <Check className="mr-1 size-4" aria-hidden="true" /> Accept
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void ack(a.id);
                router.push(`/dispatch/orders?highlight=${encodeURIComponent(a.data?.entityId ?? '')}&assign=1`);
              }}
            >
              <UserPlus className="mr-1 size-4" aria-hidden="true" /> Assign
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void ack(a.id);
                router.push(a.deepLink || '/dispatch/orders');
              }}
            >
              <Eye className="mr-1 size-4" aria-hidden="true" /> View
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default NewOrderAlertHost;
