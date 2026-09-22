'use client';

/**
 * Realtor workspace shell (Phase: realtor panel).
 * Guard: signed-in + `realtors/{uid}` doc, status active (else /realtor/pending).
 * Desktop sidebar (md+) + mobile bottom pill — same language as agent panel.
 */
import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import {
  Home, Building2, Inbox, CalendarCheck, User as UserIcon, Plus, LayoutDashboard,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import type { ReactNode } from 'react';
import { useState, useEffect } from 'react';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';

const navItems = [
  { href: '/realtor/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/realtor/listings', label: 'Listings', icon: Building2 },
  { href: '/realtor/inquiries', label: 'Inbox', icon: Inbox },
  { href: '/realtor/viewings', label: 'Viewings', icon: CalendarCheck },
  { href: '/realtor/profile', label: 'Profile', icon: UserIcon },
];

export default function RealtorLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [checking, setChecking] = useState(true);
  const [isRealtor, setIsRealtor] = useState(false);

  const isAuthPage = pathname === '/realtor/login';
  const isPendingPage = pathname === '/realtor/pending';
  const isLanding = pathname === '/realtor';

  const realtorRef = useMemoFirebase(
    () => (user && firestore ? doc(firestore, 'realtors', user.uid) : null),
    [user, firestore],
  );
  const { data: realtor } = useDoc<Record<string, unknown>>(realtorRef);

  useEffect(() => {
    if (isUserLoading) return;
    if (isAuthPage || isLanding) {
      setChecking(false);
      if (user && isAuthPage) router.replace('/realtor/dashboard');
      return;
    }
    if (!user) {
      router.replace('/realtor/login');
      setChecking(false);
      return;
    }
    if (!firestore) return; // re-run when initialised
    if (realtor === undefined) return; // doc still loading
    if (!realtor) {
      setIsRealtor(false);
      setChecking(false);
      return;
    }
    setIsRealtor(true);
    const status = String((realtor as Record<string, unknown>).status ?? 'active');
    if (status !== 'active' && !isPendingPage) router.replace('/realtor/pending');
    if (status === 'active' && isPendingPage) router.replace('/realtor/dashboard');
    setChecking(false);
  }, [user, isUserLoading, firestore, realtor, router, isAuthPage, isLanding, isPendingPage]);

  if (isAuthPage || isPendingPage || isLanding) {
    return <main>{children}</main>;
  }
  if (isUserLoading || checking) return <LoadingSpinner />;
  if (!isRealtor) return notFound();

  return (
    <>
      <Head>
        <link rel="manifest" href="/realtor-manifest.json" />
        <meta name="theme-color" content="#07120D" />
      </Head>
      <div className="flex min-h-dvh bg-background font-display text-foreground">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-72 flex-col border-r border-border/50 bg-secondary/30 p-6 md:flex">
          <button onClick={() => router.push('/realtor/dashboard')} className="mb-10 flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-600 shadow-lg shadow-emerald-600/20">
              <Home className="text-white" size={24} />
            </div>
            <span className="text-xl font-black uppercase tracking-tighter">Realty Pro</span>
          </button>
          <nav className="flex-1 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex h-12 w-full items-center gap-4 rounded-xl px-4 text-[10px] font-black uppercase tracking-[0.2em] transition-all',
                  pathname.startsWith(item.href)
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                <item.icon size={18} />
                {item.label}
              </Link>
            ))}
            <Link
              href="/realtor/listings/new"
              className="mt-4 flex h-12 w-full items-center gap-4 rounded-xl border border-emerald-600/20 bg-emerald-600/10 px-4 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-600 transition-all hover:bg-emerald-600/20"
            >
              <Plus size={18} />
              New listing
            </Link>
          </nav>
        </aside>

        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto pb-28 md:pb-8">{children}</div>
          {/* Mobile bottom pill */}
          <nav className="fixed inset-x-0 bottom-[max(1rem,calc(env(safe-area-inset-bottom,0px)+1rem))] z-50 mx-auto flex max-w-lg justify-center px-4 md:hidden" aria-label="Realtor">
            <div className="pointer-events-auto flex h-20 w-full items-center justify-around rounded-[2.5rem] border border-border/50 bg-background/80 p-2.5 shadow-2xl backdrop-blur-2xl">
              {navItems.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    className={cn(
                      'flex h-full flex-1 flex-col items-center justify-center gap-1.5 transition-all',
                      active ? 'scale-110 text-emerald-600' : 'text-muted-foreground opacity-60',
                    )}
                  >
                    <span className={cn('rounded-2xl p-2.5', active && 'bg-emerald-600/10 shadow-inner')}>
                      <item.icon size={20} className={cn(active && 'stroke-[2.5px]')} />
                    </span>
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </main>
      </div>
    </>
  );
}
