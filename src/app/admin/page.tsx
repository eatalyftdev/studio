'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdmin } from '@/hooks/use-admin';

export default function AdminRootPage() {
  const { adminSetupComplete, isLoading } = useAdmin();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) {
      return; // Wait until loading is complete
    }

    if (adminSetupComplete === false) {
      router.replace('/admin/setup');
    } else if (adminSetupComplete === true) {
      router.replace('/admin/login');
    }
    // If adminSetupComplete is null, we're still checking, so do nothing.
    
  }, [adminSetupComplete, isLoading, router]);

  // Render nothing while the check is in progress
  return null;
}
