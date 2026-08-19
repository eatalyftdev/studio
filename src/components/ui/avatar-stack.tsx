'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export interface AvatarStackItem {
  name: string;
  src?: string | null;
  fallback?: string;
}

interface AvatarStackProps {
  avatars: AvatarStackItem[];
  max?: number;
  className?: string;
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
}

export function AvatarStack({ avatars, max = 4, className }: AvatarStackProps) {
  const visible = avatars.slice(0, max);
  const overflow = Math.max(0, avatars.length - max);

  return (
    <div className={cn('flex items-center pl-2', className)} aria-label={`${avatars.length} customer reviews`}>
      {visible.map((avatar, index) => (
        <Avatar
          key={`${avatar.name}-${index}`}
          className={cn(
            'size-9 border-2 border-background bg-muted shadow-sm transition-transform hover:-translate-y-0.5 sm:size-10',
            index > 0 && '-ml-2',
          )}
        >
          {avatar.src && <AvatarImage src={avatar.src} alt={avatar.name} className="object-cover" />}
          <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
            {avatar.fallback ?? getInitials(avatar.name)}
          </AvatarFallback>
        </Avatar>
      ))}
      {overflow > 0 && (
        <div className="-ml-2 flex size-9 items-center justify-center rounded-full border-2 border-background bg-muted text-xs font-semibold text-foreground shadow-sm sm:size-10">
          +{overflow}
        </div>
      )}
    </div>
  );
}
