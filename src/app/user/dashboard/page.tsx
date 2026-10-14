'use client';

/**
 * EataLyft — User Dashboard (redesigned).
 * Matches the reference design: promo carousel → service grid → quick ride →
 * wallet card → stats row → track parcel + popular routes.
 * All data is live from Firestore. Module visibility controlled by admin panel.
 *
 * NOTE (Task 1 consolidation): the "Esse Shop" popular-shops row was removed —
 * its destinations (/shop, /shop/[id]) were consolidated into /vendor and no
 * customer storefront replaces them yet.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { getDashboardForRole, getLoginForRole } from '@/lib/route-policy';
import { KycStatusBanner } from '@/components/kyc/KycStatusBanner';
import { useFCM } from '@/hooks/use-fcm';
import LoadingSpinner from '@/components/loading-spinner';
import { DashboardShell } from '@/components/dashboard/shell';
import { PromoCarousel } from '@/components/dashboard/promo-carousel';
import { PromoDealsCarousel } from '@/components/dashboard/promo-deals-carousel';
import { ServiceGrid } from '@/components/dashboard/service-grid';
import { WalletCardNew } from '@/components/dashboard/wallet-card-new';
import { StatsRow } from '@/components/dashboard/stats-row';
import { BottomSection } from '@/components/dashboard/bottom-section';

type Wallet = { balance: number; points: number };
type KycState = { kycStatus?: string; rejectionReason?: string | null };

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

  // KYC status is mirrored to users/{uid} by the KYC service
  // (syncFirestoreUser); drives the verification banner below.
  const kycRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'users', user.uid) : null),
    [firestore, user],
  );
  const { data: kycDoc } = useDoc<KycState>(kycRef);

  // Auth + role guard (single policy module — no hardcoded role map here).
  useEffect(() => {
    if (isUserLoading) return;
    if (userError || !user) { router.replace(getLoginForRole('user')); return; }

    (async () => {
      if (!firestore) { setChecking(false); return; }
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        if (snap.exists()) {
          const role = snap.data().role || 'user';
          const target = getDashboardForRole(role);
          if (target !== '/user/dashboard') { router.replace(target); return; }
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
    <DashboardShell>
      <div className="mx-auto w-full max-w-xl space-y-3 px-4 pt-4 pb-4 sm:px-6">
        {/* 1. Hero promo carousel */}
        <PromoCarousel />

        {/* 2. Service grid (2×2) + quick ride banner */}
        <ServiceGrid />

          {/* 3. EataPay wallet card */}
          <WalletCardNew balance={balance} />

          {/* 3b. Promo & deals strip */}
          <PromoDealsCarousel />

          {/* 3b. KYC / verification status */}
          {kycDoc?.kycStatus && kycDoc.kycStatus !== 'approved' && (
            <KycStatusBanner kycStatus={kycDoc.kycStatus} rejectionReason={kycDoc.rejectionReason ?? null} />
          )}

        {/* 4. Monthly stats */}
        <StatsRow />

          {/* 5. Track parcel + popular routes */}
          <BottomSection />
      </div>
    </DashboardShell>
  );
}
