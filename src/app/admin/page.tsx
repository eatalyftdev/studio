
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';

// This page now acts as a simple guard.
// If not logged in, it will redirect to login.
// If logged in, the useUser hook in other pages will handle role checks.
export default function AdminRootPage() {
  const router = useRouter();

  useEffect(() => {
    // The admin system no longer has a "setup" state.
    // The default action is to go to the login page.
    // If a user is already logged in and is an admin, the dashboard will handle it.
    router.replace('/admin/login');
  }, [router]);

  // Show a loading spinner while redirecting.
  return <LoadingSpinner />;
}
