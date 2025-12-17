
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
      router.replace('/admin/setup');
    } else if (adminSetupComplete === true) {
      router.replace('/admin/login');
    }
    
  }, [adminSetupComplete, isLoading, router]);

  return <LoadingSpinner />;
}
