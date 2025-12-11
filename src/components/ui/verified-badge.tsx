'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <div className={cn("h-5 w-5 rounded-full bg-blue-500 text-white flex items-center justify-center", className)}>
      <Check className="h-3.5 w-3.5" />
    </div>
  );
}
