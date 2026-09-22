'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, QrCode, Activity, BookOpen, Settings, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
    { href: '/station/dashboard', label: 'Hub', icon: LayoutDashboard },
    { href: '/station/trips', label: 'Trips', icon: Activity },
    { href: '/station/scan', label: 'Scan', icon: QrCode, isCentral: true },
    { href: '/station/analytics', label: 'Stats', icon: BarChart3 },
    { href: '/station/profile', label: 'Profile', icon: Settings },
];

export default function StationNav() {
    const pathname = usePathname();

    return (
        <nav className="md:hidden fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))] left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 pointer-events-auto">
            {navItems.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + '/');

                if (item.isCentral) {
                    return (
                        <Link key={item.label} href={item.href} className="relative -top-10 group transition-all active:scale-95">
                            <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500" />
                            <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                                <item.icon size={28} />
                            </div>
                        </Link>
                    );
                }

                return (
                    <Link
                        key={item.label}
                        href={item.href}
                        className={cn(
                            "flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500",
                            isActive ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100"
                        )}
                    >
                        <div className={cn("p-2.5 rounded-2xl transition-all duration-500", isActive ? "bg-primary/10" : "")}>
                            <item.icon size={isActive ? 22 : 20} strokeWidth={isActive ? 2.5 : 1.5} />
                        </div>
                        <span className={cn("text-[9px] font-black uppercase tracking-[0.15em] transition-all", isActive ? "opacity-100" : "opacity-60")}>
                            {item.label}
                        </span>
                    </Link>
                );
            })}
        </nav>
    );
}
