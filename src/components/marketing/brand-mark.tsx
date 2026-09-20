'use client';

import Link from 'next/link';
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
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label="EataLyft — Home"
      className={cn(
        'group inline-flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      <span className="relative inline-flex size-9 items-center justify-center rounded-xl bg-brand-gradient text-lg font-extrabold tracking-tight text-white shadow-glow-brand transition-transform duration-200 ease-out group-hover:scale-[1.06] group-active:scale-95">
        <span aria-hidden="true">E</span>
      </span>
      <span className="text-lg font-bold tracking-tight text-foreground">
        Eata<span className="text-brand">Lyft</span>
      </span>
    </Link>
  );
}

export default BrandMark;