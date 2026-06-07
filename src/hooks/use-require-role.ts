'use client';

/**
 * @fileOverview EataLyft — useRequireRole Hook (Supabase)
 *
 * Drop into any dashboard or protected panel page to enforce role-based access.
 */

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { supabase } from '@/lib/supabase/client';

export interface RequireRoleResult {
  isChecking: boolean;
}

function getRoleDashboard(role: string): string {
  switch (role) {
    case 'admin':
    case 'super_admin':
    case 'superAdmin':
    case 'superadmin':
      return '/admin/dashboard';
    case 'dispatch':
    case 'dispatcher':     return '/dispatch/dashboard';
    case 'vendor':         return '/vendor/dashboard';
    case 'accountant':     return '/ledger/dashboard';
    case 'agency_manager':
    case 'agency':         return '/agency/dashboard';
    case 'sub_agent':      return '/station/dashboard';
    case 'creator':
    case 'influencer':     return '/creator/dashboard';
    case 'driver':         return '/driver/dashboard';
    case 'agent':          return '/agent/dashboard';
    case 'handyman':       return '/handyman/dashboard';
    case 'nanny':          return '/nanny/dashboard';
    case 'hotel_manager':
    case 'hotel':          return '/hotel/dashboard';
    default:               return '/user/dashboard';
  }
}

export function useRequireRole(allowedRoles: string[]): RequireRoleResult {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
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
      try {
        // First check cached role from CompatUser (from profiles table, fetched at login)
        const cachedRole = user.role;
        if (cachedRole && rolesKey.split(',').includes(cachedRole)) {
          setRoleConfirmed(true);
          return;
        }

        // Fallback: fresh Supabase query for role
        const { data } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.uid)
          .single();

        const role = (data as any)?.role ?? 'user';

        if (rolesKey.split(',').includes(role)) {
          setRoleConfirmed(true);
        } else {
          router.replace(getRoleDashboard(role));
        }
      } catch {
        setRoleConfirmed(true);
      }
    };

    check();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isUserLoading, router, rolesKey]);

  return { isChecking: isUserLoading || (Boolean(user) && !roleConfirmed) };
}
