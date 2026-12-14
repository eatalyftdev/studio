'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

interface BrandMarkProps {
  className?: string;
  href?: string;
}

/**
 * EataLyft brand mark — gradient tile + wordmark.
 * Token-driven (brand gradient + glow shadow), interactive on hover/active.
 */
export function BrandMark({ className, href = '/' }: BrandMarkProps) {
  const [brandName, setBrandName] = useState('EataLyft');

  useEffect(() => {
    let active = true;
    fetch('/api/app-config?app=user&role=public', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => {
        const configured = payload?.configs?.site_branding?.name;
        if (active && typeof configured === 'string' && configured.trim()) {
          setBrandName(configured.trim().slice(0, 40));
        }
      })
      .catch(() => { /* Keep the brand default when config is unavailable. */ });
    return () => { active = false; };
  }, []);

  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={`${brandName} — Home`}
      className={cn(
        'group inline-flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-gradient text-lg font-extrabold tracking-tight text-white shadow-glow-brand transition-transform duration-200 ease-out group-hover:scale-[1.06] group-active:scale-95">
        <span aria-hidden="true">{brandName.charAt(0).toUpperCase()}</span>
      </span>
      <span className="text-lg font-bold tracking-tight text-foreground">
        {brandName}
      </span>
    </Link>
  );
}

export default BrandMark;