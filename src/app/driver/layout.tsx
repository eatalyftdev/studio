'use client';

import React, { ReactNode, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, notFound } from 'next/navigation';
import { 
    LayoutDashboard, 
    Wallet, 
    Settings, 
    LogOut, 
    Car, 
    Bell,
    ShieldCheck,
    Activity,
    Map as MapIcon,
    History,
    MessageSquare
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Head from 'next/head';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { performLogout } from '@/lib/logout';
import { useAuth } from '@/firebase';
import { getDatabase } from 'firebase/database';
import { startRtdbPresence } from '@/lib/presence-rtdb';

const navItems = [
  { href: '/driver/dashboard', label: 'Radar', icon: Activity },
  { href: '/driver/map', label: 'Grid Map', icon: MapIcon },
  { href: '/driver/chats', label: 'Comms', icon: MessageSquare },
  { href: '/driver/history', label: 'History', icon: History },
  { href: '/driver/profile', label: 'Identity', icon: Settings },
];

export default function DriverLayout({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const firebaseApp = useFirebaseApp();
    const [isCheckingRole, setIsCheckingRole] = useState(true);
    const [isDriver, setIsDriver] = useState(false);
    const [isApproved, setIsApproved] = useState(false);
    const [isDark, setIsDark] = useState(true);
    const presenceStopperRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const isAuthPage = pathname === '/driver/login' || pathname === '/driver/signup';
    const isPendingPage = pathname === '/driver/pending';
    const isMissionPage = pathname.includes('/driver/ride/');

    const driverRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'drivers', user.uid);
    }, [user, firestore]);

    const { data: driver } = useDoc<any>(driverRef);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        if (theme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    }, []);

    useEffect(() => {
        if (isUserLoading) return;

        if (!user) {
            if (!isAuthPage) {
                router.replace('/driver/login');
            }
            setIsCheckingRole(false);
            return;
        }

        const checkDriverRole = async () => {
            if (!firestore) {
                // Firestore not ready yet — effect will re-run when it initialises
                return;
            }
            const driverDocRef = doc(firestore, 'drivers', user.uid);
            try {
                const driverDoc = await getDoc(driverDocRef);
                if (driverDoc.exists()) {
                    const data = driverDoc.data();
                    setIsDriver(true);
                    
                    const approved = data.accountStatus === 'active';
                    setIsApproved(approved);

                    if (!approved && !isPendingPage && !isAuthPage) {
                        router.replace('/driver/pending');
                    } else if (approved && isPendingPage) {
                        router.replace('/driver/dashboard');
                    } else if (isAuthPage && approved) {
                        router.replace('/driver/dashboard');
                    }
                } else {
                    setIsDriver(false);
                    if (!isAuthPage) {
                       notFound();
                    }
                }
            } catch (error) {
                console.error("Error checking driver role:", error);
                if (!isAuthPage) {
                    notFound();
                }
            } finally {
                setIsCheckingRole(false);
            }
        };
        
        checkDriverRole();

    }, [user, isUserLoading, firestore, router, isAuthPage, pathname, isPendingPage]);

    useEffect(() => {
        if (!firebaseApp || !firestore || !user || !driver || isAuthPage || !isApproved) return;

        const rtdb = getDatabase(firebaseApp);

        if (driver.isOnline) {
            if (!presenceStopperRef.current) {
                const { stop } = startRtdbPresence({ rtdb, firestore, userId: user.uid, role: 'driver' });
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
    }, [driver?.isOnline, firebaseApp, firestore, user, isAuthPage, isApproved]);

    const handleLogout = () => { if (auth) performLogout(auth, '/driver/login'); };

    if (isAuthPage || isPendingPage) {
        return <main>{children}</main>;
    }

    if (isUserLoading || isCheckingRole) {
        return <LoadingSpinner />;
    }
    
    if (!isAuthPage && !isDriver) {
        return notFound();
    }
    
    const showNav = !isMissionPage;

  return (
    <>
      <Head>
        <link rel="manifest" href="/driver-manifest.json" />
        <meta name="theme-color" content="#1a0c0c" />
      </Head>
      <div className={cn("min-h-dvh text-foreground font-display flex transition-colors duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
        
        {showNav && (
            <aside className="hidden md:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/driver/dashboard')}>
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                        <Car className="text-white" size={24} />
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">Pilot Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {navItems.map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] transition-all",
                            pathname === item.href ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={18} />
                            {item.label}
                        </Link>
                    ))}
                </nav>

                <div className="pt-6 border-t border-border/50">
                    <button onClick={handleLogout} className="w-full flex items-center gap-4 px-4 h-12 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] text-destructive hover:bg-destructive/10 transition-all">
                        <LogOut size={18} />
                        Disconnect
                    </button>
                </div>
            </aside>
        )}

        <main className="flex-1 flex flex-col min-w-0 relative">
            <div className="flex-1 overflow-y-auto no-scrollbar">
                {children}
            </div>

            {showNav && (
                <nav className="md:hidden fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))] left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2.5 flex items-center justify-around h-20 max-w-lg mx-auto transition-all duration-700">
                    {navItems.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <Link 
                                key={item.label} 
                                href={item.href} 
                                className={cn(
                                    "flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500",
                                    isActive ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100"
                                )}
                            >
                                <div className={cn(
                                    "p-2.5 rounded-2xl transition-all duration-500",
                                    isActive ? "bg-primary/10 shadow-inner" : "bg-transparent"
                                )}>
                                    <item.icon size={20} className={cn("transition-transform duration-500", isActive && "stroke-[2.5px] scale-110")} />
                                </div>
                                <span className={cn(
                                    "text-[8px] font-black uppercase tracking-[0.2em] transition-all duration-500",
                                    isActive ? "text-primary opacity-100" : "text-muted-foreground"
                                )}>
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                </nav>
            )}
        </main>
      </div>
    </>
  );
}
