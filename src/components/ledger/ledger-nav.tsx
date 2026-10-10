
'use client';

/**
 * @fileOverview Universal Accounting Mobile Navigation.
 * Optimized for rapid audit and manifest tracking on mobile verticals.
 */

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    LayoutDashboard, 
    Receipt, 
    CreditCard, 
    Zap,
    FileText
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function LedgerNav() {
    const pathname = usePathname();

    const navItems = [
        { href: '/ledger/dashboard', label: 'Hub', icon: LayoutDashboard },
        { href: '/ledger/transactions', label: 'Ledger', icon: Receipt },
        { label: 'Audit', icon: Zap, isCentral: true, href: '/ledger/settlements' },
        { href: '/ledger/reports', label: 'Reports', icon: FileText },
        // Config: /ledger/profile is not implemented yet; held back rather than
        // left as a dead bottom-nav item. Reinstate when the route exists.
    ];

    return (
        <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 flex justify-center pointer-events-none">
            <div className="bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700 group/nav">
                
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-[1px] bg-gradient-to-r from-transparent via-primary to-transparent opacity-20 group-hover/nav:opacity-100 transition-opacity duration-700"></div>

                {navItems.map((item, idx) => {
                    const isActive = item.href && pathname.startsWith(item.href);
                    
                    if (item.isCentral) {
                        return (
                            <Link 
                                key={idx} 
                                href={item.href || '#'} 
                                className="relative -top-10 group transition-all active:scale-95"
                            >
                                <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                                <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                                    <item.icon size={32} className="animate-pulse" />
                                </div>
                                <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[8px] font-black uppercase tracking-[0.2em] whitespace-nowrap text-primary">
                                    AUDIT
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
