
'use client';

/**
 * @fileOverview FixHub Professional Navigation Core.
 * Optimized for mobile ergonomic mission control.
 */

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
    LayoutDashboard, 
    Calendar, 
    Wallet, 
    MessageSquare, 
    Zap,
    Settings
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function HandymanNav() {
    const pathname = usePathname();

    const navItems = [
        { href: '/handyman/dashboard', label: 'Schedule', icon: Calendar },
        { href: '/handyman/wallet', label: 'Earnings', icon: Wallet },
        { href: '/handyman/active', label: 'Mission', icon: Zap, isCentral: true },
        { href: '/handyman/chats', label: 'Chats', icon: MessageSquare },
        { href: '/handyman/profile', label: 'Identity', icon: Settings },
    ];

    return (
        <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background-dark/90 backdrop-blur-2xl border-t border-white/5 px-6 pt-4 pb-8 shadow-2xl">
            <div className="max-w-md mx-auto flex justify-between items-center">
                {navItems.map((item) => {
                    const isActive = pathname === item.href;
                    
                    if (item.isCentral) {
                        return (
                            <Link key={item.label} href={item.href} className="relative -top-10 group">
                                <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                                <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/50 border-4 border-background-dark group-active:scale-90 transition-transform">
                                    <item.icon size={32} className="animate-pulse" />
                                </div>
                            </Link>
                        );
                    }

                    return (
                        <Link 
                            key={item.label} 
                            href={item.href} 
                            className={cn(
                                "flex flex-col items-center gap-1.5 transition-all duration-500",
                                isActive ? "text-primary scale-110" : "text-slate-500 hover:text-white"
                            )}
                        >
                            <item.icon size={22} className={cn(isActive && "stroke-[2.5px]")} />
                            <span className="text-[8px] font-black uppercase tracking-widest">{item.label}</span>
                        </Link>
                    );
                })}
            </div>
            
            {/* iOS Home Indicator Protocol */}
            <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-32 h-1 bg-white/10 rounded-full"></div>
        </nav>
    );
}
