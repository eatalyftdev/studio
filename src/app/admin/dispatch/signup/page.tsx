'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Personnel are provisioned via the admin terminal — no self-signup.
 * Redirects to the canonical dispatch login portal.
 */
export default function AdminDispatchSignupRedirectPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/dispatch/login'); }, [router]);
  return null;
}
