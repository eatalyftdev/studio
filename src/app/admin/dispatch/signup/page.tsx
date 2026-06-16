'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Personnel are provisioned via the admin terminal — no self-signup.
 * Redirects to the dispatch login portal.
 */
export default function AdminDispatchSignupRemovedPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/admin/dispatch/login'); }, [router]);
  return null;
}
