'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

type Size = 'xs' | 'sm' | 'md' | 'lg';

const sizeMap: Record<Size, { wrap: string; icon: number }> = {
  xs: { wrap: 'h-3.5 w-3.5', icon: 8 },
  sm: { wrap: 'h-4 w-4',     icon: 10 },
  md: { wrap: 'h-5 w-5',     icon: 12 },
  lg: { wrap: 'h-6 w-6',     icon: 14 },
};

interface VerifiedBadgeProps {
  size?: Size;
  className?: string;
}

export function VerifiedBadge({ size = 'sm', className }: VerifiedBadgeProps) {
  const s = sizeMap[size];
  return (
    <span
      title="Verified account"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-blue-500 text-white',
        s.wrap,
        className,
      )}
    >
      <Check strokeWidth={3} style={{ width: s.icon, height: s.icon }} />
    </span>
  );
}
