'use client';

import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { Home, Wallet, History, Settings, User as UserIcon, ClipboardList, Activity, Zap, ShieldCheck, MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { ReactNode, useState, useEffect, useRef } from 'react';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';
import { useToast } from '@/hooks/use-toast';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';
import { RoleDock } from '@/components/dock/role-dock';

const navItems = [
  { href: '/agent/dashboard', label: 'Radar', icon: Activity },
  { href: '/agent/orders', label: 'Tasks', icon: ClipboardList },
  { label: 'Mission', icon: Zap, isCentral: true },
  { href: '/agent/chats', label: 'Comms', icon: MessageSquare },
  { href: '/agent/history', label: 'Ledger', icon: History },
  { href: '/agent/profile', label: 'Identity', icon: UserIcon },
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
    const firebaseApp = useFirebaseApp();
    const { toast } = useToast();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isAgent, setIsAgent] = useState(false);
    const [isApproved, setIsApproved] = useState(false);
    const [isDark, setIsDark] = useState(true);
    const presenceStopperRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const isAuthPage = pathname === '/agent/login' || pathname === '/agent/signup';
    const isPendingPage = pathname === '/agent/pending';
    const isMissionPage = pathname.includes('/agent/delivery/');

    const agentRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'delivery_agents', user.uid);
    }, [user, firestore]);

    const { data: agent } = useDoc<any>(agentRef);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, []);
    
    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) router.replace('/agent/login');
            setIsCheckingRole(false);
            return;
        }

        const checkAgentRole = async () => {
            if (!firestore) { return; } // Firestore not ready yet — effect will re-run when it initialises
            try {
              let agentDoc = await getDoc(doc(firestore, 'delivery_agents', user.uid));
              if (!agentDoc.exists()) {
                agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
              }

              if (agentDoc.exists()) {
                  const data = agentDoc.data();
                  setIsAgent(true);
                  
                  const approved = data.accountStatus === 'active';
                  setIsApproved(approved);

                  if (!approved && !isPendingPage && !isAuthPage) {
                      router.replace('/agent/pending');
                  } else if (approved && isPendingPage) {
                      router.replace('/agent/dashboard');
                  } else if (isAuthPage && approved) {
                      router.replace('/agent/dashboard');
                  }
              } else {
                  setIsAgent(false);
                  if (!isAuthPage) notFound();
              }
            } catch (error) {
                if (!isAuthPage) notFound();
            } finally {
               setIsCheckingRole(false);
            }
        };
        checkAgentRole();
    }, [user, isUserLoading, firestore, router, isAuthPage, pathname, isPendingPage]);

    useEffect(() => {
        if (!firebaseApp || !firestore || !user || !agent || isAuthPage || !isApproved) return;

        const rtdb = getDatabase(firebaseApp);

        if (agent.isOnline) {
            if (!presenceStopperRef.current) {
                const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'agent' });
                presenceStopperRef.current = stop;
            }
        } else {
            if (presenceStopperRef.current) {
                presenceStopperRef.current();
                presenceStopperRef.current = null;
            }
        }

        return () => {
            if (presenceStopperRef.current) {
                presenceStopperRef.current();
                presenceStopperRef.current = null;
            }
        };
    }, [agent?.isOnline, firebaseApp, firestore, user, isAuthPage, isApproved]);

    const handleToggleStatus = async () => {
        if (!agentRef || !agent) return;
        const newStatus = !agent.isOnline;
        try {
            await updateDoc(agentRef, {
                isOnline: newStatus,
                availability: newStatus ? 'available' : 'offline',
                lastSeen: serverTimestamp()
            });
            toast({
                title: newStatus ? "Grid Active ⚡" : "Going Offline",
                description: newStatus ? "You are now visible to the dispatch hub." : "Mission radar paused."
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
        }
    };

    if (isAuthPage || isPendingPage) {
        return <main>{children}</main>;
    }

    if (isUserLoading || isCheckingRole) return <LoadingSpinner />;
    if (!isAuthPage && !isAgent) return notFound();

    const showNav = !isMissionPage;

  return (
    <>
      <Head>
        <link rel="manifest" href="/agent-manifest.json" />
        <meta name="theme-color" content="#1a0c0c" />
      </Head>
      <div className={cn("min-h-dvh text-foreground font-display flex transition-colors duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>

        {/* Desktop sidebar — hidden on mobile */}
        {showNav && (
          <aside className="hidden md:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
            <div
              className="flex items-center gap-3 mb-12 cursor-pointer"
              onClick={() => router.push('/agent/dashboard')}
            >
              <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                <Zap className="text-white" size={24} />
              </div>
              <span className="text-xl font-black tracking-tighter uppercase">Agent Pro</span>
            </div>

            <nav className="flex-1 space-y-2">
              {navItems.filter(i => !i.isCentral).map(item => (
                <Link
                  key={item.label}
                  href={item.href || '#'}
                  className={cn(
                    "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] transition-all",
                    pathname.startsWith(item.href || '')
                      ? "bg-primary text-white shadow-lg shadow-primary/20"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <item.icon size={18} />
                  {item.label}
                </Link>
              ))}

              {/* Online toggle on desktop */}
              <button
                onClick={handleToggleStatus}
                className={cn(
                  "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] transition-all mt-4",
                  agent?.isOnline
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Zap size={18} className={cn(agent?.isOnline && "animate-pulse")} />
                {agent?.isOnline ? 'Broadcasting' : 'Go Online'}
              </button>
            </nav>
          </aside>
        )}

        <main className="flex-1 flex flex-col min-w-0 relative">
          <div className="flex-1 overflow-y-auto no-scrollbar">
            {children}
          </div>

          {/* Shared mobile dock — hidden on desktop + mission pages */}
          {showNav && <RoleDock role="agent" />}
        </main>
      </div>
    </>
  );
}
