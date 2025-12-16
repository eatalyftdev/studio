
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
    
    // Custom claim check for admin role
    user.getIdTokenResult().then(idTokenResult => {
        if (idTokenResult.claims.admin) {
            router.replace('/admin/dashboard');
            return;
        }

        // If not an admin, check for other roles
        const checkOtherRoles = async () => {
             if (!firestore) return;
             const [agentDoc, vendorDoc, driverDoc] = await Promise.all([
                getDoc(doc(firestore, 'agents', user.uid)),
                getDoc(doc(firestore, 'vendors', user.uid)),
                getDoc(doc(firestore, 'drivers', user.uid)),
            ]);

            if (agentDoc.exists()) {
                router.replace('/agent/dashboard');
                return;
            }
            if (vendorDoc.exists()) {
                router.replace('/vendor/dashboard');
                return;
            }
            if (driverDoc.exists()) {
                router.replace('/driver/dashboard');
                return;
            }
            
            // If no other role, it's a standard user.
            // But first, check for email verification.
            if (!user.emailVerified) {
                router.replace('/verify-email');
                return;
            }

            setRoleChecked(true);
        };
        
        checkOtherRoles();
    });


    // Set dark mode by default for the dashboard
    document.documentElement.classList.add('dark');
    localStorage.setItem('theme', 'dark');

    // Generate welcome quote
    if (user.displayName) {
        generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
            .then(output => setWelcomeQuote(output.quote))
            .catch(console.error);
    }

  }, [user, isUserLoading, userError, router, firestore]);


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
