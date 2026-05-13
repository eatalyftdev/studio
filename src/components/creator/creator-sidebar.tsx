'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard,
    TrendingUp,
    DollarSign,
    Megaphone,
    Star,
    FileText,
    User,
    LogOut,
    Sparkles,
    BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth, useUser } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';


const navItems = [
    { href: '/creator/dashboard', label: 'Studio Home',    icon: LayoutDashboard },
    { href: '/creator/analytics', label: 'Analytics',      icon: BarChart3 },
    { href: '/creator/content',   label: 'My Content',     icon: FileText },
    { href: '/creator/collabs',   label: 'Brand Deals',    icon: Megaphone },
    { href: '/creator/earnings',  label: 'Earnings',       icon: DollarSign },
    { href: '/creator/rewards',   label: 'Rewards',        icon: Star },
    { href: '/creator/growth',    label: 'Growth Tracker', icon: TrendingUp },
    { href: '/creator/profile',   label: 'Creator Profile', icon: User },
];

export default function CreatorsSidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();

    const handleLogout = async () => {
        if (auth) {
            await performLogout(auth, '/creator/login');
        }
    };

    return (
        <aside className="hidden lg:flex w-72 flex-col bg-sidebar text-sidebar-foreground sticky top-0 h-screen shrink-0 overflow-hidden border-r border-border/50">
            <div className="p-8 border-b border-border/50">
                <Link href="/creator/dashboard" className="flex items-center gap-4 group">
                    <div className="size-12 bg-gradient-to-br from-pink-500 to-fuchsia-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-pink-500/30 group-hover:rotate-6 transition-all duration-500">
                        <Sparkles className="text-white size-7" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-xl font-black tracking-tighter text-sidebar-foreground uppercase leading-none">Creators</span>
                        <span className="text-[8px] font-black text-pink-400 tracking-[0.4em] uppercase mt-1.5 opacity-60">Studio Pro</span>
                    </div>
                </Link>
            </div>

            <nav className="flex-1 p-6 space-y-1 overflow-y-auto no-scrollbar">
                {navItems.map(({ href, label, icon: Icon }) => {
                    const isActive = pathname === href || pathname.startsWith(href + '/');
                    return (
                        <Link
                            key={href}
                            href={href}
                            className={cn(
                                'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-300 group',
                                isActive
                                    ? 'bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white shadow-lg shadow-pink-500/25'
                                    : 'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent'
                            )}
                        >
                            <Icon className={cn('size-4.5 shrink-0 transition-transform duration-300', !isActive && 'group-hover:scale-110')} />
                            <span className="truncate">{label}</span>
                            {isActive && <span className="ml-auto size-1.5 rounded-full bg-white/70" />}
                        </Link>
                    );
                })}
            </nav>

            <div className="p-6 border-t border-border/50 bg-sidebar-accent/20">
                <div className="flex items-center gap-3 mb-4">
                    <Avatar className="size-9 ring-2 ring-pink-500/30">
                        <AvatarImage src={user?.photoURL ?? undefined} />
                        <AvatarFallback className="bg-pink-500/20 text-pink-400 text-xs font-bold">
                            {user?.displayName?.charAt(0) ?? user?.email?.charAt(0) ?? 'C'}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-sidebar-foreground truncate">{user?.displayName ?? 'Creator'}</p>
                        <p className="text-[11px] text-sidebar-foreground/40 truncate">{user?.email}</p>
                    </div>
                </div>
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-sidebar-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-all duration-300"
                >
                    <LogOut className="size-4" />
                    Sign Out
                </button>
            </div>
        </aside>
    );
}

