
'use client';

import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { Home, Wallet, History, Settings, QrCode, User as UserIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { ReactNode, useState, useEffect, createContext, useContext } from 'react';
import { collection, doc, getDoc, query, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';

const navItems = [
  { href: '/agent/dashboard', label: 'Home', icon: Home },
  { href: '/agent/wallet', label: 'Wallet', icon: Wallet },
  { href: '/agent/scan', label: 'Scan', icon: QrCode, isCentral: true },
  { href: '/agent/history', label: 'History', icon: History },
  { href: '/agent/profile', label: 'Profile', icon: UserIcon },
];

interface AgentLayoutContextType {
  parcelRequests: any[];
  areParcelRequestsLoading: boolean;
}

const AgentLayoutContext = createContext<AgentLayoutContextType | undefined>(undefined);

export const useAgentLayout = () => {
  const context = useContext(AgentLayoutContext);
  if (!context) {
    throw new Error('useAgentLayout must be used within an AgentLayout');
  }
  return context;
};


export default function AgentLayout({
  children,
}: {
  children: ReactNode;
}) {
    const pathname = usePathname();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAgent, setIsAgent] = useState(false);

    const isAuthPage = pathname === '/agent/login' || pathname === '/signup/delivery';
    
    // Fetch agent profile to check status
    const agentProfileRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'agents', user.uid);
    }, [firestore, user]);
    const { data: agentProfile } = useDoc(agentProfileRef);

    // Fetch pending parcels here
    const parcelRequestQuery = useMemoFirebase(() => {
        if (!firestore || agentProfile?.status !== 'online' || !agentProfile?.isAvailable) return null;
        return query(
            collection(firestore, 'parcels'),
            where('status', '==', 'requested'),
            where('agentId', '==', null)
        );
    }, [firestore, agentProfile?.status, agentProfile?.isAvailable]);

    const { data: parcelRequests, isLoading: areParcelRequestsLoading } = useCollection(parcelRequestQuery);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/agent/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkAgentRole = async () => {
            if (!firestore) {
                setIsCheckingRole(false);
                return;
            }
            const agentDocRef = doc(firestore, 'agents', user.uid);
            const agentDoc = await getDoc(agentDocRef);
            if (agentDoc.exists()) {
                setIsAgent(true);
                 if (isAuthPage) {
                    router.replace('/agent/dashboard');
                }
            } else {
                if (!isAuthPage) {
                   notFound();
                }
            }
            setIsCheckingRole(false);
        };
        checkAgentRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname]);

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }

    if (!isAuthPage && !isAgent) {
        return notFound();
    }
    
    const showNav = !isAuthPage;

  return (
    <AgentLayoutContext.Provider value={{ parcelRequests: parcelRequests || [], areParcelRequestsLoading }}>
      <Head>
        <link rel="manifest" href="/agent-manifest.json" />
        <meta name="theme-color" content="#1a0c0c" />
      </Head>
      <div>
        <main>{children}</main>
        {showNav && (
          <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background-dark/95 backdrop-blur-lg border-t border-white/5 max-w-md mx-auto">
              <div className="flex items-center justify-around h-20 pb-2">
              {navItems.map((item) => {
                  const isActive = item.isCentral ? false : pathname.startsWith(item.href);
                  
                  if (item.isCentral) {
                      return (
                          <Link key={item.label} href={item.href} className="-mt-8">
                              <div className="flex items-center justify-center size-14 rounded-full bg-primary text-white shadow-lg shadow-primary/40 hover:scale-105 transition-transform">
                                  <item.icon className="text-[28px]" />
                              </div>
                          </Link>
                      )
                  }

                  const showBadge = item.href === '/agent/dashboard' && (parcelRequests?.length ?? 0) > 0;

                  return (
                      <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-16 group transition-colors relative", isActive ? "text-primary" : "text-white/40 hover:text-white")}>
                          {showBadge && (
                              <span className="absolute top-2 right-3 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                                  {parcelRequests?.length}
                              </span>
                          )}
                          <item.icon className={cn("transition-transform group-hover:scale-110", isActive && "fill-current")} />
                          <span className="text-[10px] font-medium">{item.label}</span>
                      </Link>
                  );
              })}
              </div>
          </nav>
        )}
      </div>
    </AgentLayoutContext.Provider>
  );
}
