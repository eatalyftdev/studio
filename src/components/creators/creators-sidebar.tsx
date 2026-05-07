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
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';

const navItems = [
    { href: '/creators/dashboard', label: 'Studio Home',    icon: LayoutDashboard },
    { href: '/creators/analytics', label: 'Analytics',      icon: BarChart3 },
    { href: '/creators/content',   label: 'My Content',     icon: FileText },
    { href: '/creators/collabs',   label: 'Brand Deals',    icon: Megaphone },
    { href: '/creators/earnings',  label: 'Earnings',       icon: DollarSign },
    { href: '/creators/rewards',   label: 'Rewards',        icon: Star },
    { href: '/creators/growth',    label: 'Growth Tracker', icon: TrendingUp },
    { href: '/creators/profile',   label: 'Creator Profile', icon: User },
];

export default function CreatorsSidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();

    const handleLogout = async () => {
        if (auth) {
            await signOut(auth);
            router.push('/creators');
        }
    };

    return (
        <aside className="hidden lg:flex w-72 flex-col bg-[#0f0a1e] text-white sticky top-0 h-screen shrink-0 overflow-hidden border-r border-white/5">
            <div className="p-8 border-b border-white/5">
                <Link href="/creators/dashboard" className="flex items-center gap-4 group">
                    <div className="size-12 bg-gradient-to-br from-pink-500 to-fuchsia-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-pink-500/30 group-hover:rotate-6 transition-all duration-500">
                        <Sparkles className="text-white size-7" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-xl font-black tracking-tighter text-white uppercase leading-none">Creators</span>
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
                                    : 'text-white/60 hover:text-white hover:bg-white/8'
                            )}
                        >
                            <Icon className={cn('size-4.5 shrink-0 transition-transform duration-300', !isActive && 'group-hover:scale-110')} />
                            <span className="truncate">{label}</span>
                            {isActive && <span className="ml-auto size-1.5 rounded-full bg-white/70" />}
                        </Link>
                    );
                })}
            </nav>

            <div className="p-6 border-t border-white/5">
                <div className="flex items-center gap-3 mb-4">
                    <Avatar className="size-9 ring-2 ring-pink-500/30">
                        <AvatarImage src={user?.photoURL ?? undefined} />
                        <AvatarFallback className="bg-pink-500/20 text-pink-400 text-xs font-bold">
                            {user?.displayName?.charAt(0) ?? user?.email?.charAt(0) ?? 'C'}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{user?.displayName ?? 'Creator'}</p>
                        <p className="text-[11px] text-white/40 truncate">{user?.email}</p>
                    </div>
                </div>
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-all duration-300"
                >
                    <LogOut className="size-4" />
                    Sign Out
                </button>
            </div>
        </aside>
    );
}
