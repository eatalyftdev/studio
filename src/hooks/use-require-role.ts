'use client';

/**
 * @fileOverview EataLyft — useRequireRole Hook
 *
 * Drop into any dashboard or protected panel page to enforce role-based access.
 * If the authenticated user doesn't hold one of the allowed roles they are
 * immediately bounced to their own role-appropriate dashboard — no flash,
 * no blank screen.
 *
 * Usage:
 *   const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
 *   if (isChecking) return <LoadingSpinner />;
 *   // render protected page
 *
 * Behaviour:
 *   - While Firebase auth state is settling    → isChecking: true  (spinner)
 *   - No authenticated user                    → redirects to /login
 *   - User has an allowed role                 → isChecking: false (render page)
 *   - User has a different role                → redirects to their correct dashboard
 */

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore } from '@/firebase';

export interface RequireRoleResult {
  /** True while auth/role state is settling or a redirect is in flight. */
  isChecking: boolean;
}

function getRoleDashboard(role: string, apex: string | undefined): string {
  const isProd = Boolean(apex);
  const sub = (s: string, p: string) => (isProd ? `https://${s}.${apex}${p}` : p);

  switch (role) {
    case 'admin':
    case 'super_admin':
    case 'superAdmin':     return sub('admin',    '/dashboard');
    case 'dispatch':
    case 'dispatcher':     return sub('dispatch', '/dashboard');
    case 'vendor':         return sub('vendor',   '/dashboard');
    case 'accountant':     return sub('ledger',   '/dashboard');
    case 'agency_manager':
    case 'sub_agent':
    case 'agency':         return sub('agency',   '/dashboard');
    case 'creator':
    case 'influencer':     return sub('creators', '/dashboard');
    case 'driver':         return '/driver/dashboard';
    case 'agent':          return '/agent/dashboard';
    case 'handyman':       return '/handyman/dashboard';
    case 'nanny':          return '/nanny/dashboard';
    case 'hotel_manager':  return '/hotel/dashboard';
    default:               return '/dashboard';
  }
}

export function useRequireRole(allowedRoles: string[]): RequireRoleResult {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [roleConfirmed, setRoleConfirmed] = useState(false);
  const didHandle = useRef(false);
  const rolesKey = allowedRoles.join(',');

  useEffect(() => {
    if (isUserLoading || didHandle.current) return;

    if (!user) {
      didHandle.current = true;
      router.replace('/login');
      return;
    }

    const check = async () => {
      didHandle.current = true;

      if (!firestore) {
        setRoleConfirmed(true);
        return;
      }

      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        const role = snap.exists()
          ? (snap.data()?.role as string | undefined) ?? 'user'
          : 'user';

        if (rolesKey.split(',').includes(role)) {
          setRoleConfirmed(true);
        } else {
          const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN;
          const dest = getRoleDashboard(role, apex);
          if (dest.startsWith('https://')) {
            window.location.replace(dest);
          } else {
            router.replace(dest);
          }
        }
      } catch {
        setRoleConfirmed(true);
      }
    };

    check();
  // rolesKey is a stable string derived from the allowedRoles array
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isUserLoading, firestore, router, rolesKey]);

  return { isChecking: isUserLoading || (Boolean(user) && !roleConfirmed) };
}
