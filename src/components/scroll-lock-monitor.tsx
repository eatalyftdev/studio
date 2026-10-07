/**
 * Dev-time orphan-lock warning (Part 1 §5).
 *
 * If the body is locked but no drawer/dialog is open, something leaked —
 * warn loudly in development so it gets fixed before it ships. Mounted once
 * in the root layout; zero cost in production.
 */
'use client';

import * as React from 'react';
import { isScrollLocked } from '@/lib/scroll-lock';

export function ScrollLockMonitor() {
  React.useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    const t = window.setInterval(() => {
      if (!isScrollLocked()) return;
      const openModal = document.querySelector(
        '[role="dialog"], [data-state="open"], #mobile-nav-drawer',
      );
      if (!openModal) {
        console.warn(
          '[scroll-lock] body is locked with no open modal/drawer — a lock leaked. ' +
            'Check useLockBodyScroll owners and route-change cleanup.',
        );
      }
    }, 3000);
    return () => window.clearInterval(t);
  }, []);
  return null;
}
