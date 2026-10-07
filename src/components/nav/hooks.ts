'use client';

import * as React from 'react';
import { acquireScrollLock, releaseScrollLock } from '@/lib/scroll-lock';

/**
 * Returns `true` when the document is in RTL mode. Watches the `dir`
 * attribute so toggling direction live flips drawer sides correctly.
 */
export function useIsRtl(): boolean {
  const [rtl, setRtl] = React.useState(false);

  React.useEffect(() => {
    const update = () => {
      const el = document.documentElement;
      setRtl(el.dir === 'rtl' || getComputedStyle(el).direction === 'rtl');
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['dir'],
    });
    return () => observer.disconnect();
  }, []);

  return rtl;
}

/**
 * Locks body scroll + preserves scroll position while a drawer/sheet is
 * open. Uses the body-fixed pattern so iOS Safari doesn't rubber-band.
 */
export function useLockBodyScroll(locked: boolean, key = 'nav-drawer'): void {
  // The pre-lock snapshot lives in the scroll-lock registry rather than in
  // this closure, so `releaseAllScrollLocks()` can restore the body even if
  // this component never runs its cleanup (throw during init, error boundary
  // swap, unhandled rejection). Without that, a single failure left the body
  // at `position: fixed` and the page could not be scrolled or clicked.
  //
  // Each mounted drawer owns a DISTINCT registry key (shared key + unique
  // instance id): two drawers open at once (e.g. a panel drawer plus a nested
  // dialog) must not release each other's lock, and a route change releases
  // the departing page's lock even when its cleanup never fires.
  const instanceId = React.useId();
  const owner = React.useMemo(
    () => `${key}:${instanceId.replace(/:/g, '')}`,
    [key, instanceId],
  );

  React.useEffect(() => {
    if (!locked) return;
    acquireScrollLock(owner);
    const onRouteChange = () => releaseScrollLock(owner);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      releaseScrollLock(owner);
    };
  }, [locked, owner]);
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter((el) => {
      const style = getComputedStyle(el);
      return (
        !el.hidden &&
        el.getAttribute('aria-hidden') !== 'true' &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(el.getAttribute('tabindex')) !== -1
      );
    });
}

/**
 * Traps Tab navigation inside `containerRef` while `active`, focuses the
 * first focusable on open and restores focus to the previously focused
 * element on close.
 */
export function useFocusTrap(
  active: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
): void {
  React.useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const previouslyFocused =
      (document.activeElement as HTMLElement | null) ?? null;
    const first = () => getFocusables(container);
    const els = first();
    (els[0] ?? container).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusables = getFocusables(container);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const current = document.activeElement as HTMLElement | null;
      const index = focusables.indexOf(current as HTMLElement);
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          focusables[focusables.length - 1].focus();
        }
      } else if (index === -1 || index === focusables.length - 1) {
        event.preventDefault();
        focusables[0].focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [active, containerRef]);
}

/**
 * Tracks whether a fixed bottom nav should hide (translate away) so it
 * never sits behind the OS keyboard or eats vertical viewport on scroll.
 * Hide when: the visual viewport shrinks (keyboard) or the user scrolls
 * down. Reappears when scrolling up or returning near the top.
 */
export function useBottomNavVisibility(): boolean {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    const visualViewport = window.visualViewport;
    const innerHeight = () => window.innerHeight;
    let lastScrollY = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastScrollY;
        lastScrollY = y;
        setHidden(delta > 100 && y > 80);
        ticking = false;
      });
    };

    const onViewportChange = () => {
      if (visualViewport && visualViewport.height < innerHeight() - 100) {
        setHidden(true);
      } else {
        setHidden(false);
      }
    };

    document.addEventListener('scroll', onScroll, { passive: true });
    visualViewport?.addEventListener('resize', onViewportChange);
    window.addEventListener('resize', onViewportChange);
    return () => {
      document.removeEventListener('scroll', onScroll);
      visualViewport?.removeEventListener('resize', onViewportChange);
      window.removeEventListener('resize', onViewportChange);
    };
  }, []);

  return hidden;
}