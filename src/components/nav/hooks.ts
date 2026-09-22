'use client';

import * as React from 'react';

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
export function useLockBodyScroll(locked: boolean): void {
  React.useEffect(() => {
    if (!locked) return;
    const prevOverflow = document.body.style.overflow;
    const scrollY = window.scrollY;

    document.body.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `${-scrollY}px`;
    document.body.style.width = '100%';

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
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