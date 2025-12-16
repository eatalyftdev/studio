
'use client';

import { useUser, useCollection, useDoc } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useMemoFirebase } from '@/firebase/provider';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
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

type UserProfile = {
  walletBalance?: number;
  points?: number;
  role?: string;
};

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [welcomeQuote, setWelcomeQuote] = useState('');
  const { fcmToken, notificationPermission, error: fcmError } = useFCM();
  const [roleChecked, setRoleChecked] = useState(false);


  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const { data: userProfile } = useDoc<UserProfile>(userProfileRef);

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }

    if (userError || !user) {
      router.replace('/login');
      return;
    }
    
    const checkRoleAndRedirect = async () => {
        if (!firestore || !userProfile) {
            // Wait for userProfile to be loaded
            if (!isUserLoading && user) {
                // If user is loaded but profile is not, it might be a new user.
                // Let's assume 'user' role for now. The page will re-render when profile loads.
                setRoleChecked(true); 
            }
            return;
        };

        const role = userProfile.role;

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
                setRoleChecked(true); // Allow rendering for verified or social users
                break;
        }
    };
    
    checkRoleAndRedirect();

  }, [user, userProfile, isUserLoading, userError, router, firestore]);

  useEffect(() => {
    if (roleChecked && user) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');

      if (user.displayName) {
          generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
              .then(output => setWelcomeQuote(output.quote))
              .catch(console.error);
      }
    }
  }, [roleChecked, user]);


  if (isUserLoading || !user || !roleChecked) {
    return <LoadingSpinner />;
  }


  const getFirstName = (displayName: string | null) => {
    if (!displayName) return 'User';
    return displayName.split(' ')[0];
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display pb-24">
        <DashboardHeader user={user} />
        <main className="flex flex-col gap-6 px-4 pt-2">
            {welcomeQuote && (
                <div className="text-center py-4">
                    <p className="text-lg text-muted-foreground italic">"{welcomeQuote}"</p>
                </div>
            )}
            <WalletCard walletBalance={userProfile?.walletBalance} points={userProfile?.points} />
            <QuickAccess />
            <PromoBanner />
            <RecentActivity />
        </main>
        <BottomNav />
    </div>
  );
}
