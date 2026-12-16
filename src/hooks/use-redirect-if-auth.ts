'use client';

/**
 * @fileOverview EataLyft — useRedirectIfAuth Hook (Supabase)
 *
 * Drop into any login page to instantly bounce an already-authenticated
 * user to their role-based dashboard.
 */

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { canonicalRole } from '@/lib/auth/role-canonical';
import { setSessionFromIdToken } from '@/lib/session-client';

export interface RedirectIfAuthResult {
  isChecking: boolean;
}

export function useRedirectIfAuth(): RedirectIfAuthResult {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const didRedirect = useRef(false);

  useEffect(() => {
    if (isUserLoading || !user || didRedirect.current) return;
    didRedirect.current = true;

    const apex   = process.env.NEXT_PUBLIC_APEX_DOMAIN;
    const isProd = Boolean(apex);
    const subUrl = (sub: string, path: string) =>
      isProd ? `https://${sub}.${apex}${path}` : path;

    const go = (dest: string) => {
      if (isProd && dest.startsWith('https://')) window.location.replace(dest);
      else router.replace(dest);
    };

    const redirect = async () => {
      try {
        const token = await user.getIdToken();
        await setSessionFromIdToken(token);
      } catch {}

      // Resolve the canonical role from the Firebase-backed session endpoint.
      let role = user.role ?? '';
      if (!role) {
        try {
          const response = await fetch('/api/auth/me', { cache: 'no-store' });
          if (response.ok) {
            const payload = await response.json();
            role = payload?.user?.role ?? '';
          }
        } catch {}
      }

      switch (canonicalRole(role)) {
        case 'admin':
        case 'superadmin':     go(subUrl('admin',    '/dashboard')); break;
        case 'dispatch':
        case 'dispatcher':     go(subUrl('dispatch', '/dashboard')); break;
        case 'vendor':         go(subUrl('vendor',   '/dashboard')); break;
        case 'accountant':     go(subUrl('ledger',   '/dashboard')); break;
        case 'agency_manager':
        case 'sub_agent':
        case 'agency':         go(subUrl('agency',   '/dashboard')); break;
        case 'creator':
        case 'influencer':     go(subUrl('creators', '/dashboard')); break;
        case 'driver':         go('/driver/dashboard'); break;
        case 'agent':          go('/agent/dashboard'); break;
        case 'handyman':       go('/handyman/dashboard'); break;
        case 'nanny':          go('/nanny/dashboard'); break;
        case 'hotel_manager':  go('/hotel/dashboard'); break;
        default:               go('/user/dashboard'); break;
      }
    };

    redirect();
  }, [user, isUserLoading, router]);

  return { isChecking: isUserLoading || Boolean(user) };
}
