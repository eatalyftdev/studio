'use client';

/**
 * MotionButton — the single animated button system (Phase 1).
 *
 * Wraps `buttonVariants` with one Framer Motion interaction language:
 * hover lift (-1px + brand glow), press 0.97, shimmer sweep on primary CTAs,
 * arrow slide on `arrow` buttons, tap ripple, and loading/success/error states.
 *
 * Rules: transform + opacity only, 100–200ms ease-out (never >300ms),
 * `prefers-reduced-motion` degrades to fades, 44px minimum tap target for
 * default/lg/icon sizes, full disabled semantics (no motion, no pointer).
 */
import * as React from 'react';
import { AnimatePresence, motion, useAnimation, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import type { VariantProps } from 'class-variance-authority';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type BaseVariant = VariantProps<typeof buttonVariants>['variant'];
type BaseSize = VariantProps<typeof buttonVariants>['size'];

export interface MotionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>,
    VariantProps<typeof buttonVariants> {
  children: React.ReactNode;
  /** Show inline spinner; width locked via invisible sizer so labels never jump. */
  loading?: boolean;
  /** Temporary success morph (checkmark). Parent flips it back via onAnimationComplete or timeout. */
  success?: boolean;
  /** Triggers a subtle horizontal shake once (keyed by value changes). */
  errorKey?: string | number;
  /** Sliding arrow affordance for "go" buttons. */
  arrow?: boolean;
  /** Tap ripple (mobile-friendly). On by default, off under reduced motion. */
  ripple?: boolean;
}

interface Ripple {
  id: number;
  x: number;
  y: number;
  size: number;
}

let rippleId = 0;

export const MotionButton = React.forwardRef<HTMLButtonElement, MotionButtonProps>(
  (
    {
      className,
      variant,
      size,
      children,
      loading = false,
      success = false,
      errorKey,
      arrow = false,
      ripple = true,
      disabled,
      onPointerDown,
      onDrag: _onDrag,
      onDragStart: _onDragStart,
      onDragEnd: _onDragEnd,
      // These animation handlers conflict with Framer Motion's HTMLMotionProps
      // signatures (they accept AnimationDefinition, not DOM events). Pull them
      // out of `...props` so they don't break the motion.button spread.
      onAnimationStart: _onAnimationStart,
      onAnimationEnd: _onAnimationEnd,
      onAnimationIteration: _onAnimationIteration,
      onTransitionStart: _onTransitionStart,
      onTransitionEnd: _onTransitionEnd,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const reduceMotion = useReducedMotion();
    const [ripples, setRipples] = React.useState<Ripple[]>([]);
    const controls = useAnimation();
    const prevErrorKey = React.useRef(errorKey);

    // Error state: one subtle shake per errorKey change (transform only, 200ms).
    React.useEffect(() => {
      if (errorKey !== undefined && errorKey !== prevErrorKey.current) {
        prevErrorKey.current = errorKey;
        if (!reduceMotion && !disabled && !loading) {
          controls.start({ x: [0, -5, 5, -3, 3, 0], transition: { duration: 0.2, ease: 'easeOut' } });
        }
      }
    }, [errorKey, reduceMotion, disabled, loading, controls]);

    const isDisabled = disabled || loading;
    const motionOff = reduceMotion || isDisabled;
    const isIconSize = size === 'icon' || size === 'icon-sm' || size === 'icon-lg';
    const isPrimary = variant === 'primary' || variant === 'default';

    const spawnRipple = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!ripple || motionOff) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const rippleSize = Math.max(rect.width, rect.height) * 2;
      const id = ++rippleId;
      setRipples((r) => [
        ...r,
        { id, x: e.clientX - rect.left - rippleSize / 2, y: e.clientY - rect.top - rippleSize / 2, size: rippleSize },
      ]);
      window.setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 320);
    };

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        onPointerDown={(e) => {
          spawnRipple(e);
          onPointerDown?.(e);
        }}
        // Interaction language: lift + glow on hover, press-in on tap.
        whileHover={motionOff ? undefined : { y: -1, transition: { duration: 0.15, ease: 'easeOut' } }}
        whileTap={motionOff ? undefined : { scale: 0.97, transition: { duration: 0.1, ease: 'easeOut' } }}
        animate={controls}
        className={cn(
          buttonVariants({ variant, size }),
          'group/mbtn relative overflow-hidden',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          // 44px minimum tap target (link + xs stay compact by design).
          !isIconSize && size !== 'xs' && size !== 'sm' && 'min-h-[44px]',
          isIconSize && 'min-h-[44px] min-w-[44px]',
          // Hover glow (brand) — opacity-animated overlay, transform/opacity only.
          !motionOff && !isIconSize && 'hover:shadow-glow-brand',
          variant === 'link' && 'h-auto min-h-0 px-0',
          className,
        )}
        {...props}
      >
        {/* Shimmer sweep on primary CTAs (transform-only, hover-triggered). */}
        {isPrimary && !motionOff && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-200 ease-out group-hover/mbtn:translate-x-full"
          />
        )}

        {/* Tap ripples (transform + opacity, cleaned up after 320ms). */}
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-full bg-white/30"
            style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
            initial={{ scale: 0, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
          />
        ))}

        {/* Width-locked content: invisible sizer reserves space, overlay swaps state. */}
        <span className="grid items-center justify-items-center">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 flex items-center gap-2">
            {children}
            {arrow && <ArrowRight className="size-4" aria-hidden="true" />}
          </span>
          <span className="col-start-1 row-start-1 flex items-center gap-2">
            <AnimatePresence mode="wait" initial={false}>
              {loading ? (
                <motion.span
                  key="loading"
                  className="flex items-center gap-2"
                  initial={motionOff ? { opacity: 0 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  {children}
                </motion.span>
              ) : success ? (
                <motion.span
                  key="success"
                  className="flex items-center gap-2"
                  initial={motionOff ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <Check className="size-4" aria-hidden="true" />
                  {children}
                </motion.span>
              ) : (
                <motion.span
                  key="idle"
                  className="flex items-center gap-2"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                >
                  {children}
                  {arrow && (
                    <ArrowRight
                      className="size-4 transition-transform duration-200 ease-out group-hover/mbtn:translate-x-1"
                      aria-hidden="true"
                    />
                  )}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </span>
      </motion.button>
    );
  },
);
MotionButton.displayName = 'MotionButton';

export default MotionButton;
