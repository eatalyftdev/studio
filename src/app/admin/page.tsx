
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdmin } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';

export default function AdminRootPage() {
  const { adminSetupComplete, isLoading } = useAdmin();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) {
      return; // Wait until loading is complete
    }

    if (adminSetupComplete === false) {
      // If setup is not complete, go to setup page
      router.replace('/admin/setup');
    } else if (adminSetupComplete === true) {
      // If setup is complete, go to login page
      router.replace('/admin/login');
    }
    // If adminSetupComplete is null (which can happen on an error), do nothing and stay on a loading screen.
    
  }, [adminSetupComplete, isLoading, router]);

  // Always show a loading spinner while the logic runs
  return <LoadingSpinner />;
}
