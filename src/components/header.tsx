'use client';

import { PublicNav } from '@/components/public-nav';

/**
 * Header — legacy entry point kept for the public legal/services pages.
 * Renders the shared public navigation bar; role and app pages must not use it.
 */
export default function Header(_props: { compact?: boolean } = {}) {
  return <PublicNav />;
}