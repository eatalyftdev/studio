'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Admin accounts are created by a super-admin — no self-signup.
 * Redirects to the admin login portal.
 */
export default function AdminSignupRemovedPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/admin/login'); }, [router]);
  return null;
}
