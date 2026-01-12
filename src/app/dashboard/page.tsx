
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
  const [isCheckingRole, setIsCheckingRole] = useState(true);
  
  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);

  useEffect(() => {
    if (isUserLoading) {
      return; 
    }

    if (userError || !user) {
      router.replace('/login');
      return;
    }
    
    const checkUserRole = async () => {
        if (!firestore) {
          setIsCheckingRole(false);
          return;
        };

        const roles = ['admins', 'agents', 'drivers', 'vendors'];
        let userRole = 'user';
        let redirected = false;

        for (const role of roles) {
            const docRef = doc(firestore, role, user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                userRole = role.slice(0, -1); // "admins" -> "admin"
                router.replace(`/${userRole}/dashboard`);
                redirected = true;
                break;
            }
        }
        
        if (!redirected) {
          // If not redirected, it's a regular user
          if (!user.emailVerified && !user.providerData.some(p => p.providerId !== 'password')) {
              router.replace('/verify-email');
          } else {
            // Only set theme and generate quote if we are sure it's a user staying on this page
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');

            if (user.displayName) {
                generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
                    .then(output => setWelcomeQuote(output.quote))
                    .catch(console.error);
            }
          }
        }
        setIsCheckingRole(false);
    };

    checkUserRole();

  }, [user, isUserLoading, userError, router, firestore]);


  // Show a loading spinner while the initial checks and redirects are happening.
  if (isUserLoading || isWalletLoading || isCheckingRole) {
    return <LoadingSpinner />;
  }

  // This check prevents flashing the dashboard for users who will be redirected
  if (!user || (user && firestore && !isCheckingRole && !isWalletLoading && !isUserLoading && doc(firestore, 'users', user.uid) === null)) {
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
