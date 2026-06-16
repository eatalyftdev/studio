'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Dispatch accounts are provisioned by administrators — no self-signup.
 * Redirects to the dispatcher login portal.
 */
export default function DispatchSignupRemovedPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/dispatch/login'); }, [router]);
  return null;
}
