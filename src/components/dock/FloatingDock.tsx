'use client';

/**
 * FloatingDock — premium mobile dock (<768px) adapted to this repo.
 * From the asset pack reference: <a> → next/link, onSelect → router.push,
 * icons from the pack (outline inactive, duotone in the bubble), active tab
 * resolved by the parent from the pathname. Notch + bubble spring per
 * dock-path.ts (closed-form, animated by cx). RTL mirrors via order.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { dockPath, tabCenter, type DockGeometry } from './dock-path';
import { useIsRtl } from '@/components/nav/hooks';
import './floating-dock.css';

export interface DockItem {
  key: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  iconActive: React.ReactNode;
  badge?: number;
  /** Subtle tint for the inactive icon (Wallet reads as primary). */
  inactiveClassName?: string;
}

/**
 * Optional raised center action (scan shortcuts, kitchen/presence toggles).
 * Mirrors the legacy per-role pills: overlaid above the bar, links flex
 * full-width beneath. Toggle variant glows while active.
 */
export type DockCenterAction =
  | { kind: 'link'; label: string; href: string; Icon: React.ComponentType<{ size?: number | string; className?: string }>; ariaLabel?: string }
  | { kind: 'toggle'; label: string; activeLabel?: string; Icon: React.ComponentType<{ size?: number | string; className?: string }>; active: boolean; onToggle: () => void; ariaLabel?: string };

interface Props {
  items: DockItem[]; // 3-5 role tabs
  activeKey: string;
  ariaLabel?: string;
  centerAction?: DockCenterAction;
}

const BAR_H = 72;
const OVERSHOOT = 32;
const PAD_X_WIDE = 20;
const PAD_X_NARROW = 12;
const BUBBLE_R = 23;

/** Hide the dock while the keyboard is open or a sheet/dialog is open. */
function useDockHidden() {
  const [hidden, setHidden] = React.useState(false);
  React.useEffect(() => {
    const vv = window.visualViewport;
    const check = () => {
      const keyboard = vv ? window.innerHeight - vv.height > 150 : false;
      setHidden(keyboard || document.body.hasAttribute('data-sheet-open'));
    };
    check();
    vv?.addEventListener('resize', check);
    const mo = new MutationObserver(check);
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-sheet-open'] });
    return () => {
      vv?.removeEventListener('resize', check);
      mo.disconnect();
    };
  }, []);
  return hidden;
}

export function FloatingDock({ items, activeKey, ariaLabel = 'Primary', centerAction }: Props) {
  const router = useRouter();
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(358);
  const reduce = useReducedMotion();
  const hidden = useDockHidden();
  const rtl = useIsRtl();
  const geo: DockGeometry = React.useMemo(() => ({ width, height: BAR_H }), [width]);

  const n = items.length;
  const padX = width < 360 ? PAD_X_NARROW : PAD_X_WIDE;
  const centerGap = centerAction ? (width < 360 ? 58 : 70) : 0;
  const leftCount = Math.floor(n / 2);
  const activeIndex = Math.max(0, items.findIndex((i) => i.key === activeKey));
  const visualIndex = (i: number) => (rtl ? n - 1 - i : i);
  const targetCx = tabCenter(visualIndex(activeIndex), n, width, padX, centerGap);

  React.useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(Math.round(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cx = useMotionValue(targetCx);
  React.useEffect(() => {
    if (reduce) {
      cx.set(targetCx);
      return;
    }
    const controls = animate(cx, targetCx, { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 });
    return () => controls.stop();
  }, [targetCx, reduce, cx]);

  const d = useTransform(cx, (v) => dockPath(geo, v).d);
  const bubbleX = useTransform(cx, (v) => dockPath(geo, v).cx - BUBBLE_R);
  const active = items[activeIndex];

  return (
    <nav aria-label={ariaLabel} className="ey-dock" data-hidden={hidden || undefined}>
      <div ref={wrapRef} className="ey-dock__inner" style={{ height: BAR_H + OVERSHOOT }}>
        <svg
          className="ey-dock__bg"
          width={width}
          height={BAR_H + OVERSHOOT}
          viewBox={`0 ${-OVERSHOOT} ${width} ${BAR_H + OVERSHOOT}`}
          aria-hidden="true"
          focusable="false"
        >
          <motion.path d={d} className="ey-dock__shape" />
        </svg>

        <motion.div className="ey-dock__bubble" aria-hidden="true" style={{ x: bubbleX, top: 3 }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={active?.key}
              className="ey-dock__bubble-icon"
              initial={reduce ? false : { scale: 0.55, rotate: -18, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={reduce ? undefined : { scale: 0.55, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            >
              {active?.iconActive}
            </motion.span>
          </AnimatePresence>
        </motion.div>

        <ul className="ey-dock__tabs" style={{ top: OVERSHOOT, height: BAR_H, paddingInline: padX }}>
          {items.map((item, i) => {
            const isActive = i === activeIndex;
            const vIdx = visualIndex(i);
            const order = centerAction && vIdx >= leftCount ? vIdx + 1 : vIdx;
            return (
              <li key={item.key} className="ey-dock__tab" style={{ order }}>
                <Link
                  href={item.href}
                  prefetch={false}
                  className="ey-dock__link"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    navigator.vibrate?.(8);
                    if (window.location.pathname !== item.href) {
                      router.push(item.href);
                      window.setTimeout(() => {
                        if (window.location.pathname !== item.href) window.location.assign(item.href);
                      }, 220);
                    }
                  }}
                >
                  <span className={`ey-dock__icon ${item.inactiveClassName ?? ''}`} data-hidden={isActive || undefined}>
                    {item.icon}
                  </span>
                  <span className="ey-dock__label">{item.label}</span>
                  {item.badge ? <span className="ey-dock__badge">{item.badge > 9 ? '9+' : item.badge}</span> : null}
                </Link>
              </li>
            );
          })}
          {centerAction ? (
            <li
              aria-hidden="true"
              className="ey-dock__spacer"
              style={{ order: leftCount, width: centerGap, flex: `0 0 ${centerGap}px` }}
            />
          ) : null}
        </ul>

        {centerAction ? <DockCenterActionButton action={centerAction} /> : null}
      </div>
    </nav>
  );
}

function DockCenterActionButton({ action }: { action: DockCenterAction }) {
  const toggled = action.kind === 'toggle' && action.active;
  const on = toggled || action.kind === 'link';
  const label = action.kind === 'toggle' ? (action.active ? (action.activeLabel ?? action.label) : action.label) : action.label;
  const Icon = action.Icon;
  const cls = 'ey-dock__center-btn' + (on ? ' ey-dock__center-btn--on' : '');
  const inner = (
    <>
      <span className={'ey-dock__center-glow' + (on ? ' ey-dock__center-glow--on' : '')} aria-hidden="true" />
      <span className="ey-dock__center-core" aria-hidden="true">
        <Icon size={30} />
      </span>
      <span className={'ey-dock__center-label' + (on ? ' ey-dock__center-label--on' : '')}>{label}</span>
    </>
  );
  if (action.kind === 'link') {
    return (
      <Link
        href={action.href}
        prefetch={false}
        className={cls}
        aria-label={action.ariaLabel ?? label}
        onClick={() => navigator.vibrate?.(8)}
      >
        {inner}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        navigator.vibrate?.(12);
        action.onToggle();
      }}
      className={cls}
      aria-label={action.ariaLabel ?? label}
      aria-pressed={action.active}
    >
      {inner}
    </button>
  );
}
