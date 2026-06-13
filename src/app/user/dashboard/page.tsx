'use client';

/**
 * EataLyft Horizon — User Dashboard.
 * Mobile-first design with iOS safe-area support, real-time wallet,
 * live ride tracking, recommendations, and offers — all synced from Firestore.
 */

import { useUser, useAuth } from '@/firebase';
import { useAuthV2 } from '@/hooks/use-auth-v2';
import { V2AuthBadge } from '@/components/auth/v2-auth-badge';
import { useRouter, usePathname } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useMemoFirebase } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useEffect, useState } from 'react';
import { useDoc } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useFCM } from '@/hooks/use-fcm';
import { MobileHeader } from '@/components/dashboard/mobile-header';
import { WelcomeHero } from '@/components/dashboard/welcome-hero';
import { LiveRideTracker } from '@/components/dashboard/live-ride-tracker';
import { EataPaySection } from '@/components/dashboard/eatapay-section';
import { RecommendedForYou } from '@/components/dashboard/recommended-for-you';
import { SupermarketsNearby } from '@/components/dashboard/supermarkets-nearby';
import { OffersBanner } from '@/components/dashboard/offers-banner';
import BottomNav from '@/components/bottom-nav';
import { ModuleGatedDashboard } from '@/components/dashboard/ModuleGatedDashboard';

// Superadmin check is handled server-side by is_superadmin() DB function — never hardcode UIDs

type Wallet = {
  balance: number;
  points: number;
};

type UserProfile = {
  firstName?: string;
  lastName?: string;
  role?: string;
};

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const { toast } = useToast();
  const authV2 = useAuthV2();
  useFCM();
  const [isCheckingRole, setIsCheckingRole] = useState(true);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const profileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);
  const { data: profile } = useDoc<UserProfile>(profileRef);

  useEffect(() => {
    if (isUserLoading) return;
    if (userError || !user) { router.replace('/user/login'); return; }
    // Superadmin check handled by middleware via Supabase profile role

    (async () => {
      if (!firestore) { setIsCheckingRole(false); return; }
      try {
        const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
        if (userDocSnap.exists()) {
          const role = userDocSnap.data().role || 'user';
          const roleRoutes: Record<string, string> = {
            admin: '/admin/dashboard',
            dispatch: '/dispatch/dashboard',
            agent: '/agent/dashboard',
            driver: '/driver/dashboard',
            vendor: '/vendor/dashboard',
            handyman: '/handyman/dashboard',
            nanny: '/nanny/dashboard',
            hotel_manager: '/hotel/dashboard',
            agency_manager: '/agency/dashboard',
            sub_agent: '/station/dashboard',
            creator: '/creator/dashboard',
            influencer: '/creator/dashboard',
            accountant: '/ledger/dashboard',
          };
          if (roleRoutes[role]) {
            router.replace(roleRoutes[role]);
            return;
          }
          if (!user.emailVerified && user.providerData.some(p => p.providerId === 'password')) {
            router.replace('/verify-email');
          }
        } else {
          toast({ variant: 'destructive', title: 'Profile setup required', description: 'Please complete your profile registration.' });
          router.replace('/user/signup');
        }
      } catch (err) {
        console.error('Dashboard role check failed:', err);
      } finally {
        setIsCheckingRole(false);
      }
    })();
  }, [user, isUserLoading, userError, router, firestore, auth, toast]);

  if (isUserLoading || isWalletLoading || isCheckingRole) return <LoadingSpinner />;
  if (!user) return null;

  const firstName = profile?.firstName || user.displayName?.split(' ')[0] || 'there';
  const balance = wallet?.balance ?? 0;

  return (
    <div className="flex min-h-screen-d flex-col bg-background text-foreground font-display">
      <MobileHeader walletBalance={balance} />

      {/* Mobile-first content with iOS safe-area aware bottom padding */}
      <main
        className="flex-1 px-5 pt-4 space-y-6 max-w-xl mx-auto w-full"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0) + 7rem)' }}
      >
        <WelcomeHero firstName={firstName} walletBalance={balance} />
        <LiveRideTracker />
        <EataPaySection balance={balance} />

        {/* Service cards — module-gated from Firestore */}
        <section>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Services</p>
          <ModuleGatedDashboard />
        </section>

        <RecommendedForYou />
        <SupermarketsNearby />
        <OffersBanner />

        <V2AuthBadge authV2={authV2} className="mx-auto" />

        <p className="text-center text-[8px] font-black uppercase tracking-[0.4em] text-muted-foreground/40 pt-4">
          EATALYFT HORIZON · Cameroon Mobility Grid
        </p>
      </main>

      <BottomNav />
    </div>
  );
}
