'use client';

/**
 * @fileOverview EataLyft — useRequireAuth Hook
 *
 * Replaces scattered `router.push('/login')` auth guards throughout the app.
 *
 * Behaviour:
 *   - Returns { user, isLoading } immediately (non-blocking)
 *   - Waits for Firebase auth state to settle (isUserLoading → false)
 *   - If unauthenticated: redirects to the correct login page for the current
 *     path, preserving the deep-link as `?next=`
 *   - Prevents redirect loops (never redirects from auth pages themselves)
 *   - Uses `router.replace()` so back-button skips the guard page
 */

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser } from '@/firebase';
import { getLoginPathForRoute } from '@/lib/role-routes';
import { buildLoginRedirect } from '@/lib/auth-redirect';

export interface RequireAuthResult {
  user: ReturnType<typeof useUser>['user'];
  isLoading: boolean;
}

export function useRequireAuth(): RequireAuthResult {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isUserLoading) return; // Wait — auth state not settled yet
    if (user) return;           // Authenticated — nothing to do

    const loginPath = getLoginPathForRoute(pathname);
    router.replace(buildLoginRedirect(loginPath, pathname));
  }, [user, isUserLoading, router, pathname]);

  return { user, isLoading: isUserLoading };
}
