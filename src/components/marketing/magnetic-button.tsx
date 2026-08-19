'use client';

import { useRef, type MouseEventHandler, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

/**
 * Magnetic button — pulls slightly toward the cursor using motion values
 * OUTSIDE the React render cycle (no useState; no re-renders on hover).
 */
export function MagneticButton({
  children,
  className = '',
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 100, damping: 20 });
  const sy = useSpring(y, { stiffness: 100, damping: 20 });
  const tx = useTransform(sx, (v) => v * 0.3);
  const ty = useTransform(sy, (v) => v * 0.3);

  return (
    <motion.button
      ref={ref}
      style={{ x: tx, y: ty }}
      whileTap={{ scale: 0.97 }}
      className={className}
      type="button"
      onClick={onClick}
      onMouseMove={(e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        x.set(e.clientX - (r.left + r.width / 2));
        y.set(e.clientY - (r.top + r.height / 2));
      }}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.button>
  );
}
