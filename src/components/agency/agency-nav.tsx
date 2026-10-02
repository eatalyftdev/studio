'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Activity, QrCode, Settings, MapPin, Ticket, Users, Scale, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

export default function AgencyNav() {
    const pathname = usePathname();
    const { user } = useUser();
    const firestore = useFirestore();
    const [role, setRole] = useState<string | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) setRole(snap.data().role ?? null);
        });
    }, [user, firestore]);

    const isManager = role === 'agency_manager' || role === null;

    const navItems = [
        { href: '/agency/dashboard', label: 'Hub', icon: LayoutDashboard },
        ...(isManager ? [{ href: '/agency/sub-agents', label: 'Agents', icon: Users }] : []),
        ...(isManager ? [{ href: '/agency/reconciliation', label: 'Recon', icon: Scale }] : []),
        ...(isManager ? [{ href: '/agency/reports', label: 'Reports', icon: BarChart3 }] : []),
        { href: '/agency/scan', label: 'Scan', icon: QrCode, isCentral: true },
        { href: '/agency/tickets', label: 'Tickets', icon: Ticket },
        ...(isManager ? [{ href: '/agency/stations', label: 'Stations', icon: MapPin }] : [{ href: '/agency/trips', label: 'Missions', icon: Activity }]),
    ];

    return (
        <nav className="md:hidden fixed bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))] left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-border/50 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 pointer-events-auto">
            {navItems.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + '/');

                if ((item as any).isCentral) {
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
                        <div className={cn("p-2.5 rounded-2xl transition-all duration-500", isActive ? "bg-primary/10 shadow-inner" : "bg-transparent")}>
                            <item.icon size={20} className={cn("transition-transform duration-500", isActive && "stroke-[2.5px] scale-110")} />
                        </div>
                        <span className="text-[8px] font-black uppercase tracking-[0.2em]">{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
