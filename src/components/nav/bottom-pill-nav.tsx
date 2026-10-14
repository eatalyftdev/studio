'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useReducedMotion } from 'framer-motion';
import type { ComponentType } from 'react';
import { cn } from '@/lib/utils';
import { useBottomNavVisibility } from './hooks';

/** Any stroke icon taking lucide-style size/strokeWidth/className (lucide + super-app kit). */
export type NavIcon = ComponentType<{
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}>;

export interface BottomPillItem {
  href: string;
  label: string;
  Icon: NavIcon;
  /** Optional count rendered as an absolute badge that never shifts layout. */
  badge?: number | string;
  /** Override the default active matching (exact + nested). */
  match?: (pathname: string) => boolean;
}

export interface BottomPillNavProps {
  items: BottomPillItem[];
  id?: string;
  ariaLabel?: string;
  /** Optional raised center control (e.g. "Live" toggle). */
  centerAction?: {
    label: string;
    Icon: NavIcon;
    active: boolean;
    onToggle: () => void;
    ariaLabel?: string;
  };
  /** Which breakpoint hides the nav. Default `lg` (mobile-only). */
  hideBreakpoint?: 'lg' | 'md';
  className?: string;
}

export function bottomPillMatch(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Shared floating pill bottom nav. Safe-area padded, keyboard/scroll aware,
 * badge-count safe, reduced-motion aware. Replaces the divergent mobile
 * tab bars (customer app + panel shells) with one implementation.
 */
export function BottomPillNav({
  items,
  id,
  ariaLabel = 'Primary navigation',
  centerAction,
  hideBreakpoint = 'lg',
  className,
}: BottomPillNavProps) {
  const pathname = usePathname();
  const hideByViewport = useBottomNavVisibility();
  const reduceMotion = useReducedMotion();
  const shouldHide = hideByViewport && !reduceMotion;

  return (
    <nav
      id={id}
      aria-label={ariaLabel}
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)]',
        hideBreakpoint === 'md' ? 'md:hidden' : 'lg:hidden',
        shouldHide
          ? 'pointer-events-none translate-y-[120%] opacity-0 transition-all duration-300'
          : 'transition-all duration-300',
        className,
      )}
    >
      <div className="mx-auto flex max-w-md items-center justify-between gap-1 rounded-[1.75rem] border border-border/60 bg-background/90 p-2 shadow-[0_18px_45px_-20px_hsl(var(--foreground)/0.5)] backdrop-blur-2xl supports-[backdrop-filter]:bg-background/75">
        {items.map((item) => {
          const active = item.match
            ? item.match(pathname)
            : bottomPillMatch(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-[9px] font-black uppercase tracking-[0.08em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-95',
                active
                  ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {item.badge != null && item.badge !== 0 ? (
                <span
                  aria-label={`${item.badge}`}
                  className={cn(
                    'absolute top-0 right-0 flex h-[18px] min-w-[18px] translate-x-[30%] -translate-y-[10%] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none ring-2 ring-background',
                    active
                      ? 'bg-foreground text-background ring-primary'
                      : 'bg-primary text-primary-foreground',
                  )}
                >
                  {typeof item.badge === 'number' && item.badge > 99
                    ? '99+'
                    : item.badge}
                </span>
              ) : null}
              <item.Icon
                size={18}
                strokeWidth={active ? 2.5 : 1.9}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        {centerAction ? (
          <button
            type="button"
            aria-pressed={centerAction.active}
            aria-label={centerAction.ariaLabel ?? centerAction.label}
            onClick={centerAction.onToggle}
            className={cn(
              'relative -mt-5 flex size-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border-4 border-background text-[9px] font-black uppercase tracking-[0.08em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95',
              centerAction.active
                ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/25'
                : 'bg-secondary text-secondary-foreground shadow-lg hover:bg-brand hover:text-brand-fg',
            )}
          >
            <centerAction.Icon
              size={20}
              strokeWidth={2.2}
              aria-hidden="true"
            />
            <span className="truncate px-1">{centerAction.label}</span>
          </button>
        ) : null}
      </div>
    </nav>
  );
}