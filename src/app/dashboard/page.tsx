
'use client';

import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useMemoFirebase } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useEffect, useState } from 'react';
import { DashboardHeader } from '@/components/dashboard/header';
import { WalletCard } from '@/components/dashboard/wallet-card';
import { QuickAccess } from '@/components/dashboard/quick-access';
import { PromoBanner } from '@/components/dashboard/promo-banner';
import BottomNav from '@/components/bottom-nav';
import { RecentActivity } from '@/components/dashboard/recent-activity';
import { generateWelcomeQuote } from '@/ai/flows/quote-flow';
import { useFCM } from '@/hooks/useFCM';
import { useDoc } from '@/firebase';

type UserProfile = {
  role?: string;
};

type Wallet = {
  balance: number;
  points: number;
};

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [welcomeQuote, setWelcomeQuote] = useState('');
  const { fcmToken, notificationPermission, error: fcmError } = useFCM();
  
  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);

  useEffect(() => {
    if (isUserLoading || isProfileLoading) {
      return; 
    }

    if (userError || !user) {
      router.replace('/login');
      return;
    }
    
    // Once user and profile are loaded, check role
    const role = userProfile?.role;
    switch (role) {
        case 'admin':
            router.replace('/admin/dashboard');
            break;
        case 'agent':
            router.replace('/agent/dashboard');
            break;
        case 'vendor':
            router.replace('/vendor/dashboard');
            break;
        case 'driver':
            router.replace('/driver/dashboard');
            break;
        case 'user':
        default:
            // It's a standard user, check for email verification.
            if (!user.emailVerified) {
                const isSocial = user.providerData.some(p => p.providerId !== 'password');
                if (!isSocial) {
                    router.replace('/verify-email');
                    return;
                }
            }
            // Allow rendering for verified or social users
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');

            if (user.displayName) {
                // generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
                //     .then(output => setWelcomeQuote(output.quote))
                //     .catch(console.error);
            }
            break;
    }
  }, [user, userProfile, isUserLoading, isProfileLoading, userError, router]);


  if (isUserLoading || isProfileLoading || isWalletLoading || !user || !userProfile) {
    return <LoadingSpinner />;
  }

  // Final check to prevent rendering for non-user roles before redirect
  if (userProfile.role !== 'user') {
      return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background font-display pb-24">
        <DashboardHeader user={user} />
        <main className="flex flex-col gap-6 px-4 pt-2">
            {welcomeQuote && (
                <div className="text-center py-4">
                    <p className="text-lg text-muted-foreground italic">"{welcomeQuote}"</p>
                </div>
            )}
            <WalletCard walletBalance={wallet?.balance} points={wallet?.points} />
            <QuickAccess />
            <PromoBanner />
            <RecentActivity />
        </main>
        <BottomNav />
    </div>
  );
}
