'use client';

/**
 * @fileOverview LogoutSyncListener
 *
 * Mounts once at the root layout level. Handles two separate logout signals:
 *
 * 1. BroadcastChannel — fired by `performLogout()` when the user explicitly
 *    logs out on THIS device. Replicates the logout to all other open tabs.
 *
 * 2. 'eatalyft:signed-out' DOM event — fired by the Supabase client's global
 *    `onAuthStateChange` listener whenever GoTrue broadcasts a SIGNED_OUT event.
 *    This catches the cross-device case: another device logs out, GoTrue
 *    terminates the shared session, and this listener detects the 403 /
 *    session_not_found on THIS device before it can fire blind API requests.
 *
 * Flow when a second device logs out:
 *   GoTrue invalidates session
 *   → Supabase Realtime broadcasts SIGNED_OUT to all clients
 *   → client.ts onAuthStateChange fires, clears local auth keys,
 *     dispatches 'eatalyft:signed-out'
 *   → This listener redirects to login + broadcasts to remaining open tabs
 */

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  SESSION_CHANNEL,
  clearClientSession,
  broadcastLogout,
  deriveLoginPath,
} from '@/lib/logout';

const PUBLIC_PREFIXES = [
  '/user/login', '/driver/login', '/agent/login', '/vendor/login',
  '/admin/login', '/agency/login', '/creator/login', '/dispatch/login',
  '/ledger/login', '/hotel/login', '/handyman/login', '/nanny/login',
  '/station/login', '/realtor/login', '/auth/',
  // Public discovery pages — unauthenticated browsing is allowed
  '/bus', '/trips',
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some(p => pathname.startsWith(p));
}

export default function LogoutSyncListener() {
  const router   = useRouter();
  const pathname = usePathname();

  // ── BroadcastChannel — cross-tab sync from explicit logout ─────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('BroadcastChannel' in window)) return;

    const channel = new BroadcastChannel(SESSION_CHANNEL);

    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type !== 'LOGOUT') return;

      const loginPath: string = event.data.loginPath || '/user/login';

      clearClientSession();
      window.history.replaceState(null, '', loginPath);
      window.location.replace(loginPath);
    };

    return () => { channel.close(); };
  }, []);

  // ── DOM event — cross-device sync via Supabase onAuthStateChange ────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleSignedOut = () => {
      // Skip if already on a public/login page — no redirect needed
      if (isPublicPath(pathname)) return;

      const loginPath = deriveLoginPath(pathname);

      // Wipe remaining Firebase/app session keys
      clearClientSession();

      // Broadcast to any other open tabs on THIS device
      broadcastLogout(loginPath);

      // Navigate to the correct login page
      router.replace(loginPath);
    };

    window.addEventListener('eatalyft:signed-out', handleSignedOut);
    return () => {
      window.removeEventListener('eatalyft:signed-out', handleSignedOut);
    };
  }, [pathname, router]);

  return null;
}
