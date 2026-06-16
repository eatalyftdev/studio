'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Accountant accounts are provisioned by administrators — no self-signup.
 * Redirects to the ledger login portal.
 */
export default function LedgerSignupRemovedPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/ledger/login'); }, [router]);
  return null;
}
