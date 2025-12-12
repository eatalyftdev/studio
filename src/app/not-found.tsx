'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ServerCrash } from 'lucide-react';
import Header from '@/components/header';
import Footer from '@/components/footer';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 flex items-center justify-center bg-background text-center py-16 lg:py-24">
        <div className="container mx-auto px-4">
          <ServerCrash className="h-24 w-24 mx-auto text-destructive animate-bounce" />
          <h1 className="mt-8 text-5xl font-extrabold tracking-tighter sm:text-6xl md:text-7xl font-headline text-foreground">
            404 - Page Not Found
          </h1>
          <p className="max-w-[600px] mx-auto mt-4 text-lg md:text-xl text-muted-foreground font-body">
            Oops! The page you are looking for does not exist, has been moved, or you do not have permission to view it.
          </p>
          <div className="mt-8">
            <Button asChild size="lg">
              <Link href="/">Return to Homepage</Link>
            </Button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
