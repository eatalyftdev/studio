'use client';

/**
 * @fileoverview ResizeObserver-based layout monitoring hooks.
 *
 * - `useLayoutMonitor(ref)`     — watch a specific DOM element
 * - `useViewportMonitor()`      — watch the full viewport (document.body)
 * - `useContainerQuery(queries)` — component-level container queries
 */

import { useEffect, useRef, useState, useCallback, RefObject } from 'react';
import {
  computeLayoutState,
  SSR_LAYOUT_STATE,
  type LayoutState,
} from '@/lib/layout-engine';

/* ─── Internal helpers ────────────────────────────────────────────────────── */

function hasChanged(a: LayoutState, b: LayoutState): boolean {
  return (
    a.width          !== b.width          ||
    a.height         !== b.height         ||
    a.breakpoint     !== b.breakpoint     ||
    a.isOverflowingX !== b.isOverflowingX ||
    a.isOverflowingY !== b.isOverflowingY ||
    a.nearBreakpoint !== b.nearBreakpoint
  );
}

function measureElement(el: Element): { width: number; height: number } {
  const rect = el.getBoundingClientRect();
  return {
    width:  rect.width  || el.clientWidth,
    height: rect.height || el.clientHeight,
  };
}

/* ─── useLayoutMonitor ────────────────────────────────────────────────────── */

/**
 * Attach a ResizeObserver to `ref` and receive real-time LayoutState.
 *
 * @example
 * const ref = useRef<HTMLDivElement>(null);
 * const layout = useLayoutMonitor(ref);
 * return <div ref={ref} className={layout.classes.gap}>…</div>;
 */
export function useLayoutMonitor<T extends Element = HTMLDivElement>(
  ref: RefObject<T | null>,
): LayoutState {
  const [state, setState] = useState<LayoutState>(SSR_LAYOUT_STATE);
  const rafRef = useRef<number | null>(null);

  const flush = useCallback((el: Element) => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const { width, height } = measureElement(el);
      const next = computeLayoutState(width, height, el);
      setState(prev => (hasChanged(prev, next) ? next : prev));
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    flush(el);

    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(entries => {
      for (const entry of entries) flush(entry.target);
    });

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [ref, flush]);

  return state;
}

/* ─── useViewportMonitor ──────────────────────────────────────────────────── */

/**
 * Watch the whole viewport via ResizeObserver on `document.body`
 * (falls back to `window` resize events in environments without RO).
 * SSR-safe — returns the SSR_LAYOUT_STATE on the server.
 */
export function useViewportMonitor(): LayoutState {
  const [state, setState] = useState<LayoutState>(() => {
    if (typeof window === 'undefined') return SSR_LAYOUT_STATE;
    return computeLayoutState(window.innerWidth, window.innerHeight, null);
  });

  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const flush = () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const next = computeLayoutState(
          window.innerWidth,
          window.innerHeight,
          document.body,
        );
        setState(prev => (hasChanged(prev, next) ? next : prev));
      });
    };

    let observer: ResizeObserver | null = null;

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(flush);
      observer.observe(document.body);
    } else {
      window.addEventListener('resize', flush, { passive: true });
      window.addEventListener('orientationchange', flush, { passive: true });
    }

    flush();

    return () => {
      if (observer) observer.disconnect();
      else {
        window.removeEventListener('resize', flush);
        window.removeEventListener('orientationchange', flush);
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return state;
}

/* ─── useContainerQuery ───────────────────────────────────────────────────── */

export type ContainerQueryMap = Record<string, (state: LayoutState) => boolean>;
export type ContainerQueryResult<T extends ContainerQueryMap> = {
  ref:     RefObject<HTMLDivElement | null>;
  layout:  LayoutState;
  matches: { [K in keyof T]: boolean };
};

/**
 * Component-level container queries backed by ResizeObserver.
 * Eliminates the need for CSS container queries for logic-driven layouts.
 *
 * @example
 * const { ref, layout, matches } = useContainerQuery({
 *   narrow:   l => l.width < 400,
 *   twoCol:   l => l.width >= 600,
 *   overflowing: l => l.isOverflowingX,
 * });
 */
export function useContainerQuery<T extends ContainerQueryMap>(
  queries: T,
): ContainerQueryResult<T> {
  const ref = useRef<HTMLDivElement>(null);
  const layout = useLayoutMonitor(ref);

  const matches = Object.fromEntries(
    Object.entries(queries).map(([key, predicate]) => [key, predicate(layout)]),
  ) as { [K in keyof T]: boolean };

  return { ref, layout, matches };
}

/* ─── useAdaptiveValue ────────────────────────────────────────────────────── */

/**
 * Return different values at different breakpoints, similar to Chakra UI's
 * responsive syntax.
 *
 * @example
 * const cols = useAdaptiveValue(layout, { xs: 1, sm: 2, md: 3, lg: 4 });
 */
export function useAdaptiveValue<T>(
  layout: LayoutState,
  map: Partial<Record<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl', T>>,
): T | undefined {
  const order: Array<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'> =
    ['2xl', 'xl', 'lg', 'md', 'sm', 'xs'];

  const bpRank: Record<string, number> = {
    xs: 0, sm: 1, md: 2, lg: 3, xl: 4, '2xl': 5,
  };
  const currentRank = bpRank[layout.breakpoint] ?? 0;

  for (const bp of order) {
    if (bpRank[bp] <= currentRank && map[bp] !== undefined) {
      return map[bp]!;
    }
  }
  return undefined;
}

/* ─── Re-exports ─────────────────────────────────────────────────────────── */
export type { LayoutState, Breakpoint, Spacing, Stacking, Density } from '@/lib/layout-engine';
