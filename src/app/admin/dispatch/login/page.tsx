'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Dispatchers log in at the canonical /dispatch/login portal.
 * This stub exists only to avoid 404s on old bookmarks — it redirects immediately.
 */
export default function AdminDispatchLoginRedirectPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/dispatch/login'); }, [router]);
  return null;
}
