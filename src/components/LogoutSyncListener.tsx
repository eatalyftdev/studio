'use client';

/**
 * @fileOverview LogoutSyncListener
 *
 * Mounts once at the root layout level.
 * Listens for LOGOUT events broadcast by `performLogout()` on the
 * `eatalyft-session` BroadcastChannel and instantly replicates the
 * logout in every other open tab — clearing session data and
 * redirecting to the appropriate login page.
 */

import { useEffect } from 'react';
import { SESSION_CHANNEL, clearClientSession } from '@/lib/logout';

export default function LogoutSyncListener() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('BroadcastChannel' in window)) return;

    const channel = new BroadcastChannel(SESSION_CHANNEL);

    channel.onmessage = (event: MessageEvent) => {
      if (event.data?.type !== 'LOGOUT') return;

      const loginPath: string = event.data.loginPath || '/login';

      // Wipe local session artefacts in this tab too
      clearClientSession();

      // Replace history + navigate so the back button is blocked
      window.history.replaceState(null, '', loginPath);
      window.location.replace(loginPath);
    };

    return () => {
      channel.close();
    };
  }, []);

  return null;
}
