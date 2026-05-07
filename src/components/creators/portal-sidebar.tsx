'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard, TrendingUp, DollarSign, Megaphone, Star,
    FileText, User, LogOut, Sparkles, BarChart3, Tag, Users,
    ChevronLeft, ChevronRight, Gift, Sun, Moon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';
import { useCreatorTheme } from './theme-context';

export const CREATOR_NAV_ITEMS = [
    { href: '/creators/dashboard',  label: 'Studio Home',   icon: LayoutDashboard },
    { href: '/creators/referrals',  label: 'Referrals',     icon: Users },
    { href: '/creators/campaigns',  label: 'Campaigns',     icon: Tag },
    { href: '/creators/earnings',   label: 'Earnings',      icon: DollarSign },
    { href: '/creators/rewards',    label: 'Rewards',       icon: Gift },
    { href: '/creators/analytics',  label: 'Analytics',     icon: BarChart3 },
    { href: '/creators/content',    label: 'My Content',    icon: FileText },
    { href: '/creators/collabs',    label: 'Brand Deals',   icon: Megaphone },
    { href: '/creators/growth',     label: 'Growth',        icon: TrendingUp },
    { href: '/creators/profile',    label: 'Profile',       icon: User },
];

interface Props { userRole?: string; }

export default function PortalSidebar({ userRole = 'creator' }: Props) {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();
    const { isDark, toggleTheme } = useCreatorTheme();
    const [collapsed, setCollapsed] = useState(false);

    const handleLogout = async () => {
        if (auth) { await signOut(auth); router.push('/creators'); }
    };

    return (
        <aside className={cn(
            'hidden lg:flex flex-col sticky top-0 h-screen shrink-0 overflow-hidden border-r transition-all duration-300',
            isDark
                ? 'bg-gradient-to-b from-[#0f0f0f] to-[#0a0a0a] border-white/[0.06]'
                : 'bg-white border-gray-200',
            collapsed ? 'w-[72px]' : 'w-[248px]'
        )}>
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-[#f20d0d]/60 to-transparent" />

            {/* Logo */}
            <div className={cn('flex items-center shrink-0 border-b', isDark ? 'border-white/[0.06]' : 'border-gray-200', collapsed ? 'px-4 py-5 justify-center' : 'px-5 py-5 gap-3')}>
                <Link href="/creators/dashboard" className="flex items-center gap-3 group min-w-0">
                    <div className="size-10 shrink-0 rounded-2xl bg-[#f20d0d] flex items-center justify-center shadow-xl shadow-[#f20d0d]/25 group-hover:scale-105 transition-all duration-300">
                        <Sparkles className="size-5 text-white" />
                    </div>
                    {!collapsed && (
                        <div className="min-w-0">
                            <span className={cn('block text-[15px] font-black tracking-tight uppercase leading-none', isDark ? 'text-white' : 'text-gray-900')}>Creator</span>
                            <span className="block text-[8px] font-black text-[#f20d0d]/70 tracking-[0.4em] uppercase mt-1">Hub Pro</span>
                        </div>
                    )}
                </Link>
            </div>

            {/* Nav */}
            <nav className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar py-4 px-2.5 space-y-0.5">
                {CREATOR_NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                    const isActive = pathname === href || pathname.startsWith(href + '/');
                    return (
                        <Link key={href} href={href} title={collapsed ? label : undefined}
                            className={cn(
                                'flex items-center rounded-xl transition-all duration-200 group relative',
                                collapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5',
                                isActive
                                    ? 'bg-[#f20d0d] text-white shadow-lg shadow-[#f20d0d]/20'
                                    : isDark
                                        ? 'text-white/40 hover:text-white hover:bg-white/[0.06]'
                                        : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
                            )}>
                            <Icon size={18} className="shrink-0" />
                            {!collapsed && <span className="text-[13px] font-bold truncate">{label}</span>}
                            {!collapsed && isActive && <span className="ml-auto size-1.5 rounded-full bg-white/60" />}
                            {collapsed && (
                                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-[#1a1a1a] border border-white/10 text-xs font-bold text-white whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 shadow-xl">
                                    {label}
                                </div>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Footer */}
            <div className={cn('border-t p-3 space-y-1', isDark ? 'border-white/[0.06]' : 'border-gray-200')}>
                {!collapsed && (
                    <div className="flex items-center gap-2.5 px-2 py-2">
                        <Avatar className="size-8 ring-1 ring-[#f20d0d]/30 shrink-0">
                            <AvatarImage src={user?.photoURL ?? undefined} />
                            <AvatarFallback className="bg-[#f20d0d]/20 text-[#f20d0d] text-xs font-black">
                                {user?.displayName?.charAt(0) ?? 'C'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                            <p className={cn('text-[12px] font-bold truncate leading-tight', isDark ? 'text-white' : 'text-gray-900')}>{user?.displayName ?? 'Creator'}</p>
                            <p className={cn('text-[10px] truncate', isDark ? 'text-white/30' : 'text-gray-400')}>{user?.email}</p>
                        </div>
                    </div>
                )}
                <button onClick={toggleTheme} title="Toggle theme"
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        isDark ? 'text-white/30 hover:text-amber-400 hover:bg-amber-500/10' : 'text-gray-400 hover:text-amber-600 hover:bg-amber-50',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2.5')}>
                    {isDark ? <Sun size={16} className="shrink-0" /> : <Moon size={16} className="shrink-0" />}
                    {!collapsed && (isDark ? 'Light Mode' : 'Dark Mode')}
                </button>
                <button onClick={handleLogout} title="Sign Out"
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        isDark ? 'text-white/30 hover:text-red-400 hover:bg-red-500/10' : 'text-gray-400 hover:text-red-600 hover:bg-red-50',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2.5')}>
                    <LogOut size={16} className="shrink-0" />
                    {!collapsed && 'Sign Out'}
                </button>
                <button onClick={() => setCollapsed(v => !v)}
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        isDark ? 'text-white/20 hover:text-white/50 hover:bg-white/5' : 'text-gray-300 hover:text-gray-600 hover:bg-gray-100',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2')}>
                    {collapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
                </button>
            </div>
        </aside>
    );
}
