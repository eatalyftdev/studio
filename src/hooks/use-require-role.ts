'use client';

/**
 * @fileOverview EataLyft — useRequireRole Hook
 *
 * Drop into any panel page to enforce role-based access.
 *
 * Role source of truth: the VERIFIED session cookie via /api/auth/me —
 * never a Supabase/Firestore lookup (admins have no `profiles` row, which
 * historically defaulted the role to 'user' and bounced admins to
 * /user/dashboard — the original bug).
 *
 * Redirect rule (same as middleware, see src/lib/auth/panel-access.ts):
 *   unauthenticated            → this path's login page
 *   authenticated + wrong role → /unauthorized (403), NEVER a login page
 */

import { useState, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { canonicalRole, devAuthLog } from '@/lib/auth/role-canonical';
import { canAccessPanel, redirectInsteadOfForbidden, CHANGE_PASSWORD_PATH } from '@/lib/auth/panel-access';
import { getLoginPathForRoute } from '@/lib/role-routes';

export interface RequireRoleResult {
  isChecking: boolean;
}

export function useRequireRole(allowedRoles: string[]): RequireRoleResult {
  const router = useRouter();
  const pathname = usePathname();
  const [roleConfirmed, setRoleConfirmed] = useState(false);
  const didHandle = useRef(false);
  // Canonicalise the caller's list once (`super_admin` → `superadmin`, …).
  const rolesKey = [...new Set(allowedRoles.map(canonicalRole))].join(',');

  useEffect(() => {
    if (didHandle.current) return;
    didHandle.current = true;
    let cancelled = false;

    const check = async () => {
      try {
        // Single source of truth: the verified session claims (server-side JWT).
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const body = await res.json().catch(() => ({ user: null }));
        if (cancelled) return;

        const sessionRole = body?.user?.role ? canonicalRole(body.user.role as string) : null;

        if (!sessionRole) {
          devAuthLog('pageGuard.decision', { path: pathname, role: null, decision: 'login' });
          router.replace(getLoginPathForRoute(pathname));
          return;
        }

        const allowed = rolesKey.split(',').filter(Boolean);
        const roleAllowed =
          allowed.includes(sessionRole) ||
          // Panel rules are the security boundary (e.g. accountant on /admin).
          canAccessPanel(sessionRole, pathname) ||
          // /admin/change-password is reachable by any admin-family session.
          (pathname === CHANGE_PASSWORD_PATH && allowed.includes('admin'));

        if (!roleAllowed) {
          // Same friendly-redirect rule as middleware (panel-access.ts): a
          // signed-in user on the wrong panel goes to the friendlier page
          // (e.g. customer on /hotel/* → /hotels) instead of the 403 page.
          const friendly = redirectInsteadOfForbidden(pathname);
          devAuthLog('pageGuard.decision', { path: pathname, role: sessionRole, decision: friendly ? 'redirect' : 'forbidden' });
          router.replace(friendly ?? '/unauthorized');
          return;
        }

        devAuthLog('pageGuard.decision', { path: pathname, role: sessionRole, decision: 'allow' });
        setRoleConfirmed(true);
      } catch {
        // Network/transient failure — never lock the user out client-side;
        // middleware already enforced authoritatively for this navigation.
        if (!cancelled) setRoleConfirmed(true);
      }
    };

    check();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolesKey, pathname, router]);

  return { isChecking: !roleConfirmed };
}

