'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, ArrowRight, Home, LayoutDashboard, SearchX } from 'lucide-react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Button } from '@/components/ui/button';
import { useFirestore, useUser } from '@/firebase';

const ROLE_ROUTES: Record<string, { href: string; label: string }> = {
  admin: { href: '/admin/dashboard', label: 'Admin dashboard' },
  dispatch: { href: '/dispatch/dashboard', label: 'Dispatch dashboard' },
  agent: { href: '/agent/dashboard', label: 'Agent dashboard' },
  driver: { href: '/driver/dashboard', label: 'Driver dashboard' },
  vendor: { href: '/vendor/dashboard', label: 'Partner dashboard' },
  handyman: { href: '/handyman/dashboard', label: 'Handyman dashboard' },
  nanny: { href: '/nanny/dashboard', label: 'Care dashboard' },
  hotel_manager: { href: '/hotel/dashboard', label: 'Hotel dashboard' },
  agency_manager: { href: '/agency/dashboard', label: 'Agency dashboard' },
  sub_agent: { href: '/station/dashboard', label: 'Station dashboard' },
  creator: { href: '/creator/dashboard', label: 'Creator dashboard' },
  influencer: { href: '/creator/dashboard', label: 'Creator dashboard' },
  accountant: { href: '/ledger/dashboard', label: 'Finance dashboard' },
};

export default function NotFound() {
  const router = useRouter();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const [destination, setDestination] = useState('/');
  const [destinationLabel, setDestinationLabel] = useState('Back to homepage');

  useEffect(() => {
    if (isUserLoading) return;
    if (!user) {
      setDestination('/');
      setDestinationLabel('Back to homepage');
      return;
    }

    setDestination('/user/dashboard');
    setDestinationLabel('Open your dashboard');

    if (!firestore) return;
    getDoc(doc(firestore, 'users', user.uid)).then(snapshot => {
      const role = snapshot.exists() ? snapshot.data().role : undefined;
      const route = role ? ROLE_ROUTES[role] : undefined;
      if (route) {
        setDestination(route.href);
        setDestinationLabel(route.label);
      }
    }).catch(() => undefined);
  }, [firestore, isUserLoading, user]);

  const isAuthenticated = Boolean(user);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteNav />
      <main className="relative flex flex-1 items-center overflow-hidden px-4 py-16 md:py-24">
        <div className="pointer-events-none absolute -left-24 top-12 size-72 rounded-full bg-brand/10 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-12 size-72 rounded-full bg-foreground/5 blur-3xl" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="hidden min-h-[390px] overflow-hidden rounded-[2.5rem] bg-foreground p-10 text-background shadow-2xl lg:flex lg:flex-col lg:justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-[0.28em] text-brand">EataLyft network</span>
              <SearchX className="size-7 text-background/60" />
            </div>
            <div>
              <p className="text-8xl font-black tracking-[-0.08em] text-background">404</p>
              <p className="mt-4 max-w-sm text-lg font-semibold leading-relaxed text-background/70">This stop is outside the current service map. Your active EataLyft services are still one tap away.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] font-black uppercase tracking-widest text-background/60">
              <span className="rounded-full border border-background/15 px-3 py-2">Bus</span>
              <span className="rounded-full border border-background/15 px-3 py-2">Hotel</span>
              <span className="rounded-full border border-background/15 px-3 py-2">Care</span>
              <span className="rounded-full border border-background/15 px-3 py-2">Agent</span>
              <span className="rounded-full border border-background/15 px-3 py-2">EataPay</span>
            </div>
          </div>

          <div className="mx-auto w-full max-w-xl rounded-[2.5rem] border border-border bg-card p-7 shadow-xl shadow-black/5 md:p-12">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-brand/10 text-brand"><SearchX className="size-7" /></div>
            <p className="mt-8 text-xs font-black uppercase tracking-[0.28em] text-brand">Route not found</p>
            <h1 className="mt-3 text-4xl font-black tracking-[-0.05em] text-foreground md:text-6xl">Let’s get you back on track.</h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground md:text-lg">The page you requested is unavailable or has moved. {isAuthenticated ? 'Your role dashboard is ready with the services available to you.' : 'Explore the active EataLyft services from the homepage.'}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" className="h-14 rounded-2xl bg-brand px-6 font-black uppercase tracking-widest text-brand-fg hover:bg-brand-hover" onClick={() => router.push(destination)}>
                {isAuthenticated ? <LayoutDashboard className="mr-2 size-4" /> : <Home className="mr-2 size-4" />}
                {destinationLabel}
                <ArrowRight className="ml-2 size-4" />
              </Button>
              <Button size="lg" variant="outline" className="h-14 rounded-2xl px-6 font-black uppercase tracking-widest" onClick={() => router.back()}>
                <ArrowLeft className="mr-2 size-4" /> Go back
              </Button>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}