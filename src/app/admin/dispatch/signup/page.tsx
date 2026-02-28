'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';

/**
 * @fileOverview Decommissioned Dispatch Registration Node.
 * Public registration is restricted to prevent unauthorized grid access.
 * Personnel are initialized via the Primary Administrative Terminal.
 */
export default function DecommissionedDispatchSignupPage() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to the authorized login terminal
    router.replace('/admin/dispatch/login');
  }, [router]);

  return <LoadingSpinner />;
}
