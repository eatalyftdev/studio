'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useAdmin } from '@/hooks/use-admin';

// This page now acts as a simple guard.
export default function AdminRootPage() {
  const router = useRouter();
  const { isAdmin, adminSetupComplete, isLoading } = useAdmin();

  useEffect(() => {
    if (isLoading) {
      return; // Wait until we know the user's status
    }
    // If setup is complete and user is admin, go to dashboard.
    if (adminSetupComplete && isAdmin) {
      router.replace('/admin/dashboard');
    } else {
      // Otherwise, everyone goes to the login page.
      router.replace('/admin/login');
    }
  }, [isAdmin, adminSetupComplete, isLoading, router]);

  // Show a loading spinner while redirecting.
  return <LoadingSpinner />;
}
