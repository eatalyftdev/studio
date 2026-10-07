import { Loader2 } from 'lucide-react';

/**
 * Admin panel loading state. Shown while any /admin/* route loads — a visible
 * message, never a blank screen or a bare spinner with no context.
 */
export default function AdminLoading() {
  return (
    <div
      className="flex min-h-[40vh] flex-1 items-center justify-center bg-background"
      role="status"
      aria-label="Loading admin panel"
    >
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          Loading admin panel
        </p>
      </div>
    </div>
  );
}
