'use client';

/**
 * @fileOverview EataLyft — useRedirectIfAuth Hook
 *
 * Drop into any login page to instantly bounce an already-authenticated
 * user to their role-based dashboard, preventing the login form from flashing.
 *
 * Usage:
 *   const { isChecking } = useRedirectIfAuth();
 *   if (isChecking) return <LoadingSpinner />;
 *   // render login form
 *
 * Behaviour:
 *   - While Firebase auth state is settling      → isChecking: true  (spinner)
 *   - User IS logged in at page load             → mints session, redirects, isChecking: true
 *   - User is NOT logged in                      → isChecking: false (show form)
 */

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore } from '@/firebase';
import { setSessionFromIdToken } from '@/lib/session-client';

export interface RedirectIfAuthResult {
  /** True while auth state is settling or a redirect is in flight. Show a spinner. */
  isChecking: boolean;
}

export function useRedirectIfAuth(): RedirectIfAuthResult {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const didRedirect = useRef(false);

  useEffect(() => {
    if (isUserLoading || !user || didRedirect.current) return;
    didRedirect.current = true;

    const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN;
    const isProd = Boolean(apex);

    const subUrl = (sub: string, path: string) =>
      isProd ? `https://${sub}.${apex}${path}` : path;

    const go = (dest: string) => {
      if (isProd && dest.startsWith('https://')) {
        window.location.replace(dest);
      } else {
        router.replace(dest);
      }
    };

    const redirect = async () => {
      try {
        const token = await user.getIdToken();
        await setSessionFromIdToken(token);
      } catch {}

      if (!firestore) {
        go('/user/dashboard');
        return;
      }

      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        const role = snap.exists()
          ? (snap.data()?.role as string | undefined) ?? 'user'
          : 'user';

        switch (role) {
          case 'admin':
          case 'super_admin':
          case 'superAdmin':     go(subUrl('admin',    '/dashboard')); break;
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
      } catch {
        go('/user/dashboard');
      }
    };

    redirect();
  }, [user, isUserLoading, router, firestore]);

  return { isChecking: isUserLoading || Boolean(user) };
}
