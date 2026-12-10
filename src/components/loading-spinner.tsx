'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface LoadingSpinnerProps {
  className?: string;
  fullScreen?: boolean;
  label?: string;
}

export default function LoadingSpinner({
  className,
  fullScreen = true,
  label,
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-3 bg-background text-foreground',
        fullScreen ? 'min-h-[60dvh] w-full' : 'py-8',
        className,
      )}
    >
      <div className="relative flex size-14 items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-ping rounded-2xl bg-brand/20 [animation-duration:1.8s]"
        />
        <span className="relative flex size-12 items-center justify-center rounded-2xl bg-brand-gradient text-xl font-black text-white shadow-glow-brand">
          E
        </span>
      </div>
      {label ? (
        <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-muted-foreground">
          {label}
        </p>
      ) : null}
    </div>
  );
}