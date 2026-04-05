'use client';

/**
 * @fileoverview Adaptive Layout components backed by the Layout Monitor system.
 *
 * Components:
 *  - <AdaptiveLayout>       — container that auto-adjusts class tokens from LayoutState
 *  - <AdaptiveStack>        — flex stack that switches vertical ↔ horizontal at a breakpoint
 *  - <AdaptiveGrid>         — grid that reflows columns based on container width
 *  - <BreakingPointGuard>   — renders warning/fallback when layout is near a breaking point
 *  - <AdaptiveText>         — text that scales its font-size class to the container
 */

import React, { useRef, useEffect, forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { useLayoutMonitor } from '@/hooks/use-layout-monitor';
import { useLayoutMonitorContext } from '@/context/layout-monitor-context';
import type { LayoutState } from '@/lib/layout-engine';

/* ─────────────────────────────────────────────────────────────────────────── */
/*  AdaptiveLayout                                                              */
/* ─────────────────────────────────────────────────────────────────────────── */

interface AdaptiveLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Optional logical ID — when provided the element is registered in the
   * global LayoutMonitorContext so other components can subscribe to it.
   */
  monitorId?: string;

  /**
   * Callback fired on every layout change. Useful for imperative adjustments
   * (e.g. toggling chart settings, animating transitions).
   */
  onLayoutChange?: (state: LayoutState) => void;

  /**
   * When true the component auto-applies gap, padding, and stacking classes
   * from the computed LayoutState. Set to false for full manual control.
   */
  autoApplyClasses?: boolean;

  children: React.ReactNode;
}

export const AdaptiveLayout = forwardRef<HTMLDivElement, AdaptiveLayoutProps>(
  ({ monitorId, onLayoutChange, autoApplyClasses = false, className, children, ...rest }, forwardedRef) => {
    const innerRef = useRef<HTMLDivElement>(null);
    const ref = (forwardedRef as React.RefObject<HTMLDivElement>) ?? innerRef;

    const layout = useLayoutMonitor(ref);
    const ctx = useLayoutMonitorContext();

    useEffect(() => {
      if (monitorId && ref.current) {
        ctx.registerElement(monitorId, ref.current);
        return () => ctx.unregisterElement(monitorId);
      }
    }, [monitorId, ctx, ref]);

    useEffect(() => {
      if (onLayoutChange) onLayoutChange(layout);
    }, [layout, onLayoutChange]);

    const auto = autoApplyClasses
      ? cn(layout.classes.gap, layout.classes.padding)
      : '';

    return (
      <div ref={ref} className={cn(auto, className)} {...rest}>
        {children}
      </div>
    );
  },
);
AdaptiveLayout.displayName = 'AdaptiveLayout';

/* ─────────────────────────────────────────────────────────────────────────── */
/*  AdaptiveStack                                                               */
/* ─────────────────────────────────────────────────────────────────────────── */

interface AdaptiveStackProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Container width (px) below which the stack flips to vertical. Default: 640. */
  breakAt?: number;
  gap?: string;
  children: React.ReactNode;
}

export function AdaptiveStack({
  breakAt = 640,
  gap,
  className,
  children,
  ...rest
}: AdaptiveStackProps) {
  const ref = useRef<HTMLDivElement>(null);
  const layout = useLayoutMonitor(ref);

  const isVertical = layout.width > 0 && layout.width < breakAt;
  const direction  = isVertical ? 'flex-col' : 'flex-row flex-wrap';
  const defaultGap = layout.classes.gap;

  return (
    <div
      ref={ref}
      className={cn('flex items-start', direction, gap ?? defaultGap, className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  AdaptiveGrid                                                                */
/* ─────────────────────────────────────────────────────────────────────────── */

interface AdaptiveGridProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Minimum column width in px. Grid auto-fits as many columns as possible. Default: 280. */
  minColWidth?: number;
  /** Maximum columns cap. Default: 4. */
  maxCols?: number;
  gap?: string;
  children: React.ReactNode;
}

export function AdaptiveGrid({
  minColWidth = 280,
  maxCols = 4,
  gap,
  className,
  children,
  ...rest
}: AdaptiveGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const layout = useLayoutMonitor(ref);

  const cols = layout.width > 0
    ? Math.min(maxCols, Math.max(1, Math.floor(layout.width / minColWidth)))
    : 1;

  return (
    <div
      ref={ref}
      className={cn(gap ?? layout.classes.gap, className)}
      style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  BreakingPointGuard                                                          */
/* ─────────────────────────────────────────────────────────────────────────── */

interface BreakingPointGuardProps {
  /** Pixels-to-next-breakpoint threshold that activates the guard. Default: 60. */
  threshold?: number;
  /** Rendered instead of children when the guard is active. */
  fallback?: React.ReactNode;
  /** Called when the guard activates / deactivates. */
  onGuardChange?: (active: boolean, layout: LayoutState) => void;
  children: React.ReactNode;
  className?: string;
}

export function BreakingPointGuard({
  threshold = 60,
  fallback,
  onGuardChange,
  children,
  className,
}: BreakingPointGuardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const layout = useLayoutMonitor(ref);

  const active = layout.width > 0 && (
    layout.isOverflowingX ||
    layout.nearBreakpoint && layout.pxToNextBreakpoint < threshold
  );

  useEffect(() => {
    if (onGuardChange) onGuardChange(active, layout);
  }, [active, layout, onGuardChange]);

  return (
    <div ref={ref} className={cn('w-full min-w-0', className)}>
      {active && fallback ? fallback : children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  AdaptiveText                                                                */
/* ─────────────────────────────────────────────────────────────────────────── */

interface AdaptiveTextProps extends React.HTMLAttributes<HTMLParagraphElement> {
  as?: 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'div';
  heading?: boolean;
  children: React.ReactNode;
}

export function AdaptiveText({
  as: Tag = 'p',
  heading = false,
  className,
  children,
  ...rest
}: AdaptiveTextProps) {
  const ref = useRef<HTMLDivElement>(null);
  const layout = useLayoutMonitor(ref as React.RefObject<HTMLDivElement>);

  const sizeClass = heading ? layout.classes.headingSize : layout.classes.textBase;

  return (
    <div ref={ref} className="min-w-0 w-full">
      <Tag className={cn(sizeClass, 'min-w-0 break-words', className)} {...rest}>
        {children}
      </Tag>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  LayoutDebugOverlay  (development only)                                      */
/* ─────────────────────────────────────────────────────────────────────────── */

interface LayoutDebugOverlayProps {
  layout: LayoutState;
  label?: string;
}

export function LayoutDebugOverlay({ layout, label }: LayoutDebugOverlayProps) {
  if (process.env.NODE_ENV === 'production') return null;

  const color =
    layout.isOverflowingX ? 'bg-red-500'
    : layout.nearBreakpoint ? 'bg-yellow-500'
    : 'bg-emerald-600';

  return (
    <div
      className={cn(
        'fixed bottom-2 left-2 z-[9999] text-white text-[10px] font-mono px-2 py-1 rounded-lg opacity-80 pointer-events-none',
        color,
      )}
    >
      {label && <span className="font-bold mr-1">{label}</span>}
      {layout.breakpoint.toUpperCase()} · {Math.round(layout.width)}×{Math.round(layout.height)}
      {layout.isOverflowingX && ' ⚠ overflow-x'}
      {layout.nearBreakpoint && ` · ${layout.pxToNextBreakpoint}px to next`}
    </div>
  );
}
