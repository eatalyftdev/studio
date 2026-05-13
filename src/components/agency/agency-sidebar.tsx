'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    LayoutDashboard,
    Car,
    Building2,
    Brain,
    User,
    Radio,
    Users,
    Ticket,
    Route,
    Wallet,
    BarChart3,
    LogOut,
    Zap,
    Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth, useUser } from '@/firebase';
import { performLogout } from '@/lib/logout';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';


const navItems = [
    { href: '/agency/dashboard',    label: 'Command Center',  icon: LayoutDashboard },
    { href: '/agency/fleet',        label: 'Fleet Registry',  icon: Car },
    { href: '/agency/hubs',         label: 'Hub Network',     icon: Building2 },
    { href: '/agency/trips',        label: 'Trip Manifests',  icon: Route },
    { href: '/agency/sub-agents',   label: 'Sub-Agents',      icon: Users },
    { href: '/agency/sub-accounts', label: 'Sub-Accounts',    icon: User },
    { href: '/agency/stations',     label: 'Stations',        icon: Radio },
    { href: '/agency/tickets',      label: 'Support Tickets', icon: Ticket },
    { href: '/agency/insights',     label: 'Insights',        icon: BarChart3 },
    { href: '/agency/intelligence', label: 'Intelligence',    icon: Brain },
    { href: '/agency/wallet',       label: 'Agency Wallet',   icon: Wallet },
    { href: '/agency/profile',      label: 'Profile & Settings', icon: Settings },
];

export default function AgencySidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const auth = useAuth();
    const { user } = useUser();

    const handleLogout = async () => {
        if (auth) {
            await performLogout(auth, '/agency/login');
        }
    };

    return (
        <aside className="hidden lg:flex w-72 flex-col bg-sidebar text-sidebar-foreground sticky top-0 h-screen shrink-0 overflow-hidden border-r border-border/50">
            <div className="p-8 border-b border-border/50">
                <Link href="/agency/dashboard" className="flex items-center gap-4 group">
                    <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                        <Zap className="text-white size-7" />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="text-xl font-black tracking-tighter text-sidebar-foreground uppercase leading-none">Agency</span>
                        <span className="text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1.5 opacity-60">Horizon Pro</span>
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
                                    ? 'bg-primary text-white shadow-lg shadow-primary/25'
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
                    <Avatar className="size-9 ring-2 ring-primary/30">
                        <AvatarImage src={user?.photoURL ?? undefined} />
                        <AvatarFallback className="bg-primary/20 text-primary text-xs font-bold">
                            {user?.displayName?.charAt(0) ?? user?.email?.charAt(0) ?? 'A'}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-sidebar-foreground truncate">{user?.displayName ?? 'Agency Manager'}</p>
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

