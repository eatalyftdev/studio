'use client';

export default function LoadingSpinner() {
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background">
      <div className="w-full max-w-md flex flex-col items-center space-y-4">
        <h1 className="text-5xl font-headline font-bold text-primary animate-pulse">Eatalyft</h1>
        <p className="mt-2 text-lg font-mono text-muted-foreground">
          Initializing Ecosystem...
        </p>
      </div>
    </div>
  );
}
