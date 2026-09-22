'use client';

/**
 * @fileOverview LyftCare Professional Navigation Core.
 * Optimized for mobile ergonomic mission control.
 * Features a floating design and functional presence toggle.
 * Updated with theme-aware text colors for improved visibility.
 */

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    Calendar, 
    Wallet, 
    MessageSquare, 
    Zap,
    Settings,
    History,
    LayoutDashboard,
    TrendingUp
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

type ProProfile = {
    isOnline: boolean;
    availability: string;
};

export default function NannyNav() {
    const pathname = usePathname();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'nannies', user.uid);
    }, [user, firestore]);

    const { data: pro } = useDoc<ProProfile>(proRef);

    const handleTogglePresence = async () => {
        if (!proRef || !pro) return;
        const newStatus = !pro.isOnline;
        try {
            await updateDoc(proRef, {
                isOnline: newStatus,
                availability: newStatus ? 'available' : 'offline',
                updatedAt: serverTimestamp()
            });
            toast({
                title: newStatus ? "Care Node Active ⚡" : "Going Offline",
                description: newStatus ? "Your hub is now visible to families." : "Mission discovery paused."
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
        }
    };

    const navItems = [
        { href: '/nanny/dashboard', label: 'Hub', icon: LayoutDashboard },
        { href: '/nanny/insights', label: 'Stats', icon: TrendingUp },
        { label: 'Live', icon: Zap, isCentral: true, onClick: handleTogglePresence },
        { href: '/nanny/wallet', label: 'Earnings', icon: Wallet },
        { href: '/nanny/profile', label: 'Identity', icon: Settings },
    ];

    return (
        <nav className="fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))] left-6 right-6 z-50 flex justify-center pointer-events-none md:hidden">
            <div className="bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700">
                {navItems.map((item, idx) => {
                    const isActive = item.href && pathname.startsWith(item.href);
                    
                    if (item.isCentral) {
                        return (
                            <button 
                                key={idx}
                                onClick={item.onClick}
                                className="relative -top-10 group transition-all active:scale-95"
                            >
                                <div className={cn(
                                    "absolute inset-0 rounded-full blur-2xl transition-all duration-500",
                                    pro?.isOnline ? "bg-primary/60 scale-125" : "bg-primary/20 scale-100"
                                )}></div>
                                <div className={cn(
                                    "relative rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl border-4 border-background transition-all duration-500",
                                    pro?.isOnline ? "bg-primary text-white scale-110 shadow-primary/50" : "bg-secondary text-muted-foreground"
                                )}>
                                    <item.icon size={32} className={cn(pro?.isOnline && "animate-pulse")} />
                                </div>
                                <span className={cn(
                                    "absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase tracking-[0.2em] whitespace-nowrap transition-colors",
                                    pro?.isOnline ? "text-primary" : "text-muted-foreground opacity-80"
                                )}>
                                    {pro?.isOnline ? 'Broadcasting' : 'Passive'}
                                </span>
                            </button>
                        );
                    }

                    return (
                        <Link 
                            key={item.label} 
                            href={item.href || '#'} 
                            className={cn(
                                "flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500",
                                isActive ? "text-primary scale-110" : "text-muted-foreground hover:text-foreground opacity-80 hover:opacity-100"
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
            </div>
        </nav>
    );
}
