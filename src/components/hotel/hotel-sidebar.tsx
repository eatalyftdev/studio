'use client';

import React from 'react';
import { 
    Sidebar, 
    SidebarHeader, 
    SidebarContent, 
    SidebarMenu, 
    SidebarMenuItem, 
    SidebarMenuButton, 
    SidebarGroup, 
    SidebarGroupLabel, 
    SidebarFooter 
} from '@/components/ui/sidebar';
import { useUser, useAuth } from '@/firebase';
import { performLogout } from '@/lib/logout';
import Link from 'next/link';

import { 
    LayoutDashboard, 
    Calendar, 
    BedDouble, 
    Star, 
    Wallet, 
    DollarSign, 
    Power, 
    User as UserIcon, 
    Activity, 
    ShieldCheck,
    Zap
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';

import { cn } from '@/lib/utils';

/**
 * @fileOverview Universal Hospitality Sidebar Hub.
 * Optimized for desktop mission command and centralized audit oversight.
 */
export default function HotelSidebar() {
    const pathname = usePathname();
    const auth = useAuth();
    const { user } = useUser();
    const router = useRouter();

    const handleLogout = async () => {
      if (auth) {
        await performLogout(auth, '/hotel/login');
      }
    };
  
    const menuItems = [
      { href: '/hotel/dashboard', label: 'Dashboard Hub', icon: LayoutDashboard },
      { href: '/hotel/bookings', label: 'Stay Manifests', icon: Calendar },
      { href: '/hotel/rooms', label: 'Asset Architecture', icon: BedDouble },
      { href: '/hotel/reviews', label: 'Trust Reports', icon: Star },
    ];

    // Typed from menuItems so the empty group still iterates as a nav item
    // rather than collapsing to never[].
    const commsItems: typeof menuItems = [
        // Guest comms and audit log are planned but unimplemented, and a nav
        // entry whose page does not exist is worse than no entry: it leads to a
        // dead end. Reinstate alongside the routes when /hotel/messages and
        // /hotel/activity ship.
    ];

    const financeItems = [
        { href: '/hotel/wallet', label: 'Earnings Ledger', icon: Wallet },
        { href: '/payout/request', label: 'Settlement Hub', icon: DollarSign },
    ];
  
    return (
      <Sidebar collapsible="icon" className="border-r border-border/50 bg-sidebar text-sidebar-foreground">
        <SidebarHeader className="py-8 px-6">
          <Link href="/hotel/dashboard" className="flex items-center gap-4 group">
            <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                <span className="text-3xl font-black italic text-white">E</span>
            </div>
            <div className="flex flex-col group-data-[collapsible=icon]:hidden animate-in fade-in slide-in-from-left-2 duration-700">
                <span className="text-xl font-black tracking-tighter text-sidebar-foreground uppercase leading-none">Hotel Hub</span>
                <span className="text-[8px] font-black text-primary tracking-[0.4em] uppercase mt-1.5">Horizon Pro</span>
            </div>
          </Link>
        </SidebarHeader>

        <SidebarContent className="px-4 pt-6">
          <SidebarMenu>
            <SidebarGroup className="mb-6">
                <SidebarGroupLabel className="px-4 text-[10px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">Operations Manifest</SidebarGroupLabel>
                {menuItems.map((item) => (
                <SidebarMenuItem key={item.href} className="mb-1">
                    <Link href={item.href} passHref>
                    <SidebarMenuButton 
                        isActive={pathname === item.href} 
                        tooltip={item.label}
                        className={cn(
                            "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                            pathname === item.href ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                        )}
                    >
                        <item.icon className={cn("size-5", pathname === item.href && "animate-pulse")} />
                        <span>{item.label}</span>
                    </SidebarMenuButton>
                    </Link>
                </SidebarMenuItem>
                ))}
            </SidebarGroup>

            <SidebarGroup className="mb-6">
                <SidebarGroupLabel className="px-4 text-[10px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">Engagement Hub</SidebarGroupLabel>
                {commsItems.map(item => (
                    <SidebarMenuItem key={item.href} className="mb-1">
                        <Link href={item.href} passHref>
                        <SidebarMenuButton 
                            isActive={pathname.startsWith(item.href)} 
                            tooltip={item.label}
                            className={cn(
                                "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                                pathname.startsWith(item.href) ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                        >
                            <item.icon className="size-5" />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
            </SidebarGroup>

             <SidebarGroup>
                <SidebarGroupLabel className="px-4 text-[10px] font-black uppercase tracking-[0.3em] text-sidebar-foreground/50 mb-4">Financial Grid</SidebarGroupLabel>
                {financeItems.map(item => (
                    <SidebarMenuItem key={item.href} className="mb-1">
                        <Link href={item.href} passHref>
                        <SidebarMenuButton 
                            isActive={pathname === item.href} 
                            tooltip={item.label}
                            className={cn(
                                "h-12 rounded-xl px-4 font-bold transition-all duration-500 text-[11px] uppercase tracking-widest",
                                pathname === item.href ? "bg-primary text-white shadow-xl shadow-primary/20" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                        >
                            <item.icon className={cn("size-5", pathname === item.href && "animate-pulse")} />
                            <span>{item.label}</span>
                        </SidebarMenuButton>
                        </Link>
                    </SidebarMenuItem>
                ))}
            </SidebarGroup>
          </SidebarMenu>
        </SidebarContent>

        <SidebarFooter className="p-6 bg-sidebar-accent/20 mt-auto">
            <SidebarMenu className="gap-4">
                 <SidebarMenuItem>
                    <Link href="/hotel/profile" passHref>
                        <SidebarMenuButton 
                            isActive={pathname === '/hotel/profile'} 
                            tooltip="Property Profile"
                            className="h-12 rounded-xl px-4 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all font-bold uppercase tracking-widest text-[10px]"
                        >
                            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center mr-1">
                                <UserIcon className="size-4 text-primary" />
                            </div>
                            <span>Identity Sync</span>
                        </SidebarMenuButton>
                    </Link>
                 </SidebarMenuItem>
                 <SidebarMenuItem>
                    <button 
                        onClick={handleLogout} 
                        className="w-full flex items-center gap-4 h-12 rounded-xl px-4 text-destructive font-black uppercase tracking-[0.2em] text-[10px] hover:bg-destructive/10 transition-all"
                    >
                        <Power className="size-5" />
                        <span className="group-data-[collapsible=icon]:hidden">Disconnect Node</span>
                    </button>
                 </SidebarMenuItem>
            </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

    );
};
