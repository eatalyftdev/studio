'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useAdmin } from '@/hooks/use-admin';
import { devAuthLog } from '@/lib/auth/role-canonical';

// This page acts as a simple guard with the ONE redirect rule
// (see src/lib/auth/panel-access.ts):
//   no session          → /admin/login
//   session, wrong role → /unauthorized (403) — never a user route
//   admin               → /admin/dashboard (or /admin/setup on first run)
export default function AdminRootPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { isAdmin, adminSetupComplete, isLoading, sessionState } = useAdmin();

  useEffect(() => {
    if (isLoading || sessionState === 'unknown') return;

    if (sessionState === 'no-session') {
      devAuthLog('adminRoot.decision', { path: pathname, decision: 'login' });
      router.replace('/admin/login');
      return;
    }

    if (sessionState === 'not-admin') {
      devAuthLog('adminRoot.decision', { path: pathname, decision: 'forbidden' });
      router.replace('/unauthorized');
      return;
    }

    // sessionState === 'admin' (or 'error' with a cached admin state)
    if (isAdmin) {
      if (!adminSetupComplete) {
        router.replace('/admin/setup');
        return;
      }
      devAuthLog('adminRoot.decision', { path: pathname, decision: 'dashboard' });
      router.replace('/admin/dashboard');
    }
  }, [isAdmin, adminSetupComplete, isLoading, sessionState, pathname, router]);

  // Show a loading spinner while redirecting.
  return <LoadingSpinner />;
}
