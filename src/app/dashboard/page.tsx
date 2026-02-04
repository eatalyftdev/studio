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
        let redirected = false;

        for (const role of roles) {
            const docRef = doc(firestore, role, user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const userRole = role.slice(0, -1);
                router.replace(`/${userRole}/dashboard`);
                redirected = true;
                break;
            }
        }
        
        if (!redirected) {
          if (!user.emailVerified && !user.providerData.some(p => p.providerId !== 'password')) {
              router.replace('/verify-email');
          } else {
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


  if (isUserLoading || isWalletLoading || isCheckingRole) {
    return <LoadingSpinner />;
  }

  if (!user) {
      return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background font-display pb-24 max-w-md mx-auto w-full shadow-2xl overflow-x-hidden border-x border-border/50">
        <DashboardHeader user={user} />
        <main className="flex flex-col gap-6 px-4 pt-2 flex-1">
            {welcomeQuote && (
                <div className="text-center py-4 animate-in fade-in slide-in-from-top-2 duration-700">
                    <p className="text-lg text-muted-foreground italic font-medium">"{welcomeQuote}"</p>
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
