'use client';

import * as React from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SlideToConfirmButtonProps extends Omit<React.ComponentPropsWithoutRef<'div'>, 'children'> {
  label?: string;
  confirmedLabel?: string;
  onConfirm?: () => void | Promise<void>;
  autoResetDelay?: number;
  disabled?: boolean;
}

const SlideToConfirmButton = React.forwardRef<HTMLDivElement, SlideToConfirmButtonProps>(
  (
    {
      label = 'Slide to confirm',
      confirmedLabel = 'Confirmed',
      onConfirm,
      autoResetDelay = 3000,
      disabled = false,
      className,
      ...props
    },
    ref,
  ) => {
    const trackRef = React.useRef<HTMLDivElement>(null);
    const resetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isConfirmed, setIsConfirmed] = React.useState(false);
    const [maxDrag, setMaxDrag] = React.useState(200);
    const x = useMotionValue(0);

    React.useImperativeHandle(ref, () => trackRef.current as HTMLDivElement);

    React.useEffect(() => {
      const updateMaxDrag = () => {
        if (trackRef.current) setMaxDrag(Math.max(0, trackRef.current.clientWidth - 56));
      };
      updateMaxDrag();
      if (!trackRef.current || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(updateMaxDrag);
      observer.observe(trackRef.current);
      return () => observer.disconnect();
    }, []);

    React.useEffect(() => () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    }, []);

    const fillWidth = useTransform(x, [0, maxDrag], [48, maxDrag + 48]);
    const textOpacity = useTransform(x, [0, Math.max(1, maxDrag * 0.6)], [1, 0]);

    const handleDragEnd = () => {
      if (disabled || isConfirmed) return;
      const currentX = x.get();
      if (currentX >= maxDrag * 0.85) {
        x.set(maxDrag);
        setIsConfirmed(true);
        void onConfirm?.();
        if (autoResetDelay > 0) {
          resetTimerRef.current = setTimeout(() => {
            setIsConfirmed(false);
            x.set(0);
          }, autoResetDelay);
        }
      } else {
        x.set(0);
      }
    };

    return (
      <div
        ref={trackRef}
        aria-disabled={disabled}
        className={cn(
          'relative inline-flex h-14 w-full max-w-80 select-none items-center overflow-hidden rounded-full border border-border bg-background p-1',
          disabled && 'cursor-not-allowed opacity-60',
          className,
        )}
        {...props}
      >
        <AnimatePresence mode="wait">
          {isConfirmed ? (
            <motion.div
              key="confirmed"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 flex h-full w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              <ShieldCheck className="size-5" aria-hidden="true" />
              <span>{confirmedLabel}</span>
            </motion.div>
          ) : (
            <React.Fragment key="track">
              <motion.div
                style={{ width: fillWidth }}
                className="pointer-events-none absolute bottom-1 left-1 top-1 z-0 rounded-full bg-teal-400/20"
              />
              <motion.span
                style={{ opacity: textOpacity }}
                className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center pl-6 text-xs font-medium tracking-wide text-muted-foreground sm:text-sm"
              >
                {label}
              </motion.span>
              <motion.button
                type="button"
                aria-label={label}
                disabled={disabled}
                style={{ x }}
                drag={disabled ? false : 'x'}
                dragConstraints={{ left: 0, right: maxDrag }}
                dragElastic={0.05}
                dragMomentum={false}
                onDragEnd={handleDragEnd}
                whileHover={disabled ? undefined : { scale: 1.05 }}
                whileTap={disabled ? undefined : { scale: 0.98 }}
                className="relative z-10 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md disabled:cursor-not-allowed"
              >
                <ArrowRight className="size-5" aria-hidden="true" />
              </motion.button>
            </React.Fragment>
          )}
        </AnimatePresence>
      </div>
    );
  },
);

SlideToConfirmButton.displayName = 'SlideToConfirmButton';

export { SlideToConfirmButton, type SlideToConfirmButtonProps };

export default function SlideToConfirmButtonDemo() {
  return <SlideToConfirmButton label="Slide to confirm order" confirmedLabel="Payment Confirmed!" />;
}
