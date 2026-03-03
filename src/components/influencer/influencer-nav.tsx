'use client';

/**
 * @fileOverview Universal Influencer Mobile Navigation Terminal.
 * Optimized for mobile ergonomic command and real-time mission oversight.
 * Featuring the Horizon 2.0 glass-morphic design language.
 */

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    LayoutDashboard, 
    TrendingUp, 
    Plus, 
    Wallet, 
    Settings 
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function InfluencerNav() {
    const pathname = usePathname();

    const navItems = [
        { href: '/influencer/dashboard', label: 'Hub', icon: LayoutDashboard },
        { href: '/influencer/insights', label: 'Growth', icon: TrendingUp },
        { label: 'Deploy', icon: Plus, isCentral: true, href: '/influencer/dashboard' },
        { href: '/influencer/wallet', label: 'Ledger', icon: Wallet },
        { href: '/influencer/profile', label: 'Identity', icon: Settings },
    ];

    return (
        <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 flex justify-center pointer-events-none">
            <div className="bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700 group/nav">
                
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-[1px] bg-gradient-to-r from-transparent via-primary to-transparent opacity-20 group-hover/nav:opacity-100 transition-opacity duration-700"></div>

                {navItems.map((item, idx) => {
                    const isActive = item.href && pathname === item.href;
                    
                    if (item.isCentral) {
                        return (
                            <Link 
                                key={idx} 
                                href={item.href || '#'} 
                                className="relative -top-10 group transition-all active:scale-95"
                            >
                                <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                                <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                                    <item.icon size={32} className="group-hover:rotate-90 transition-transform duration-500" />
                                </div>
                                <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase tracking-[0.2em] whitespace-nowrap text-primary">
                                    DEPLOY
                                </span>
                            </Link>
                        );
                    }

                    return (
                        <Link 
                            key={item.label} 
                            href={item.href || '#'} 
                            className={cn(
                                "flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500",
                                isActive ? "text-primary scale-110" : "text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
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
