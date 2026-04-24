'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Home } from 'lucide-react';

export default function ServiceUnavailablePage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div className="flex justify-center">
          <div className="size-24 rounded-3xl bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="size-12 text-destructive" />
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl font-black uppercase tracking-tighter text-foreground">
            Service Temporarily Unavailable
          </h1>
          <p className="text-muted-foreground font-medium leading-relaxed">
            This service is currently disabled by the platform team. Please check back later or contact support if you believe this is an error.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="h-12 px-8 rounded-2xl font-black uppercase tracking-widest text-[11px] gap-2 shadow-lg shadow-primary/20">
            <Link href="/">
              <Home className="size-4" />
              Return Home
            </Link>
          </Button>
        </div>

        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground opacity-40">
          EATALYFT HORIZON — OPERATIONAL STATUS
        </p>
      </div>
    </div>
  );
}
