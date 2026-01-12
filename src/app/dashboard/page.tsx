
'use client';

import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { useMemoFirebase } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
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
  
  const userRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userRef);
  const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);

  useEffect(() => {
    if (isUserLoading || isProfileLoading) {
      return; 
    }

    if (userError || !user) {
      router.replace('/login');
      return;
    }
    
    // Check if the user document exists. If not, they might be in another collection.
    if (!userProfile) {
        const checkRoles = async () => {
            if (!firestore) return;
            const roles = ['admins', 'agents', 'drivers', 'vendors'];
            for (const role of roles) {
                const docRef = doc(firestore, role, user.uid);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    router.replace(`/${role.replace(/s$/, '')}/dashboard`);
                    return;
                }
            }
            // If not found in any role collection, it's a regular user, but their doc is missing.
            // This might happen with social logins for the first time. The /login page handles user doc creation.
            // For now, we let them stay, but a robust app might force a profile setup.
        };
        checkRoles();
    } else {
        const role = userProfile.role;
        switch (role) {
            case 'admin':
                router.replace('/admin/dashboard');
                return;
            case 'agent':
                router.replace('/agent/dashboard');
                return;
            case 'vendor':
                router.replace('/vendor/dashboard');
                return;
            case 'driver':
                router.replace('/driver/dashboard');
                return;
        }
    }
    
    // If it's a regular user or no specific role is found, proceed with dashboard setup.
    if (!user.emailVerified && !user.providerData.some(p => p.providerId !== 'password')) {
        router.replace('/verify-email');
        return;
    }
    
    document.documentElement.classList.add('dark');
    localStorage.setItem('theme', 'dark');

    if (user.displayName) {
        // generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
        //     .then(output => setWelcomeQuote(output.quote))
        //     .catch(console.error);
    }

  }, [user, userProfile, isUserLoading, isProfileLoading, userError, router, firestore]);


  // Show a loading spinner while the initial checks and redirects are happening.
  if (isUserLoading || isProfileLoading || !user || (userProfile && userProfile.role !== 'user')) {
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
