'use client';

/**
 * @fileoverview Global Layout Monitor Context
 *
 * Provides:
 *  - `viewport`            — real-time full-page LayoutState
 *  - `registerElement()`   — watch any DOM element by logical ID
 *  - `unregisterElement()` — stop watching an element
 *  - `getElementState()`   — query latest state for a registered element
 *
 * Wrap the app once (inside RootLayout) and consume anywhere via
 * `useLayoutMonitorContext()` or the simpler `useViewport()` alias.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { computeLayoutState, SSR_LAYOUT_STATE, type LayoutState } from '@/lib/layout-engine';
import { useViewportMonitor } from '@/hooks/use-layout-monitor';

/* ─── Types ──────────────────────────────────────────────────────────────── */

export interface LayoutMonitorContextValue {
  /** Current viewport-level layout state (updates on every resize). */
  viewport: LayoutState;

  /** Start observing a DOM element identified by `id`. */
  registerElement: (id: string, el: Element) => void;

  /** Stop observing and remove state for `id`. */
  unregisterElement: (id: string) => void;

  /**
   * Synchronously read the latest LayoutState for a registered element.
   * Returns `null` if the element hasn't been registered yet.
   */
  getElementState: (id: string) => LayoutState | null;

  /**
   * Subscribe to layout-change events for a registered element.
   * Returns a cleanup function.
   */
  subscribeElement: (
    id: string,
    cb: (state: LayoutState) => void,
  ) => () => void;
}

/* ─── Context ────────────────────────────────────────────────────────────── */

const LayoutMonitorContext = createContext<LayoutMonitorContextValue | null>(null);

/* ─── Provider ───────────────────────────────────────────────────────────── */

export function LayoutMonitorProvider({ children }: { children: React.ReactNode }) {
  const viewport = useViewportMonitor();

  const observers   = useRef<Map<string, ResizeObserver>>(new Map());
  const states      = useRef<Map<string, LayoutState>>(new Map());
  const subscribers = useRef<Map<string, Set<(s: LayoutState) => void>>>(new Map());

  const notify = useCallback((id: string, state: LayoutState) => {
    subscribers.current.get(id)?.forEach(cb => cb(state));
  }, []);

  const registerElement = useCallback((id: string, el: Element) => {
    if (typeof ResizeObserver === 'undefined') return;

    observers.current.get(id)?.disconnect();

    const flush = () => {
      requestAnimationFrame(() => {
        const { clientWidth: width, clientHeight: height } = el as HTMLElement;
        const next = computeLayoutState(width, height, el);
        const prev = states.current.get(id);

        const changed =
          !prev ||
          prev.width  !== next.width  ||
          prev.height !== next.height ||
          prev.breakpoint     !== next.breakpoint ||
          prev.isOverflowingX !== next.isOverflowingX;

        if (changed) {
          states.current.set(id, next);
          notify(id, next);
        }
      });
    };

    const observer = new ResizeObserver(flush);
    observer.observe(el);
    observers.current.set(id, observer);
    flush();
  }, [notify]);

  const unregisterElement = useCallback((id: string) => {
    observers.current.get(id)?.disconnect();
    observers.current.delete(id);
    states.current.delete(id);
    subscribers.current.delete(id);
  }, []);

  const getElementState = useCallback((id: string): LayoutState | null => {
    return states.current.get(id) ?? null;
  }, []);

  const subscribeElement = useCallback(
    (id: string, cb: (state: LayoutState) => void): (() => void) => {
      if (!subscribers.current.has(id)) subscribers.current.set(id, new Set());
      subscribers.current.get(id)!.add(cb);
      const current = states.current.get(id);
      if (current) cb(current);
      return () => subscribers.current.get(id)?.delete(cb);
    },
    [],
  );

  useEffect(() => {
    return () => {
      observers.current.forEach(obs => obs.disconnect());
    };
  }, []);

  return (
    <LayoutMonitorContext.Provider
      value={{ viewport, registerElement, unregisterElement, getElementState, subscribeElement }}
    >
      {children}
    </LayoutMonitorContext.Provider>
  );
}

/* ─── Consumer hooks ─────────────────────────────────────────────────────── */

export function useLayoutMonitorContext(): LayoutMonitorContextValue {
  const ctx = useContext(LayoutMonitorContext);
  if (!ctx) throw new Error('useLayoutMonitorContext: missing LayoutMonitorProvider');
  return ctx;
}

/** Shorthand — just the viewport state. */
export function useViewport(): LayoutState {
  return useLayoutMonitorContext().viewport;
}

/**
 * Subscribe to a registered element's layout changes.
 * Useful when you need reactive updates from an element registered elsewhere.
 */
export function useElementLayout(id: string): LayoutState {
  const { getElementState, subscribeElement } = useLayoutMonitorContext();
  const [state, setState] = useState<LayoutState>(
    () => getElementState(id) ?? SSR_LAYOUT_STATE,
  );

  useEffect(() => {
    return subscribeElement(id, setState);
  }, [id, subscribeElement]);

  return state;
}
