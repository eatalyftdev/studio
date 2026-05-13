'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, DollarSign, User, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

const MOBILE_NAV = [
    { href: '/creators/dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
    { href: '/creators/referrals',  label: 'Referrals',  icon: Users },
    { href: '/creators/campaigns',  label: 'New',        icon: Plus, isCentral: true },
    { href: '/creators/earnings',   label: 'Earnings',   icon: DollarSign },
    { href: '/creators/profile',    label: 'Profile',    icon: User },
];

export default function PortalMobileNav() {
    const pathname = usePathname();

    return (
        <nav className="lg:hidden fixed bottom-4 inset-x-4 z-50 pointer-events-none">
            <div className={cn(
                'relative mx-auto max-w-md',
                'bg-[#111]/95 backdrop-blur-2xl',
                'border border-white/[0.08]',
                'rounded-[24px] shadow-2xl shadow-black/60',
                'flex items-center justify-around',
                'h-[68px] px-2',
                'pointer-events-auto'
            )}>
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-px bg-gradient-to-r from-transparent via-[#f20d0d]/50 to-transparent rounded-full" />

                {MOBILE_NAV.map((item, idx) => {
                    const isActive = !item.isCentral && (pathname === item.href || pathname.startsWith(item.href + '/'));

                    if (item.isCentral) {
                        return (
                            <Link key={idx} href={item.href}
                                className="relative -top-6 flex flex-col items-center group touch-manipulation active:scale-95 transition-transform">
                                <div className="absolute inset-0 rounded-[18px] bg-[#f20d0d]/40 blur-xl group-hover:bg-[#f20d0d]/60 transition-all duration-500 pointer-events-none" />
                                <div className="relative size-14 rounded-[18px] bg-[#f20d0d] flex items-center justify-center shadow-2xl shadow-[#f20d0d]/40 border-[3px] border-black">
                                    <Plus size={26} className="text-white group-hover:rotate-90 transition-transform duration-500" />
                                </div>
                                <span className="absolute -bottom-5 text-[8px] font-black uppercase tracking-[0.2em] text-[#f20d0d]">NEW</span>
                            </Link>
                        );
                    }

                    return (
                        <Link key={item.label} href={item.href}
                            className={cn(
                                'flex-1 flex flex-col items-center justify-center gap-1 h-full touch-manipulation transition-all duration-300',
                                isActive ? 'text-[#f20d0d] scale-105' : 'text-white/30 hover:text-white/60'
                            )}>
                            <div className={cn(
                                'p-2 rounded-xl transition-all duration-300',
                                isActive ? 'bg-[#f20d0d]/15 shadow-inner' : ''
                            )}>
                                <item.icon size={18} className={cn('transition-all duration-300', isActive && 'scale-110')} />
                            </div>
                            <span className={cn(
                                'text-[8px] font-black uppercase tracking-[0.15em]',
                                isActive ? 'text-[#f20d0d]' : 'text-white/25'
                            )}>{item.label}</span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}
