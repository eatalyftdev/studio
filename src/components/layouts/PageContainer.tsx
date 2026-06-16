import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

interface PageContainerProps {
  children: ReactNode;
  className?: string;
  narrow?: boolean;
}

/**
 * PageContainer — universal responsive page wrapper.
 * Applies consistent max-width, horizontal centering, and
 * responsive padding across all panels.
 */
export function PageContainer({ children, className, narrow = false }: PageContainerProps) {
  return (
    <div
      className={cn(
        'w-full mx-auto overflow-x-hidden',
        narrow ? 'max-w-3xl' : 'max-w-screen-2xl',
        'px-4 sm:px-6 lg:px-8 py-4 md:py-6 lg:py-8',
        className,
      )}
    >
      {children}
    </div>
  );
}

export default PageContainer;
