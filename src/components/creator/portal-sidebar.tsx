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
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { useCreatorTheme } from './theme-context';


export const CREATOR_NAV_ITEMS = [
    { href: '/creator/dashboard',  label: 'Studio Home',   icon: LayoutDashboard },
    { href: '/creator/referrals',  label: 'Referrals',     icon: Users },
    { href: '/creator/campaigns',  label: 'Campaigns',     icon: Tag },
    { href: '/creator/earnings',   label: 'Earnings',      icon: DollarSign },
    { href: '/creator/rewards',    label: 'Rewards',       icon: Gift },
    { href: '/creator/analytics',  label: 'Analytics',     icon: BarChart3 },
    { href: '/creator/content',    label: 'My Content',    icon: FileText },
    { href: '/creator/collabs',    label: 'Brand Deals',   icon: Megaphone },
    { href: '/creator/growth',     label: 'Growth',        icon: TrendingUp },
    { href: '/creator/profile',    label: 'Profile',       icon: User },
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
        if (auth) {
            await performLogout(auth, '/creator/login');
        }
    };

    return (
        <aside className={cn(
            'hidden lg:flex flex-col sticky top-0 h-screen shrink-0 overflow-hidden border-r transition-all duration-300',
            'bg-sidebar border-sidebar-border',
            collapsed ? 'w-[72px]' : 'w-[248px]'
        )}>
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />

            {/* Logo */}
            <div className={cn('flex items-center shrink-0 border-b border-sidebar-border', collapsed ? 'px-4 py-5 justify-center' : 'px-5 py-5 gap-3')}>
                <Link href="/creator/dashboard" className="flex items-center gap-3 group min-w-0">
                    <div className="size-10 shrink-0 rounded-2xl bg-primary flex items-center justify-center shadow-xl shadow-primary/25 group-hover:scale-105 transition-all duration-300">
                        <Sparkles className="size-5 text-white" />
                    </div>
                    {!collapsed && (
                        <div className="min-w-0">
                            <span className="block text-[15px] font-black tracking-tight uppercase leading-none text-sidebar-foreground">Creator</span>
                            <span className="block text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1">Hub Pro</span>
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
                                    ? 'bg-primary text-white shadow-lg shadow-primary/20'
                                    : 'text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent'
                            )}>
                            <Icon size={18} className="shrink-0" />
                            {!collapsed && <span className="text-[13px] font-bold truncate">{label}</span>}
                            {!collapsed && isActive && <span className="ml-auto size-1.5 rounded-full bg-white/60" />}
                            {collapsed && (
                                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-sidebar-accent border border-sidebar-border text-xs font-bold text-sidebar-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 shadow-xl">
                                    {label}
                                </div>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Footer */}
            <div className="border-t border-sidebar-border p-3 space-y-1">
                {!collapsed && (
                    <div className="flex items-center gap-2.5 px-2 py-2">
                        <Avatar className="size-8 ring-1 ring-primary/30 shrink-0">
                            <AvatarImage src={user?.photoURL ?? undefined} />
                            <AvatarFallback className="bg-primary/20 text-primary text-xs font-black">
                                {user?.displayName?.charAt(0) ?? 'C'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-bold truncate leading-tight text-sidebar-foreground">{user?.displayName ?? 'Creator'}</p>
                            <p className="text-[10px] truncate text-sidebar-foreground/30">{user?.email}</p>
                        </div>
                    </div>
                )}
                <button onClick={toggleTheme} title="Toggle theme"
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        'text-sidebar-foreground/30 hover:text-amber-500 hover:bg-amber-500/10',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2.5')}>
                    {isDark ? <Sun size={16} className="shrink-0" /> : <Moon size={16} className="shrink-0" />}
                    {!collapsed && (isDark ? 'Light Mode' : 'Dark Mode')}
                </button>
                <button onClick={handleLogout} title="Sign Out"
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        'text-sidebar-foreground/30 hover:text-red-500 hover:bg-red-500/10',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2.5')}>
                    <LogOut size={16} className="shrink-0" />
                    {!collapsed && 'Sign Out'}
                </button>
                <button onClick={() => setCollapsed(v => !v)}
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold transition-all duration-200',
                        'text-sidebar-foreground/20 hover:text-sidebar-foreground/50 hover:bg-sidebar-accent/50',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2')}>
                    {collapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
                </button>
            </div>

        </aside>
    );
}
