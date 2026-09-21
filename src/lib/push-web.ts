'use client';

/**
 * Web Push subscription lifecycle (Phase 2, client).
 *
 * NEVER prompts: subscribe() is a no-op unless permission is already
 * 'granted' (PromptManager in Phase 5 owns all permission UX). Called
 * after login; revoked on logout via the stored token list.
 */

const STORE_KEY = 'eatalyft_push_tokens';

function remember(subscriptionJson: string): void {
  try {
    const list = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as string[];
    if (!list.includes(subscriptionJson)) {
      localStorage.setItem(STORE_KEY, JSON.stringify([...list, subscriptionJson].slice(-10)));
    }
  } catch { /* noop */ }
}

/** Full subscription JSON strings (identical bytes revoke server-side by hash). */
export function storedPushSubscriptions(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** Subscribe + register with the server. No-op unless permission granted. Returns endpoint or null. */
export async function ensureWebpushSubscription(): Promise<string | null> {
  try {
    if (typeof window === 'undefined') return null;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    if (Notification.permission !== 'granted') return null; // never prompt here
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) return null;

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const raw = Uint8Array.from(atob(vapidKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw.buffer as ArrayBuffer });
    }
    const subJson = JSON.stringify(sub.toJSON());
    const res = await fetch('/api/notifications/tokens', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform: 'web', kind: 'webpush', token: subJson, app: 'pwa' }),
    });
    if (res.ok) remember(subJson);
    return res.ok ? sub.endpoint : null;
  } catch {
    return null;
  }
}

/** Revoke all locally-known subscriptions (logout path). Best-effort. */
export async function revokeWebpushSubscriptions(): Promise<void> {
  try {
    // Stored JSON revokes server-side by hash (identical bytes registered).
    for (const subJson of storedPushSubscriptions()) {
      await fetch('/api/notifications/tokens', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: subJson }),
      }).catch(() => {});
    }
    // Plus whatever the browser currently holds (covers pre-store subscriptions).
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/notifications/tokens', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: JSON.stringify(sub.toJSON()) }),
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    }
    localStorage.removeItem(STORE_KEY);
    try {
      const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
      await nav.clearAppBadge?.();
    } catch { /* noop */ }
  } catch { /* noop */ }
}
