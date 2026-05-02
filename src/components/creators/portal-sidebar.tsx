'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard, TrendingUp, DollarSign, Megaphone, Star,
    FileText, User, LogOut, Sparkles, BarChart3, Tag, Wallet,
    ChevronLeft, ChevronRight, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser } from '@/firebase';

export const CREATOR_NAV_ITEMS = [
    { href: '/creators/dashboard',  label: 'Studio Home',   icon: LayoutDashboard, roles: ['creator','influencer'] },
    { href: '/creators/campaigns',  label: 'Campaigns',     icon: Tag,             roles: ['influencer','creator'] },
    { href: '/creators/analytics',  label: 'Analytics',     icon: BarChart3,       roles: ['creator','influencer'] },
    { href: '/creators/content',    label: 'My Content',    icon: FileText,        roles: ['creator'] },
    { href: '/creators/collabs',    label: 'Brand Deals',   icon: Megaphone,       roles: ['creator','influencer'] },
    { href: '/creators/earnings',   label: 'Earnings',      icon: DollarSign,      roles: ['creator','influencer'] },
    { href: '/creators/rewards',    label: 'Rewards',       icon: Star,            roles: ['creator','influencer'] },
    { href: '/creators/growth',     label: 'Growth',        icon: TrendingUp,      roles: ['creator','influencer'] },
    { href: '/creators/profile',    label: 'Profile',       icon: User,            roles: ['creator','influencer'] },
];

interface Props {
    userRole?: string;
}

export default function PortalSidebar({ userRole = 'creator' }: Props) {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();
    const [collapsed, setCollapsed] = useState(false);

    const visibleItems = CREATOR_NAV_ITEMS.filter(
        item => !item.roles || item.roles.includes(userRole)
    );

    const handleLogout = async () => {
        if (auth) { await signOut(auth); router.push('/creators'); }
    };

    return (
        <aside className={cn(
            'hidden lg:flex flex-col sticky top-0 h-screen shrink-0 overflow-hidden border-r border-white/[0.06] transition-all duration-300',
            'bg-gradient-to-b from-[#0f0f0f] to-[#0a0a0a]',
            collapsed ? 'w-[72px]' : 'w-[248px]'
        )}>
            {/* Top glow line */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-fuchsia-500/60 to-transparent" />

            {/* ── Logo ── */}
            <div className={cn('flex items-center border-b border-white/[0.06] shrink-0', collapsed ? 'px-4 py-5 justify-center' : 'px-5 py-5 gap-3')}>
                <Link href="/creators/dashboard" className="flex items-center gap-3 group min-w-0">
                    <div className="size-10 shrink-0 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-pink-600 flex items-center justify-center shadow-xl shadow-fuchsia-500/25 group-hover:scale-105 transition-all duration-300">
                        <Sparkles className="size-5 text-white" />
                    </div>
                    {!collapsed && (
                        <div className="min-w-0">
                            <span className="block text-[15px] font-black tracking-tight text-white uppercase leading-none">Creator</span>
                            <span className="block text-[8px] font-black text-fuchsia-400/70 tracking-[0.4em] uppercase mt-1">Studio Pro</span>
                        </div>
                    )}
                </Link>
            </div>

            {/* ── Nav ── */}
            <nav className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar py-4 px-2.5 space-y-0.5">
                {visibleItems.map(({ href, label, icon: Icon }) => {
                    const isActive = pathname === href || pathname.startsWith(href + '/');
                    return (
                        <Link key={href} href={href} title={collapsed ? label : undefined}
                            className={cn(
                                'flex items-center rounded-xl transition-all duration-200 group relative',
                                collapsed ? 'justify-center p-3' : 'gap-3 px-3 py-2.5',
                                isActive
                                    ? 'bg-gradient-to-r from-fuchsia-600/90 to-pink-600/90 text-white shadow-lg shadow-fuchsia-500/20'
                                    : 'text-white/40 hover:text-white hover:bg-white/[0.06]'
                            )}>
                            <Icon size={18} className="shrink-0" />
                            {!collapsed && <span className="text-[13px] font-bold truncate">{label}</span>}
                            {!collapsed && isActive && <span className="ml-auto size-1.5 rounded-full bg-white/60" />}
                            {/* Tooltip for collapsed state */}
                            {collapsed && (
                                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-[#1a1a1a] border border-white/10 text-xs font-bold text-white whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 shadow-xl">
                                    {label}
                                </div>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* ── User & Collapse ── */}
            <div className="border-t border-white/[0.06] p-3 space-y-2">
                {!collapsed && (
                    <div className="flex items-center gap-2.5 px-2 py-2">
                        <Avatar className="size-8 ring-1 ring-fuchsia-500/30 shrink-0">
                            <AvatarImage src={user?.photoURL ?? undefined} />
                            <AvatarFallback className="bg-fuchsia-500/20 text-fuchsia-300 text-xs font-black">
                                {user?.displayName?.charAt(0) ?? 'C'}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-bold text-white truncate leading-tight">{user?.displayName ?? 'Creator'}</p>
                            <p className="text-[10px] text-white/30 truncate">{user?.email}</p>
                        </div>
                    </div>
                )}
                <button onClick={handleLogout} title="Sign Out"
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2.5')}>
                    <LogOut size={16} className="shrink-0" />
                    {!collapsed && 'Sign Out'}
                </button>
                {/* Collapse toggle */}
                <button onClick={() => setCollapsed(v => !v)}
                    className={cn('w-full flex items-center rounded-xl text-[12px] font-semibold text-white/20 hover:text-white/50 hover:bg-white/5 transition-all duration-200',
                        collapsed ? 'justify-center p-3' : 'gap-2.5 px-3 py-2')}>
                    {collapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
                </button>
            </div>
        </aside>
    );
}
