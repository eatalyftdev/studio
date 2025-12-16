'use client';

import { Wrench } from 'lucide-react';

export default function MaintenancePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background text-center p-4">
      <Wrench className="h-24 w-24 mx-auto text-primary animate-pulse mb-8" />
      <h1 className="mt-8 text-5xl font-extrabold tracking-tighter sm:text-6xl md:text-7xl font-headline text-foreground">
        Under Maintenance
      </h1>
      <p className="max-w-[600px] mx-auto mt-4 text-lg md:text-xl text-muted-foreground font-body">
        Eatalyft is currently undergoing scheduled maintenance to improve your experience. We'll be back online shortly. Thank you for your patience!
      </p>
    </div>
  );
}
