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
import { cn } from '@/lib/utils';

const SUPER_ADMIN_UID = process.env.NEXT_PUBLIC_ADMIN_UID || 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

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
                    case 'dispatch':
                        router.replace('/dispatch/dashboard');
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
                    case 'handyman':
                        router.replace('/handyman/dashboard');
                        break;
                    case 'nanny':
                        router.replace('/nanny/dashboard');
                        break;
                    case 'hotel_manager':
                        router.replace('/hotel/dashboard');
                        break;
                    case 'agency_manager':
                    case 'sub_agent':
                        router.replace('/agency/dashboard');
                        break;
                    case 'influencer':
                        router.replace('/influencer/dashboard');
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
    <div className="flex min-h-dvh flex-col bg-background text-foreground font-display transition-all duration-700">
        <DashboardHeader user={user} />
        
        <main className="max-w-7xl mx-auto w-full px-6 py-6 md:py-10 space-y-10 lg:space-y-12">
            
            {/* Top Layout: Welcome & Primary Highlights */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                
                {/* Left Pane: Main Flow */}
                <div className="lg:col-span-8 space-y-10 lg:space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                    {welcomeQuote && (
                        <div className="relative py-2 group">
                            <div className="absolute inset-0 bg-primary/5 rounded-[2.5rem] blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <p className="text-2xl md:text-4xl font-black tracking-tighter text-foreground leading-[1.1] italic relative z-10 border-l-4 border-primary pl-6">
                                "{welcomeQuote}"
                            </p>
                        </div>
                    )}

                    <QuickAccess />
                    <LiveMissions />
                    <PromoBanner />
                </div>

                {/* Right Pane: Finance & History Sidebar */}
                <div className="lg:col-span-4 space-y-10 lg:space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <WalletCard walletBalance={wallet?.balance} points={wallet?.points} />
                    <RecentActivity />
                    
                    <div className="hidden lg:block p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">System Node: Node-AM-04</p>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                            Every mission is synchronized with the EataLyft national grid. Secured by Horizon Protocol.
                        </p>
                    </div>
                </div>
            </div>

            <div className="pt-10 pb-20 text-center space-y-2 opacity-20">
                <p className="text-[10px] font-black uppercase tracking-[0.4em]">EATALYFT HORIZON v2.0.4</p>
                <p className="text-[8px] font-bold uppercase tracking-widest">Global Operations Core</p>
            </div>
        </main>
        
        <BottomNav />
    </div>
  );
}
