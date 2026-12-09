'use client';

import { cn } from '@/lib/utils';

/**
 * Single EataLyft loading treatment.
 * Compact when className is supplied; otherwise a full-screen loading state.
 */
export default function LoadingSpinner({ className }: { className?: string } = {}) {
  const compact = Boolean(className);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={cn(
        'flex items-center justify-center',
        compact ? className : 'fixed inset-0 z-[200] bg-background/95 backdrop-blur-sm',
      )}
    >
      <span className={cn('relative flex shrink-0 items-center justify-center', compact ? 'size-8' : 'size-16')}>
        <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
        <span className={cn('relative flex items-center justify-center rounded-full bg-primary font-black text-primary-foreground shadow-lg', compact ? 'size-5 text-[10px]' : 'size-10 text-lg')}>
          E
        </span>
      </span>
      {!compact && <span className="sr-only">Loading EataLyft</span>}
    </div>
  );
}
