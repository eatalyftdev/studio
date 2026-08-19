'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BorderAvatarProps {
  src?: string | null;
  alt?: string;
  fallback?: string;
  className?: string;
  imageClassName?: string;
  showVerification?: boolean;
}

export function BorderAvatar({
  src,
  alt = 'Profile avatar',
  fallback = 'U',
  className,
  imageClassName,
  showVerification = true,
}: BorderAvatarProps) {
  return (
    <div className={cn('relative w-fit', className)}>
      <Avatar className="ring-offset-background size-full ring-2 ring-teal-600 ring-offset-2 dark:ring-teal-400">
        {src && <AvatarImage src={src} alt={alt} className={cn('object-cover', imageClassName)} />}
        <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
          {fallback}
        </AvatarFallback>
      </Avatar>
      {showVerification && (
        <span
          className="absolute -bottom-1.5 -right-1.5 inline-flex size-4 items-center justify-center rounded-full bg-teal-600 dark:bg-teal-400"
          aria-label="Verified profile"
          title="Verified profile"
        >
          <CheckIcon className="size-3 text-white" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

const BorderAvatarDemo = () => (
  <div className="flex items-center justify-center px-4">
    <BorderAvatar
      className="size-10"
      src="https://images.shadcnspace.com/assets/profiles/user-2.jpg"
      alt="border avatar"
      fallback="HR"
    />
  </div>
);

export default BorderAvatarDemo;
