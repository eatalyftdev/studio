import RippleSpinner from '@/components/shadcn-space/spinner/spinner-09';

export default function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center bg-background px-6" role="status" aria-live="polite">
      <RippleSpinner size="lg" className="text-primary" />
      <span className="sr-only">Loading page</span>
    </div>
  );
}
