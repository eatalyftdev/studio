'use client';

/**
 * EataLyft — User Dashboard (redesigned).
 * Matches the reference design: promo carousel → service grid → quick ride →
 * wallet card → stats row → track parcel + popular routes.
 * All data is live from Firestore. Module visibility controlled by admin panel.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useFCM } from '@/hooks/use-fcm';
import LoadingSpinner from '@/components/loading-spinner';
import { MobileHeader } from '@/components/dashboard/mobile-header';
import { DesktopHeader } from '@/components/dashboard/desktop-header';
import { PromoCarousel } from '@/components/dashboard/promo-carousel';
import { ServiceGrid } from '@/components/dashboard/service-grid';
import { WalletCardNew } from '@/components/dashboard/wallet-card-new';
import { StatsRow } from '@/components/dashboard/stats-row';
import { BottomSection } from '@/components/dashboard/bottom-section';
import { PopularShops } from '@/components/dashboard/popular-shops';
import BottomNav from '@/components/bottom-nav';

type Wallet = { balance: number; points: number };

const ROLE_ROUTES: Record<string, string> = {
  admin:          '/admin/dashboard',
  dispatch:       '/dispatch/dashboard',
  agent:          '/agent/dashboard',
  driver:         '/driver/dashboard',
  vendor:         '/vendor/dashboard',
  handyman:       '/handyman/dashboard',
  nanny:          '/nanny/dashboard',
  hotel_manager:  '/hotel/dashboard',
  agency_manager: '/agency/dashboard',
  sub_agent:      '/station/dashboard',
  creator:        '/creator/dashboard',
  influencer:     '/creator/dashboard',
  accountant:     '/ledger/dashboard',
};

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router   = useRouter();
  const firestore = useFirestore();
  useFCM();

  const [checking, setChecking] = useState(true);

  const walletRef = useMemoFirebase(() =>
    (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
    [firestore, user]);

  const { data: wallet, isLoading: walletLoading } = useDoc<Wallet>(walletRef);

  // Auth + role guard
  useEffect(() => {
    if (isUserLoading) return;
    if (userError || !user) { router.replace('/login'); return; }

    (async () => {
      if (!firestore) { setChecking(false); return; }
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        if (snap.exists()) {
          const role = snap.data().role || 'user';
          if (ROLE_ROUTES[role]) { router.replace(ROLE_ROUTES[role]); return; }
          if (!user.emailVerified && user.providerData.some(p => p.providerId === 'password')) {
            router.replace('/verify-email'); return;
          }
        }
        // No Firestore doc → new user, stay on dashboard (doc will be created)
      } catch { /* non-fatal */ }
      finally { setChecking(false); }
    })();
  }, [user, isUserLoading, userError, router, firestore]);

  if (isUserLoading || walletLoading || checking) return <LoadingSpinner />;
  if (!user) return null;

  const balance = wallet?.balance ?? 0;

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ backgroundColor: '#F6F6F8' }}
    >
      <MobileHeader walletBalance={balance} />
      <DesktopHeader walletBalance={balance} />

      <main
        className="mx-auto w-full max-w-xl flex-1 space-y-3 px-3 pb-32 pt-3 sm:px-5 lg:max-w-7xl lg:space-y-6 lg:px-8 lg:pb-12 lg:pt-8 xl:px-10"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6rem)' }}
      >
        <div className="lg:grid lg:grid-cols-12 lg:gap-6">
          <section className="space-y-3 lg:col-span-8 lg:space-y-6" aria-label="Dashboard overview">
            <PromoCarousel />
            <ServiceGrid />
            <BottomSection />
          </section>

          <aside className="mt-3 space-y-3 lg:col-span-4 lg:mt-0 lg:space-y-6" aria-label="Wallet and account summary">
            <WalletCardNew balance={balance} />
            <StatsRow />
            <PopularShops />
          </aside>
        </div>
      </main>

      {/* Bottom navigation */}
      <BottomNav />
    </div>
  );
}
