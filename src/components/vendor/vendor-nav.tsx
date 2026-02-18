'use client';

/**
 * @fileOverview Universal Vendor Navigation Terminal.
 * Optimized for mobile ergonomic command and real-time status broadcasting.
 * Featuring the Horizon 2.0 design system.
 */

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    LayoutDashboard, 
    Receipt, 
    Utensils, 
    Zap,
    Settings,
    Activity
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

type VendorProfile = {
    isOpen: boolean;
};

export default function VendorNav() {
    const pathname = usePathname();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const vendorRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'vendors', user.uid);
    }, [user, firestore]);

    const { data: vendor } = useDoc<VendorProfile>(vendorRef);

    const handleToggleStatus = async () => {
        if (!vendorRef || !vendor) return;
        const newStatus = !vendor.isOpen;
        try {
            await updateDoc(vendorRef, {
                isOpen: newStatus,
                updatedAt: serverTimestamp()
            });
            toast({
                title: newStatus ? "Kitchen Live ⚡" : "Terminal Offline",
                description: newStatus ? "Broadcasting your kitchen node to the grid." : "Missions paused."
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
        }
    };

    const navItems = [
        { href: '/vendor/dashboard', label: 'Hub', icon: LayoutDashboard },
        { href: '/vendor/orders', label: 'Missions', icon: Receipt },
        { label: 'Live', icon: Zap, isCentral: true, onClick: handleToggleStatus },
        { href: '/vendor/menu', label: 'Assets', icon: Utensils },
        { href: '/vendor/profile', label: 'Config', icon: Settings },
    ];

    return (
        <nav className="fixed bottom-6 left-6 right-6 z-50 flex justify-center pointer-events-none md:hidden">
            <div className="bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700">
                {navItems.map((item, idx) => {
                    const isActive = item.href && pathname.startsWith(item.href);
                    
                    if (item.isCentral) {
                        const isOpen = vendor?.isOpen;
                        return (
                            <button 
                                key={idx}
                                onClick={item.onClick}
                                className="relative -top-10 group transition-all active:scale-95"
                            >
                                <div className={cn(
                                    "absolute inset-0 rounded-full blur-2xl transition-all duration-500",
                                    isOpen ? "bg-primary/60 scale-125" : "bg-primary/20 scale-100"
                                )}></div>
                                <div className={cn(
                                    "relative rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl border-4 border-background transition-all duration-500",
                                    isOpen ? "bg-primary text-white scale-110 shadow-primary/50" : "bg-secondary text-muted-foreground"
                                )}>
                                    <item.icon size={32} className={cn(isOpen && "animate-pulse")} />
                                </div>
                                <span className={cn(
                                    "absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase tracking-[0.2em] whitespace-nowrap transition-colors",
                                    isOpen ? "text-primary" : "text-muted-foreground opacity-40"
                                )}>
                                    {isOpen ? 'Broadcasting' : 'Passive'}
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
            </div>
        </nav>
    );
}
