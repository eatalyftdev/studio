'use client';

import * as React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useFocusTrap, useIsRtl, useLockBodyScroll } from './hooks';

export interface MobileNavDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Drawer side. Flips automatically in RTL documents. Default: left */
  side?: 'left' | 'right';
  widthClass?: string;
  className?: string;
  children: React.ReactNode;
}

const DURATION = 0.24;

/**
 * Shared mobile nav drawer: animated slide-in panel + backdrop, swipe to
 * close (directional: only a swipe back toward the starting edge closes),
 * ESC to close, body scroll lock, focus trap with restore, safe-area
 * padding, and RTL-aware side resolution.
 */
export function MobileNavDrawer({
  open,
  onOpenChange,
  title,
  description,
  side = 'left',
  widthClass,
  className,
  children,
}: MobileNavDrawerProps) {
  const reduceMotion = useReducedMotion();
  const isRtl = useIsRtl();
  const resolvedSide =
    side === 'left' ? (isRtl ? 'right' : 'left') : isRtl ? 'left' : 'right';
  const isLeft = resolvedSide === 'left';
  const slideFrom = isLeft ? -100 : 100;
  const dragMultiplier = isLeft ? 1 : -1;

  const panelRef = React.useRef<HTMLDivElement | null>(null);
  useLockBodyScroll(open);
  useFocusTrap(open, panelRef);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const titleId = React.useId();

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label={description ?? title}
            onClick={() => onOpenChange(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />
          <motion.div
            ref={panelRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={cn(
              'nav-drawer-panel absolute inset-y-0 flex h-dvh flex-col pt-[max(env(safe-area-inset-top,0px),0px)] pb-[max(env(safe-area-inset-bottom,0px),0px)] bg-background shadow-2xl outline-none',
              isLeft ? 'left-0' : 'right-0',
              widthClass ?? 'w-[min(300px,85vw)]',
              className,
            )}
            initial={{ x: `${slideFrom}%`, opacity: reduceMotion ? 0 : 1 }}
            animate={{ x: '0%', opacity: 1 }}
            exit={{ x: `${slideFrom}%`, opacity: reduceMotion ? 0 : 1 }}
            transition={{ duration: DURATION, ease: 'easeOut' }}
            drag={reduceMotion ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={
              isLeft ? { left: 0, right: 0.65 } : { right: 0, left: 0.65 }
            }
            onDragEnd={(_, info) => {
              const travelled = info.offset.x * dragMultiplier;
              const velocity = info.velocity.x * dragMultiplier;
              if (travelled > 90 || velocity > 500) onOpenChange(false);
            }}
          >
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>
            {description ? <p className="sr-only">{description}</p> : null}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}