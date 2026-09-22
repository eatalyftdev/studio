'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface AnimatedHamburgerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  openLabel: string;
  closeLabel: string;
  controlsId?: string;
  className?: string;
}

const DURATION = 0.22;

/**
 * Three-line hamburger that morphs into an X. Motion is transform/opacity
 * only; under prefers-reduced-motion it crossfades the two glyphs instead
 * of animating a shape morph.
 */
export function AnimatedHamburger({
  open,
  onOpenChange,
  openLabel,
  closeLabel,
  controlsId,
  className,
}: AnimatedHamburgerProps) {
  const reduceMotion = useReducedMotion();

  const glyph = reduceMotion ? (
    <span className="relative block size-5" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className={cn(
          'absolute inset-0 transition-opacity duration-200',
          open ? 'opacity-0' : 'opacity-100',
        )}
      >
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="18" x2="21" y2="18" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className={cn(
          'absolute inset-0 transition-opacity duration-200',
          open ? 'opacity-100' : 'opacity-0',
        )}
      >
        <line x1="6" y1="6" x2="18" y2="18" />
        <line x1="18" y1="6" x2="6" y2="18" />
      </svg>
    </span>
  ) : (
    <span className="relative block size-5" aria-hidden="true">
      <motion.span
        className="absolute left-1/2 top-1/2 block h-[2px] w-5 rounded-full bg-current"
        style={{ x: '-50%' }}
        animate={open ? { y: 0, rotate: 45 } : { y: -6, rotate: 0 }}
        transition={{ duration: DURATION, ease: 'easeOut' }}
      />
      <motion.span
        className="absolute left-1/2 top-1/2 block h-[2px] w-5 rounded-full bg-current"
        style={{ x: '-50%' }}
        animate={open ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
        transition={{ duration: DURATION, ease: 'easeOut' }}
      />
      <motion.span
        className="absolute left-1/2 top-1/2 block h-[2px] w-5 rounded-full bg-current"
        style={{ x: '-50%' }}
        animate={open ? { y: 0, rotate: -45 } : { y: 6, rotate: 0 }}
        transition={{ duration: DURATION, ease: 'easeOut' }}
      />
    </span>
  );

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controlsId}
      aria-label={open ? closeLabel : openLabel}
      onClick={() => onOpenChange(!open)}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-muted/70 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
        className,
      )}
    >
      {glyph}
    </button>
  );
}