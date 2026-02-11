'use client';

import { useUser, useAuth } from '@/firebase';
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
import { LiveMissions } from '@/components/dashboard/live-missions';
import { generateWelcomeQuote } from '@/ai/flows/quote-flow';
import { useFCM } from '@/hooks/use-fcm';
import { useDoc } from '@/firebase';
import { signOut } from 'firebase/auth';
import { useToast } from '@/hooks/use-toast';

const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

type Wallet = {
  balance: number;
  points: number;
};

export default function DashboardPage() {
  const { user, isUserLoading, userError } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [welcomeQuote, setWelcomeQuote] = useState('');
  const { fcmToken } = useFCM();
  const [isCheckingRole, setIsCheckingRole] = useState(true);
  
  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const { data: wallet, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);

  useEffect(() => {
    if (isUserLoading) return;

    if (userError || !user) {
      router.replace('/login');
      return;
    }
    
    // Immediate Super Admin Redirection Node
    if (user.uid === SUPER_ADMIN_UID) {
        router.replace('/admin/dashboard');
        return;
    }
    
    const checkUserRole = async () => {
        if (!firestore) {
          setIsCheckingRole(false);
          return;
        };

        try {
            const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
            
            if (userDocSnap.exists()) {
                const userData = userDocSnap.data();
                const role = userData.role || 'user';

                switch (role) {
                    case 'admin':
                        router.replace('/admin/dashboard');
                        break;
                    case 'agent':
                        router.replace('/agent/dashboard');
                        break;
                    case 'driver':
                        router.replace('/driver/dashboard');
                        break;
                    case 'vendor':
                        router.replace('/vendor/dashboard');
                        break;
                    case 'agency_manager':
                    case 'sub_agent':
                        router.replace('/agency/dashboard');
                        break;
                    default:
                        if (!user.emailVerified && user.providerData.some(p => p.providerId === 'password')) {
                            router.replace('/verify-email');
                        } else {
                            if (user.displayName) {
                                generateWelcomeQuote({ name: user.displayName.split(' ')[0] })
                                    .then(output => setWelcomeQuote(output.quote))
                                    .catch(console.error);
                            }
                        }
                }
            } else {
                // For non-super admins, a missing identity node is critical.
                console.error(`Dashboard Integrity Failure: Identity node missing for UID ${user.uid}`);
                if (auth) {
                    await signOut(auth);
                    toast({
                        variant: 'destructive',
                        title: 'Identity node missing',
                        description: 'Your profile could not be verified. Please register again.'
                    });
                    router.replace('/signup');
                }
            }
        } catch (error) {
            console.error("Dashboard role audit failed:", error);
        } finally {
            setIsCheckingRole(false);
        }
    };

    checkUserRole();

  }, [user, isUserLoading, userError, router, firestore, auth, toast]);


  if (isUserLoading || isWalletLoading || isCheckingRole) {
    return <LoadingSpinner />;
  }

  if (!user) return null;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground font-display pb-32 max-w-md mx-auto w-full shadow-2xl border-x border-border/50 animate-in fade-in duration-700 transition-colors">
        <DashboardHeader user={user} />
        
        <main className="flex flex-col gap-10 px-6 pt-4 flex-1 overflow-y-auto no-scrollbar">
            {welcomeQuote && (
                <div className="relative py-2 group animate-in fade-in slide-in-from-top-4 duration-[length:1000ms]">
                    <div className="absolute inset-0 bg-primary/5 rounded-[2.5rem] blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <p className="text-2xl font-black tracking-tight text-foreground leading-[1.1] italic relative z-10 border-l-4 border-primary pl-4">
                        "{welcomeQuote}"
                    </p>
                </div>
            )}

            <WalletCard walletBalance={wallet?.balance} points={wallet?.points} />
            <QuickAccess />
            <LiveMissions />
            <PromoBanner />
            <RecentActivity />
            
            <div className="pt-4 pb-10 text-center space-y-2 opacity-20">
                <p className="text-[10px] font-black uppercase tracking-[0.4em]">EATALYFT HORIZON v2.0.4</p>
                <p className="text-[8px] font-bold uppercase tracking-widest">Cluster Node AM-04-CM</p>
            </div>
        </main>
        
        <BottomNav />
    </div>
  );
}