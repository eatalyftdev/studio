
'use client';

import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { Home, Wallet, History, Settings, QrCode, User as UserIcon, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { ReactNode, useState, useEffect, createContext, useContext } from 'react';
import { collection, doc, getDoc, query, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';

const navItems = [
  { href: '/agent/dashboard', label: 'Home', icon: Home },
  { href: '/agent/orders', label: 'Orders', icon: ClipboardList },
  { href: '/agent/scan', label: 'Scan', icon: QrCode, isCentral: true },
  { href: '/agent/history', label: 'History', icon: History },
  { href: '/agent/profile', label: 'Profile', icon: UserIcon },
];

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
            try {
              const agentDoc = await getDoc(agentDocRef);
              if (agentDoc.exists()) {
                  setIsAgent(true);
                  if (isAuthPage) {
                      router.replace('/agent/dashboard');
                  }
              } else {
                  setIsAgent(false);
                  if (!isAuthPage) {
                     notFound();
                  }
              }
            } catch (error) {
                console.error("Error checking agent role:", error);
                if (!isAuthPage) {
                    notFound();
                }
            } finally {
               setIsCheckingRole(false);
            }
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
    <>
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
                  const isActive = !item.isCentral && pathname.startsWith(item.href);
                  
                  if (item.isCentral) {
                      return (
                          <Link key={item.label} href={item.href} className="-mt-8">
                              <div className="flex items-center justify-center size-14 rounded-full bg-primary text-white shadow-lg shadow-primary/40 hover:scale-105 transition-transform">
                                  <item.icon className="text-[28px]" />
                              </div>
                          </Link>
                      )
                  }

                  return (
                      <Link key={item.label} href={item.href} className={cn("flex flex-col items-center justify-center gap-1 w-16 group transition-colors relative", isActive ? "text-primary" : "text-white/40 hover:text-white")}>
                          <item.icon className={cn("transition-transform group-hover:scale-110", isActive && "fill-current")} />
                          <span className="text-[10px] font-medium">{item.label}</span>
                      </Link>
                  );
              })}
              </div>
          </nav>
        )}
      </div>
    </>
  );
}
