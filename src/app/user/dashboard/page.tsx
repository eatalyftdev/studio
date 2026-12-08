'use client';

/**
 * EataLyft — User Dashboard (premium rebuild).
 * Mobile order: greeting > wallet card > promo feed > services > live
 * activity > dock space. Web/tablet: same column, wider + stat tiles.
 * Every widget reads live data with its own loading/error state; all art is
 * the asset pack (no stock photos, no emoji, no sample figures).
 */
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { getDashboardForRole, getLoginForRole } from '@/lib/route-policy';
import { KycStatusBanner } from '@/components/kyc/KycStatusBanner';
import { useFCM } from '@/hooks/use-fcm';
import LoadingSpinner from '@/components/loading-spinner';
import { DashboardShell } from '@/components/dashboard/shell';
import { UserGreeting } from '@/components/dashboard/user-greeting';
import { UserWalletCard } from '@/components/dashboard/user-wallet-card';
import { PromoFeedCarousel } from '@/components/dashboard/promo-feed-carousel';
import { ServiceCards } from '@/components/dashboard/service-cards';
import { BoxoDashboardSection } from '@/components/dashboard/boxo-dashboard-section';
import { LiveActivity } from '@/components/dashboard/live-activity';
import { StatTiles } from '@/components/dashboard/stat-tiles';
import { ReceiptDrawer } from '@/components/dashboard/receipt-drawer';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import { mapActivityItem, type ActivityViewItem } from '@/lib/activity';

type Wallet = { balance: number; points: number };
type KycState = { kycStatus?: string; rejectionReason?: string | null };
type Profile = { firstName?: string; displayName?: string };

function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const online = useOnline();
  useFCM();

  const [checking, setChecking] = useState(true);
  const [receipt, setReceipt] = useState<ActivityViewItem | null>(null);

  const walletRef = useMemoFirebase(() => (firestore && user ? doc(firestore, 'wallets', user.uid) : null), [
    firestore,
    user,
  ]);
  const { data: wallet, isLoading: walletLoading } = useDoc<Wallet>(walletRef);

  // KYC status is mirrored to users/{uid} by the KYC service.
  const kycRef = useMemoFirebase(() => (firestore && user ? doc(firestore, 'users', user.uid) : null), [firestore, user]);
  const { data: kycDoc } = useDoc<KycState>(kycRef);

  const profileRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'users', user.uid) : null),
    [firestore, user],
  );
  const { data: profile } = useDoc<Profile>(profileRef);

  const { activities, isLoading: activitiesLoading } = useUserNotifications(user?.uid);

  // Auth + role guard (single policy module — no hardcoded role map here).
  useEffect(() => {
    if (isUserLoading) return;
    if (userError || !user) {
      router.replace(getLoginForRole('user'));
      return;
    }
    (async () => {
      if (!firestore) {
        setChecking(false);
        return;
      }
      try {
        const snap = await getDoc(doc(firestore, 'users', user.uid));
        if (snap.exists()) {
          const role = snap.data().role || 'user';
          const target = getDashboardForRole(role);
          if (target !== '/user/dashboard') {
            router.replace(target);
            return;
          }
          if (!user.emailVerified && user.providerData.some((p) => p.providerId === 'password')) {
            router.replace('/verify-email');
            return;
          }
        }
        // No Firestore doc → new user, stay on dashboard (doc will be created)
      } catch {
        /* non-fatal */
      } finally {
        setChecking(false);
      }
    })();
  }, [user, isUserLoading, userError, router, firestore]);

  const feedItems = useMemo<ActivityViewItem[]>(
    () =>
      (activities ?? []).map((a) =>
        mapActivityItem({
          id: a.id,
          type: a.type,
          title: a.title,
          subtitle: a.subtitle,
          amount: a.amount,
          status: a.status,
          timestampMs: a.timestamp.getTime(),
          relatedId: a.relatedId,
        }),
      ),
    [activities],
  );

  // Auth gate only: data loads beneath the chrome with per-widget skeletons,
  // so client-side navigation never flashes a full-screen splash.
  if (isUserLoading || checking) return <LoadingSpinner />;
  if (!user) return null;

  const balance = wallet?.balance ?? 0;
  const firstTx = feedItems[0];
  const firstName =
    profile?.firstName || profile?.displayName || user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'there';

  return (
    <DashboardShell>
      <div className="mx-auto w-full max-w-xl space-y-4 px-4 pt-4 sm:px-6 lg:max-w-4xl" style={{ paddingBottom: 'var(--ey-dock-space, 6rem)' }}>
        <UserGreeting firstName={firstName} kycStatus={kycDoc?.kycStatus} />

        <UserWalletCard
          balanceMinor={balance}
          loading={walletLoading}
          online={online}
          kycStatus={kycDoc?.kycStatus}
          lastTx={
            firstTx && firstTx.amountXaf !== null
              ? { amountXaf: firstTx.amountXaf, credit: firstTx.credit, label: firstTx.title, atMs: firstTx.timestampMs }
              : null
          }
        />

        <PromoFeedCarousel />

        <BoxoDashboardSection />

        <StatTiles items={feedItems} />

        <ServiceCards />

        <LiveActivity items={feedItems} loading={activitiesLoading} onOpen={setReceipt} />

        {kycDoc?.kycStatus && kycDoc.kycStatus !== 'approved' && (
          <KycStatusBanner kycStatus={kycDoc.kycStatus} rejectionReason={kycDoc.rejectionReason ?? null} />
        )}
      </div>

      <ReceiptDrawer item={receipt} onClose={() => setReceipt(null)} />
    </DashboardShell>
  );
}
